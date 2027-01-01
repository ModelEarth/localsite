/*******************************************

LOCALSITE.JS - JAM Stack Data Science Visualization Framework
Location-based navigation and map filters for LLM integration
Source: model.earth/localsite/js/localsite.js
Github: modelearth/localsite

To do: Dynamically add target _parent to external link when in an iFrame and no existing target.

Localsite Path Library - A global namespace singleton
Define a new object if localsite library does not exist yet.
*/

//if (window.localsiteLoaded) { // Would need to make sure access to variables is not restricted.
window.localsiteLoaded = true; // Used by embed.js to avoid double loading localsite.js

// Hides the material-icons names (auto_awesome, bolt...) until markMaterialIconsLoaded() adds .material-icons-loaded.
// Added inline right away, since base.css (which has the same rule) is added later by includeCSS3 and doesn't hold page rendering.
if (!document.getElementById('materialIconsHideStyle')) {
  let iconHideStyle = document.createElement('style');
  iconHideStyle.id = 'materialIconsHideStyle';
  iconHideStyle.textContent = "html:not(.material-icons-loaded) .material-icons {display:inline-block; visibility:hidden; overflow:hidden; width:1em; height:1em; line-height:1}";
  document.head.appendChild(iconHideStyle);
}

// The Header Layout setting (setHeaderLayout) marks <html> right away from its cookie, so a hidden header doesn't flash in.
(function() {
  const layout = (document.cookie.match(/(?:^|;\s*)headerlayout=([^;]*)/) || [])[1];
  if (layout === 'bar' || layout === 'none') document.documentElement.classList.add('headerlayout-' + layout);
})();

let localsiteTitle = "Localsite";
var localStart = Date.now(); // A var so waitForVariableNav detects in navigation.js.

if(typeof onlineApp == 'undefined') {
  // During air travel, set to Offline in Settings. Doing so sets local to no state. Requires community-data locally.
  var onlineApp = true; // Avoid editing this line.
} else {
  consoleLog("ALERT: Page loads localsite.js more than once.")
}

let defaultState = "";
if (location.host.indexOf('localhost') >= 0) {
  defaultState = "";  // Set to GA to include additional map layers in top nav.
}
if (typeof modelsiteUniversal == 'undefined') {
  // Universal modelsite fallback for pages that run before the cookie exists.
  var modelsiteUniversal = "";
}
// CARTO basemaps key, used by map.js, navigation.js, explore/js/moduleEmbed.js and team/js/leaflet.js.
// Since 2026 basemaps.cartocdn.com returns an "API KEY REQUIRED" watermark tile without a key. Maps fall back to Esri Canvas tiles (no key)
// when this is "" or the key stops working (see cartoKeyCheck below).
// Free up to 5M requests/month non-commercial, 1M/month commercial. Manage the key by entering an email at https://carto.com/basemaps/apikey (emailed sign-in link).
// The key is visible in browser JS, so in the CARTO Basemaps dashboard restrict it to the web domains that serve these pages.
// Domain restriction is optional but recommended. CARTO suggests a separate key for local development listing localhost, 127.0.0.1 and *.localhost.
// A page can set window.cartoApiKey before loading localsite.js to use a different key.
// Attribution is required on CARTO maps: © OpenStreetMap contributors, © CARTO
if (typeof window.cartoApiKey == 'undefined') {
  window.cartoApiKey = "cb1_43t1_1_7f806b81d5e3c92c7283b797";
}

// CARTO answers HTTP 200 even when a key fails: a missing or invalid key gets an "API KEY REQUIRED" watermark tile,
// which lacks the Last-Modified header real tiles have. A key restricted to other domains gets a 403.
// CARTO doesn't document its over-quota response, so either signal counts as a failed key.
// cartoKeyCheck() probes one tile per page load (Last-Modified is readable cross-origin) and resolves true when the key works.
// On failure it clears window.cartoApiKey, so maps built afterwards use Esri.
function cartoKeyCheck() {
  if (!window.cartoKeyPromise) {
    if (!window.cartoApiKey) {
      window.cartoKeyPromise = Promise.resolve(false);
    } else {
      let status = "";
      window.cartoKeyPromise = fetch('https://a.basemaps.cartocdn.com/light_all/0/0/0.png?key=' + encodeURIComponent(window.cartoApiKey), {cache: 'no-store'})
        .then(response => { status = response.status; return response.ok && Boolean(response.headers.get('Last-Modified')); })
        .catch(error => { status = "error (" + error.message + ")"; return false; })
        .then(works => {
          if (!works) {
            console.warn("CARTO basemap tiles not loading (invalid, over quota or domain restricted). Using Esri basemaps. Probe returned HTTP " + status + (status == 200 ? " without Last-Modified, so a watermark tile." : "."));
            window.cartoApiKey = "";
          }
          return works;
        });
    }
  }
  return window.cartoKeyPromise;
}

// Returns a Leaflet layer of the CARTO style (e.g. "light_all") that swaps to Esri Canvas tiles when cartoKeyCheck() fails
// or CARTO tiles stop loading. esriCanvas lists Esri Canvas service names, or other Esri services as "Folder/Name"
// (e.g. "Reference/World_Boundaries_and_Places"). Esri base tiles have no place names, so where the CARTO style includes
// names, also pass a Reference (labels) service, e.g. ["World_Light_Gray_Base", "World_Light_Gray_Reference"].
// Those labels are marked isMapTitles, for the Map Titles checkbox (trackLocalsiteMapTitles).
// A FeatureGroup, so bringToFront() and bringToBack() still work. options.labels keeps a swapped labels layer on top of the basemap.
// options.filter is a CSS filter for the CARTO tiles, options.esriFilter for the Esri tiles (e.g. to brighten a dark style).
function cartoOrEsri(cartoStyle, esriCanvas, options) {
  options = options || {};
  const prefix = options.attributionPrefix || '';
  const withFilter = (layer, filter) => {
    if (filter) layer.on('add', () => { layer.getContainer().style.filter = filter; });
    return layer;
  };
  const esriLayers = () => esriCanvas.map((name, i) => withFilter(L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/' + (name.includes('/') ? name : 'Canvas/' + name) + '/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 18, maxNativeZoom: 16, // Esri Canvas tiles stop at 16, then scale up
    isMapTitles: /Reference|Boundaries_and_Places/.test(name),
    zIndex: /Reference|Boundaries_and_Places/.test(name) ? MAP_TITLES_ZINDEX : MAP_BACKGROUND_ZINDEX,
    attribution: i === 0 ? prefix + 'Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' : ''
  }), options.esriFilter));
  if (!window.cartoApiKey) {
    return L.featureGroup(esriLayers());
  }
  const cartoLayer = withFilter(L.tileLayer('https://{s}.basemaps.cartocdn.com/' + cartoStyle + '/{z}/{x}/{y}.png?key=' + window.cartoApiKey, {
    maxZoom: 18, zIndex: MAP_BACKGROUND_ZINDEX,
    attribution: prefix + '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, &copy; <a href="https://carto.com/attributions">CARTO</a>'
  }), options.filter);
  const group = L.featureGroup([cartoLayer]);
  let swapped = false;
  const useEsri = (reason) => {
    if (swapped) return;
    swapped = true;
    console.warn("CARTO basemap: " + reason + " Swapped CARTO " + cartoStyle + " to Esri " + esriCanvas.join(" + ") + ". See https://carto.com/basemaps/apikey");
    group.clearLayers();
    const layers = esriLayers();
    layers.forEach(layer => group.addLayer(layer));
    if (group._map) { // Layers added later stack above the others, so restore the basemap or labels position.
      if (options.labels) {
        layers.forEach(layer => layer.bringToFront());
      } else {
        // Explicit z-indexes rather than bringToBack, which stacks relative to whatever tiles are on the map now
        layers.forEach(layer => layer.setZIndex(layer.options.isMapTitles ? MAP_TITLES_ZINDEX : MAP_BACKGROUND_ZINDEX));
      }
    }
  };
  let tileErrors = 0;
  cartoLayer.on('tileerror', () => { // Covers a key that fails mid-session
    if (++tileErrors >= 3) {
      window.cartoApiKey = "";
      useEsri("3 CARTO tiles failed to load (key may be over quota or domain restricted).");
    }
  });
  cartoKeyCheck().then(works => { if (!works) useEsri("Key check failed."); });
  return group;
}

// Dark Mode is CARTO dark_all as is. Darker Mode brightens CARTO dark_all for near-white roads over black to charcoal greys,
// and with Esri tiles its higher contrast gives the blacker map. Dark Mode's Esri titles are World_Boundaries_and_Places
// (white with dark edges), which suit a dark map but not a light one. Swapped relative to Dark Mode and Darker Mode in team/js/leaflet.js.
// Used by map.js (map1) and navigation.js (#geomap).
function darkBasemaps(attributionPrefix) {
  return {
    'Dark Mode': cartoOrEsri('dark_all', ['World_Dark_Gray_Base', 'Reference/World_Boundaries_and_Places'], {attributionPrefix: attributionPrefix}),
    'Darker Mode': cartoOrEsri('dark_all', ['World_Dark_Gray_Base', 'World_Dark_Gray_Reference'], {attributionPrefix: attributionPrefix, filter: 'brightness(5.3) contrast(1.25)', esriFilter: 'brightness(1.5) contrast(2.4)'})
  };
}

// The basemap a viewer picks in a map's layers control is remembered in localStorage under storageKey.
// While the site is in dark mode (body.dark, set by setSitelook), a saved Grayscale shows as Dark Mode.
// In light mode a saved Dark Mode or Darker Mode shows as Grayscale, and returns when the viewer switches back to dark mode in Settings.
function getSavedBasemap(basemaps, storageKey) {
  let saved = '';
  try {
    saved = localStorage.getItem(storageKey) || '';
  } catch (e) {}
  return basemaps[saved] ? saved : 'Grayscale';
}
function basemapForSitelook(basemaps, storageKey) {
  const saved = getSavedBasemap(basemaps, storageKey);
  const dark = document.body.classList.contains('dark');
  if (dark && saved == 'Grayscale' && basemaps['Dark Mode']) {
    return 'Dark Mode';
  }
  if (!dark && (saved == 'Dark Mode' || saved == 'Darker Mode')) {
    return 'Grayscale';
  }
  return saved;
}
// Call after adding the initial basemap, so that add isn't saved as the viewer's choice.
function trackBasemap(map, basemaps, storageKey) {
  map.localsiteBasemaps = basemaps; // Updated if the layers control is rebuilt
  map.basemapStorageKey = storageKey;
  if (map.basemapTracked) return;
  map.basemapTracked = true;
  window.localsiteBasemapMaps = window.localsiteBasemapMaps || [];
  window.localsiteBasemapMaps.push(map);
  map.on('baselayerchange', function(e) {
    if (map.switchingBasemap) return; // Light/dark swaps don't change the viewer's saved choice
    try {
      localStorage.setItem(map.basemapStorageKey, e.name);
    } catch (err) {}
  });
}
function switchBasemap(map, name) {
  const basemaps = map.localsiteBasemaps;
  if (!basemaps || !basemaps[name] || map.hasLayer(basemaps[name])) return;
  map.switchingBasemap = true;
  Object.values(basemaps).forEach(layer => {
    if (map.hasLayer(layer)) map.removeLayer(layer);
  });
  basemaps[name].addTo(map);
  map.switchingBasemap = false;
}
document.addEventListener('sitelookchange', function() {
  (window.localsiteBasemapMaps || []).forEach(map => {
    if (map.getContainer() && document.body.contains(map.getContainer())) {
      switchBasemap(map, basemapForSitelook(map.localsiteBasemaps, map.basemapStorageKey));
    }
  });
});

// Tile stacking order. Leaflet's built-in layers control set z-indexes; createLayersControl doesn't, so tiles set their own.
// Background tiles are below Leaflet's default of 1, so any tile layer, even one without a z-index, draws above them.
// Titles sit above transit lines. (Within Leaflet's tile pane, so lines, markers and popups in other panes stay on top.)
const MAP_BACKGROUND_ZINDEX = -1;
const MAP_OVERLAY_TILES_ZINDEX = 10;
const MAP_TITLES_ZINDEX = 99;

// MAP HASH - shared by localsite/js/map.js and team/js/leaflet.js
// tiles (top or main map) and tiles2 (side or detail map) hold the background tiles,
// layers holds the checked layer checkboxes, and lat, lon and level hold the main map's view.
// These change without browser history entries, so Back skips each pan, zoom and checkbox change.

// Updates the hash without adding a history entry or firing hashChangeEvent.
function goHashQuiet(addToHash, removeFromHash) {
  const wasPopstate = isPopstateNavigation;
  isPopstateNavigation = true; // updateHash uses replaceState
  updateHash(addToHash, true, removeFromHash);
  isPopstateNavigation = wasPopstate;
  nextPriorHash = getHash(); // So the next hashChangeEvent doesn't treat these values as changed
}
function getHashList(key) {
  return String(getHash()[key] || '').split(',').map(value => value.trim()).filter(Boolean);
}

// Tiles keys are shared with the team map's style keys, so a link works on both maps.
const MAP_TILE_KEYS = {'Grayscale': 'light', 'Satellite': 'satellite', 'OpenStreetMap': 'openstreetmap', 'Dark Mode': 'darkgray', 'Darker Mode': 'dark'};
function mapTileKey(name) {
  return MAP_TILE_KEYS[name] || String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
}
// The first value in the tiles hash (a comma-separated series is allowed) that names one of the map's
// basemaps, by tiles key or by name. Returns the basemaps key, or null.
function tilesFromHash(hashKey, basemaps) {
  const names = Object.keys(basemaps || {});
  for (const value of getHashList(hashKey)) {
    const match = names.find(name => name === value || mapTileKey(name) === value.toLowerCase());
    if (match) return match;
  }
  return null;
}

// "layers" lists the checked layer ids. It's left out when only the defaults are checked: the active dataset(s)
// in "show" and MAP_DEFAULT_LAYER_IDS (Map Titles). It's "none" when nothing is checked.
// Returns the list, or null for the defaults.
const MAP_DEFAULT_LAYER_IDS = ['map-titles'];
function mapLayerDefaults(activeIds) {
  return activeIds.concat(MAP_DEFAULT_LAYER_IDS);
}
function getMapLayersFromHash() {
  const layers = getHashList('layers');
  if (!layers.length) return null;
  return layers.includes('none') ? [] : layers;
}
function writeMapLayersHash(checkedIds, activeIds) {
  const sameAsActive = checkedIds.length === activeIds.length && activeIds.every(id => checkedIds.includes(id));
  if (sameAsActive) {
    if (getHash().layers !== undefined) goHashQuiet({}, 'layers');
  } else {
    goHashQuiet({'layers': checkedIds.length ? checkedIds.join(',') : 'none'});
  }
}
// Each overlay layer carries its hash id as layer.mapLayerId.
function checkedMapLayerIds(map, control) {
  return control.getLayerItems().filter(obj => obj.overlay && obj.layer.mapLayerId && map.hasLayer(obj.layer)).map(obj => obj.layer.mapLayerId);
}
// Checked ids, counting default layers without a checkbox right now as they were: an active dataset that's still
// loading is checked, and Map Titles (while the tiles have none) keeps its state in the layers hash.
function currentMapLayerIds(map, control, activeIds) {
  const listed = control.getLayerItems().filter(obj => obj.overlay).map(obj => obj.layer.mapLayerId);
  const hashLayers = getMapLayersFromHash();
  const unlisted = mapLayerDefaults(activeIds).filter(id => !listed.includes(id) && (activeIds.includes(id) || !hashLayers || hashLayers.includes(id)));
  return checkedMapLayerIds(map, control).concat(unlisted);
}
function saveMapLayersHash(map, control, activeIds) {
  writeMapLayersHash(currentMapLayerIds(map, control, activeIds), mapLayerDefaults(activeIds));
}
// Writes the layers hash as checkboxes change. getActiveIds returns the active dataset id(s).
function trackMapLayersHash(map, control, getActiveIds) {
  map.on('overlayadd overlayremove', function() {
    if (map.restoringLayers) return;
    saveMapLayersHash(map, control, getActiveIds());
  });
}
// Checks and unchecks the overlays to match the layers hash (or the defaults: the active dataset and Map Titles).
// Returns the layers list so a layer added later can be checked against it.
function applyMapLayersFromHash(map, control, activeIds) {
  const layers = getMapLayersFromHash();
  const wanted = layers || mapLayerDefaults(activeIds);
  map.restoringLayers = true;
  control.getLayerItems().filter(obj => obj.overlay && obj.layer.mapLayerId).forEach(obj => {
    const on = wanted.includes(obj.layer.mapLayerId);
    if (on && !map.hasLayer(obj.layer)) map.addLayer(obj.layer);
    if (!on && map.hasLayer(obj.layer)) map.removeLayer(obj.layer);
  });
  map.restoringLayers = false;
  return layers;
}

// Writes the map's center and zoom to lat, lon and level as the viewer pans and zooms.
function trackMapView(map) {
  map.on('moveend', function() {
    const center = map.getCenter();
    goHashQuiet({'lat': center.lat.toFixed(4), 'lon': center.lng.toFixed(4), 'level': map.getZoom()});
  });
}
// The view in the lat, lon and level hash, or null.
function mapViewFromHash() {
  const hash = getHash();
  const lat = parseFloat(hash.lat), lon = parseFloat(hash.lon), level = parseInt(hash.level);
  if (isNaN(lat) || isNaN(lon)) return null;
  return {center: [lat, lon], zoom: isNaN(level) ? null : level};
}

// LAYERS AND TILES PANEL
// A "Map style" button that opens a panel of layer checkboxes followed by tiles radio buttons, side by side
// when there are more than 8 checkboxes (and the map is wide enough). Lists over 11 items split into columns. Used in place of Leaflet's built-in layers control by
// localsite/js/map.js and the team maps (team/js/leaflet.js, team/js/map.js), so every map looks the same.
// Styles reside in localsite/css/map.css.
// Each item is {layer, name, overlay, details}. details ({description, image, video}) is optional richer
// content shown under the item's name, passed to addOverlay/addBaseLayer or set as layer.mapLayerDetails.
// Like Leaflet's control, it fires overlayadd, overlayremove and baselayerchange on the map ({layer, name}).
function createLayersControl(tiles, layers, options) {
  if (!L.Control.LayersAndTiles) {
    L.Control.LayersAndTiles = L.Control.extend({
      options: {position: 'bottomleft', title: 'Map style'},

      initialize: function(tiles, layers, options) {
        L.Util.setOptions(this, options);
        this._items = [];
        Object.entries(tiles || {}).forEach(([name, layer]) => this._addItem(layer, name, false));
        Object.entries(layers || {}).forEach(([name, layer]) => this._addItem(layer, name, true));
      },

      onAdd: function(map) {
        const container = L.DomUtil.create('div', 'layers-tiles-control layers-tiles-' + this.options.position.replace(/(top|bottom)(left|right)/, '$1 layers-tiles-$2'));
        this._button = L.DomUtil.create('button', 'layers-tiles-button', container);
        this._button.type = 'button';
        this._button.title = this.options.title;
        this._button.setAttribute('aria-label', this.options.title);
        this._button.setAttribute('aria-haspopup', 'true');
        this._button.setAttribute('aria-expanded', 'false');
        this._button.innerHTML = '<span class="material-icons" aria-hidden="true">layers</span>';
        this._panel = L.DomUtil.create('div', 'layers-tiles-panel', container);
        this._panel.hidden = true;
        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.disableScrollPropagation(container);
        this._button.addEventListener('click', () => this.toggle());
        this._onDocumentClick = event => { if (!container.contains(event.target)) this.close(); };
        this._onKeydown = event => { if (event.key === 'Escape') this.close(); };
        document.addEventListener('click', this._onDocumentClick);
        document.addEventListener('keydown', this._onKeydown);
        map.on('layeradd layerremove', this._onLayerChange, this);
        this._render();
        return container;
      },

      onRemove: function(map) {
        map.off('layeradd layerremove', this._onLayerChange, this);
        document.removeEventListener('click', this._onDocumentClick);
        document.removeEventListener('keydown', this._onKeydown);
      },

      // overlayIndex (optional) places the checkbox before the overlay now at that position
      addOverlay: function(layer, name, details, overlayIndex) {
        this._addItem(layer, name, true, details, overlayIndex);
        this._render();
        return this;
      },
      addBaseLayer: function(layer, name, details) {
        this._addItem(layer, name, false, details);
        this._render();
        return this;
      },
      removeLayer: function(layer) {
        this._items = this._items.filter(item => item.layer !== layer);
        this._render();
        return this;
      },
      getLayerItems: function() {
        return this._items.slice();
      },

      isOpen: function() {
        return Boolean(this._panel && !this._panel.hidden);
      },
      open: function() {
        if (!this._panel || this.isOpen()) return this;
        this._panel.hidden = false;
        this._container.classList.add('is-open');
        this._button.setAttribute('aria-expanded', 'true');
        this._fitPanel();
        this._map.fire('layerstilesopen');
        return this;
      },
      close: function() {
        if (!this.isOpen()) return this;
        this._panel.hidden = true;
        this._container.classList.remove('is-open');
        this._button.setAttribute('aria-expanded', 'false');
        return this;
      },
      toggle: function() {
        return this.isOpen() ? this.close() : this.open();
      },

      // Fits the panel within the map, which clips anything outside it. Layers sit beside tiles only when there's room.
      _fitPanel: function() {
        const size = this._map.getSize();
        this._panel.style.maxHeight = Math.max(120, size.y - 60) + 'px';
        this._panel.style.maxWidth = Math.max(160, size.x - 20) + 'px';
        const layerCount = this._items.filter(item => item.overlay).length;
        this._panel.classList.toggle('layers-side', layerCount > 8);
        if (this._panel.scrollWidth > this._panel.clientWidth) {
          this._panel.classList.remove('layers-side');
        }
      },

      // Overlays with layer.pinnedLast (Map Titles) stay at the end of the layers list
      _addItem: function(layer, name, overlay, details, overlayIndex) {
        const item = {layer: layer, name: name, overlay: overlay, details: details || layer.mapLayerDetails || null};
        const overlays = this._items.filter(other => other.overlay);
        let before = overlayIndex === undefined ? null : overlays[overlayIndex];
        if (!before && overlay && !layer.pinnedLast) before = overlays.find(other => other.layer.pinnedLast) || null;
        if (before) {
          this._items.splice(this._items.indexOf(before), 0, item);
        } else {
          this._items.push(item);
        }
      },

      _render: function() {
        if (!this._panel) return;
        const layers = this._items.filter(item => item.overlay);
        const tiles = this._items.filter(item => !item.overlay);
        this._panel.innerHTML = '';
        if (layers.length) this._panel.appendChild(this._renderSection('Layers', layers, 'checkbox'));
        if (tiles.length) this._panel.appendChild(this._renderSection('Tiles', tiles, 'radio'));
        if (this.isOpen()) this._fitPanel();
      },

      // Lists over 11 items split into columns of near-even height, filled top to bottom
      _renderSection: function(title, items, type) {
        const section = L.DomUtil.create('div', 'layers-tiles-section');
        L.DomUtil.create('div', 'layers-tiles-heading', section).textContent = title;
        const columnsDiv = L.DomUtil.create('div', 'layers-tiles-columns', section);
        const perColumn = Math.ceil(items.length / Math.ceil(items.length / 11));
        let column;
        items.forEach((item, index) => {
          if (index % perColumn === 0) column = L.DomUtil.create('div', 'layers-tiles-column', columnsDiv);
          const label = L.DomUtil.create('label', 'layers-tiles-item', column);
          const input = L.DomUtil.create('input', '', label);
          input.type = type;
          if (type === 'radio') input.name = 'layers-tiles-' + L.Util.stamp(this);
          input.checked = Boolean(this._map && this._map.hasLayer(item.layer));
          input.addEventListener('change', () => this._onInputChange(item, input));
          item.input = input;
          L.DomUtil.create('span', 'layers-tiles-name', label).textContent = item.name;
          if (item.details) label.appendChild(this._renderDetails(item.details));
        });
        return section;
      },

      // Richer content for an item: an image, a video and a description, in that order
      _renderDetails: function(details) {
        const div = L.DomUtil.create('div', 'layers-tiles-details');
        if (details.image) {
          const img = L.DomUtil.create('img', '', div);
          img.src = details.image;
          img.alt = details.imageAlt || '';
          img.loading = 'lazy';
        }
        if (details.video) {
          const video = L.DomUtil.create('video', '', div);
          video.src = details.video;
          video.muted = true;
          video.loop = true;
          video.playsInline = true;
          video.autoplay = true;
        }
        if (details.description) {
          L.DomUtil.create('p', '', div).textContent = details.description;
        }
        return div;
      },

      _onInputChange: function(item, input) {
        const map = this._map;
        if (item.overlay) {
          if (input.checked) map.addLayer(item.layer); else map.removeLayer(item.layer);
          return;
        }
        this._items.filter(other => !other.overlay && other !== item && map.hasLayer(other.layer)).forEach(other => map.removeLayer(other.layer));
        map.addLayer(item.layer);
      },

      // Keeps the inputs in step with layers added or removed elsewhere, and fires Leaflet's control events
      _onLayerChange: function(e) {
        const item = this._items.find(candidate => candidate.layer === e.layer);
        if (!item) return;
        const added = e.type === 'layeradd';
        if (item.input) item.input.checked = this._map.hasLayer(item.layer);
        const type = item.overlay ? (added ? 'overlayadd' : 'overlayremove') : (added ? 'baselayerchange' : null);
        if (type) this._map.fire(type, item);
      }
    });
  }
  return new L.Control.LayersAndTiles(tiles, layers, options);
}

// Route lines from a GeoJSON file (see map/transit/gtfs-to-geojson.py), fetched the first time the layer's checkbox is checked.
// Each route uses its GTFS route color, with a popup naming the route. Lines with an "offset" property (rail lines
// sharing track) are drawn side by side using Leaflet.PolylineOffset, which loads only for those files.
function transitRouteLayer(url, lineWeight, lineOpacity, attribution) {
  const group = L.layerGroup();
  let requested = false;
  const escapeText = text => String(text || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  group.on('add', function() {
    if (requested) return;
    requested = true;
    fetch(url).then(function(response) {
      if (!response.ok) throw new Error(response.status + ' ' + response.statusText);
      return response.json();
    }).then(function(data) {
      const needsOffset = data.features.some(feature => feature.properties.offset);
      if (needsOffset && !L.PolylineOffset) {
        return new Promise(resolve => { // Without the plugin, the lines are drawn centered on the track
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/leaflet-polylineoffset@1.1.1/leaflet.polylineoffset.min.js';
          script.onload = script.onerror = () => resolve(data);
          document.head.appendChild(script);
        });
      }
      return data;
    }).then(function(data) {
      L.geoJSON(data, {
        attribution: attribution,
        style: feature => ({
          color: feature.properties.color || '#555', weight: lineWeight, opacity: lineOpacity,
          offset: L.PolylineOffset ? (feature.properties.offset || 0) * (lineWeight + 1) : 0 // Pixels to the side of travel
        }),
        onEachFeature: function(feature, layer) {
          const p = feature.properties;
          const name = p.route_type === 3 ? 'Route ' + p.name : (p.name === p.long_name ? p.name : p.long_name || p.name);
          let popup = '<b>' + escapeText(name) + '</b>';
          if (p.route_type === 3 && p.long_name) popup += '<br>' + escapeText(p.long_name);
          if (p.url) popup += '<br><a href="' + escapeText(p.url) + '" target="_blank" rel="noopener">Route details</a>';
          layer.bindPopup(popup);
        }
      }).addTo(group);
    }).catch(function(error) {
      requested = false; // Retry the next time the checkbox is checked
      console.warn('transitRouteLayer could not load ' + url + ': ' + error.message);
    });
  });
  return group;
}
// MAP TITLES
// A checkbox (layers id map-titles) for the tiles' separate titles (place names) layer, listed last among the layers.
// It's present only while the current tiles have a separate titles layer (CARTO tiles have them built in),
// and checked unless the viewer or the layers hash turns it off.
function createMapTitlesLayer() {
  const layer = L.layerGroup();
  layer.mapLayerId = 'map-titles';
  layer.pinnedLast = true;
  layer.on('add remove', function(e) { // Remembers the viewer's choice while the checkbox comes and goes with the tiles
    const map = e.target._map;
    if (map && !map.restoringLayers) layer.viewerOff = e.type === 'remove';
  });
  return layer;
}
// Lists or removes the Map Titles checkbox. useHash is false for maps the layers hash doesn't describe.
function syncMapTitles(map, control, titlesLayer, hasTitles, useHash = true) {
  const listed = control.getLayerItems().some(item => item.layer === titlesLayer);
  if (!hasTitles) {
    if (listed) {
      map.restoringLayers = true;
      if (map.hasLayer(titlesLayer)) map.removeLayer(titlesLayer);
      map.restoringLayers = false;
      control.removeLayer(titlesLayer);
    }
    return;
  }
  if (listed) return;
  control.addOverlay(titlesLayer, 'Map Titles');
  const hashLayers = useHash ? getMapLayersFromHash() : null;
  if (hashLayers ? hashLayers.includes('map-titles') : !titlesLayer.viewerOff) {
    map.restoringLayers = true;
    map.addLayer(titlesLayer);
    map.restoringLayers = false;
  }
}
// localsite basemaps hold their titles within the basemap (cartoOrEsri marks them isMapTitles),
// so the Map Titles checkbox shows or hides those tiles.
function trackLocalsiteMapTitles(map, control, useHash = true) {
  const titlesLayer = createMapTitlesLayer();
  const titleTiles = () => {
    const tiles = [];
    map.eachLayer(layer => { if (layer.options && layer.options.isMapTitles) tiles.push(layer); });
    return tiles;
  };
  const showTitles = () => titleTiles().forEach(tiles => tiles.setOpacity(map.hasLayer(titlesLayer) ? 1 : 0));
  titlesLayer.on('add remove', showTitles);
  const sync = () => {
    syncMapTitles(map, control, titlesLayer, titleTiles().length > 0, useHash);
    showTitles();
  };
  map.on('baselayerchange', sync);
  map.on('layeradd', e => { if (e.layer.options && e.layer.options.isMapTitles) sync(); }); // Includes a CARTO to Esri swap
  sync();
  return titlesLayer;
}

// Transit checkboxes in display order: MARTA when the state hash includes GA, then public transit and
// railways everywhere. states limits a layer to those states.
const MAP_TRANSIT_LAYERS = [
  {id: 'marta-rail', label: 'MARTA Rail', states: ['GA'], create: () => transitRouteLayer(theroot + 'map/transit/marta-rail.geojson', 4, 0.9, MARTA_ATTRIBUTION)},
  {id: 'marta-bus', label: 'MARTA Bus', states: ['GA'], create: () => transitRouteLayer(theroot + 'map/transit/marta-bus.geojson', 2, 0.7, MARTA_ATTRIBUTION)},
  // OpenPTMap: worldwide rail, tram and bus routes from OpenStreetMap, as a transparent overlay
  {id: 'public-transit', label: 'Public Transit', create: () => L.tileLayer('https://pt.facilmap.org/tile/{z}/{x}/{y}.png', {
    minZoom: 3, maxZoom: 19, maxNativeZoom: 18, tileSize: 256, opacity: 0.8, zIndex: MAP_OVERLAY_TILES_ZINDEX,
    attribution: '<a href="https://wiki.openstreetmap.org/wiki/Openptmap">OpenPTMap</a> | &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  })},
  {id: 'freight-rail', label: 'Freight Rail', create: () => L.tileLayer('https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png', {
    minZoom: 2, maxZoom: 19, tileSize: 256, zIndex: MAP_OVERLAY_TILES_ZINDEX, attribution: '<a href="https://www.openrailwaymap.org/">OpenRailwayMap</a>'
  })}
];
const MARTA_ATTRIBUTION = '<a href="https://itsmarta.com/app-developer-resources.aspx">MARTA GTFS</a>';

// The transit layers for a comma-separated list of states
function mapTransitLayerDefs(states) {
  const stateList = String(states || '').toUpperCase().split(',').map(state => state.trim());
  return MAP_TRANSIT_LAYERS.filter(def => !def.states || def.states.some(state => stateList.includes(state)));
}

// Keeps a map's transit checkboxes in step with the states, adding and removing MARTA as GA comes and goes.
// Transit checkboxes stay at the top of the list, above the datasets. A newly added layer is checked
// when the layers hash lists it.
// restoreFromHash is false for second maps, since the layers hash belongs to the main map.
function syncMapTransitLayers(map, control, states, restoreFromHash = true) {
  const wanted = mapTransitLayerDefs(states);
  const transitItems = () => control.getLayerItems().filter(item => item.overlay && item.layer.isTransitLayer);
  transitItems().filter(item => !wanted.some(def => def.id === item.layer.mapLayerId)).forEach(item => {
    if (map.hasLayer(item.layer)) map.removeLayer(item.layer);
    control.removeLayer(item.layer);
  });
  const hashLayers = restoreFromHash ? (getMapLayersFromHash() || []) : [];
  wanted.forEach((def, index) => {
    if (transitItems().some(item => item.layer.mapLayerId === def.id)) return;
    const layer = def.create();
    layer.mapLayerId = def.id;
    layer.isTransitLayer = true;
    control.addOverlay(layer, def.label, null, index);
    if (hashLayers.includes(def.id)) {
      map.restoringLayers = true;
      map.addLayer(layer);
      map.restoringLayers = false;
    }
  });
}
consoleLog("start localsite");

// Common function to find script with delay handling for DOM recognition
// NOTE: This Promise will NOT wait forever - it has a built-in 1-second timeout.
// If script is not found immediately, it waits 1000ms then resolves with either 
// the found script or null (never rejects, preventing infinite waiting).
function findScript(scriptName = 'localsite.js') {
    return new Promise((resolve, reject) => {
        let scripts = document.getElementsByTagName('script'); 
        let myScript;
        
        // Try to find the specified script
        for (var i = 0; i < scripts.length; ++i) {
            if(scripts[i].src && scripts[i].src.indexOf(scriptName) !== -1){
                myScript = scripts[i];
                break;
            }
        }
        
        if (!myScript) {
            console.log(`%cALERT: ${scriptName} was not yet recognized in the DOM. Waiting for second attempt...`, 'color: red; background: yellow; font-size: 14px');
            
            // Handle delay if script is not found by adding retry with timeout
            // This ensures the Promise resolves within 1 second, never hanging indefinitely
            setTimeout(function() {
                let scripts = document.getElementsByTagName('script'); 
                for (var i = 0; i < scripts.length; ++i) {
                    if(scripts[i].src && scripts[i].src.indexOf(scriptName) !== -1){
                        myScript = scripts[i];
                        break;
                    }
                }
                
                if (myScript) {
                    console.log(`%cGot ${scriptName} from DOM after delay!`, 'color: green; background: yellow; font-size: 14px');
                    resolve(myScript);
                } else {
                    console.log(`%c${scriptName} still not found after delay. Using fallback.`, 'color: orange; background: yellow; font-size: 14px');
                    resolve(null); // Always resolves (never hangs), even when script not found
                }
            }, 1000);
        } else {
            resolve(myScript);
        }
    });
}

// Ensure local_app exists and extend it with all required methods
// The folder localsite.js was loaded from, e.g. "https://model.earth/localsite/", "http://localhost:8887/folder/localsite/"
// (localsite within folders) or "https://cdn.jsdelivr.net/gh/ModelEarth/localsite@main/" (no adjacent localsite).
// Its supporting files (js/, css/, header.html, info/) are always relative to it. Null when the script isn't found.
function localsiteScriptBase() {
  const scripts = document.getElementsByTagName('script');
  for (let i = 0; i < scripts.length; i++) {
    const match = (scripts[i].src || '').split(/[?#]/)[0].match(/^(.*\/)js\/localsite\.js$/);
    if (match) return match[1];
  }
  return null;
}
// A root-relative path (e.g. "/auth/js/auth-plugin.js" from support/site/config.yaml) on the site localsite.js came from.
// Unchanged when that's this page's own site; on a page from another site it gets that site's origin.
function localsiteSiteUrl(path) {
  if (typeof path !== 'string' || path.charAt(0) !== '/' || path.charAt(1) === '/') return path;
  const base = localsiteScriptBase();
  if (!base) return path;
  const origin = new URL(base, location.href).origin;
  return origin === location.origin ? path : origin + path;
}
// The webroot holding localsite (including any folders), when localsite.js is in a folder named localsite. Else null.
function localsiteWebrootFromScript() {
  const base = localsiteScriptBase();
  return base && /\/localsite\/$/.test(base) ? base.replace(/\/localsite\/$/, '') : null;
}
// A file in localsite, e.g. localsitePath("img/logo/modelearth/model-earth.png"), wherever localsite.js was loaded from:
// the site root, within folders, or a CDN. Use instead of "/localsite/...", which assumes localsite is at the site root.
function localsitePath(path) {
  return local_app.localsite_root() + String(path).replace(/^\//, '');
}
// A file in another repo of the webroot holding localsite, e.g. webrootPath("/team/projects/map/cities.csv").
// Use instead of root-absolute paths like "/team/...", which assume the webroot is the site root.
// When localsite.js comes from the page's own site, the path stays on that site (with any folders before localsite),
// so local servers on any port use their own files. From a CDN or another site, it's under local_app.web_root().
// Repos no longer in the webroot, e.g. "/apps/...", always come from https://model.earth.
function webrootPath(path) {
  path = '/' + String(path).replace(/^\//, '');
  if (['apps'].indexOf(path.split('/')[1]) >= 0) return 'https://model.earth' + path;
  const base = localsiteScriptBase();
  if (!base) return path;
  const sameSite = location.protocol === 'file:' ? base.indexOf('file:') === 0 : base.indexOf(location.origin + '/') === 0;
  if (!sameSite) return local_app.web_root() + path;
  const webroot = localsiteWebrootFromScript();
  return webroot ? webroot + path : path;
}

window.local_app = window.local_app || {};

// Add localsite methods to local_app (extending existing object if it already has web_root)
(function(module) {
    let _args = {}; // private, also worked as []
    let localsite_repo;
    let modelearth_repo;
    let local_app = window.local_app; // Reference to global local_app

    // Extend local_app with localsite methods
    local_app.init = local_app.init || function(Args) {
        _args = Args;
        // some other initialising
    };
    
    local_app.helloWorld = local_app.helloWorld || function() {
        //alert('Hello World! -' + _args[0]);
        //alert('Hello World! -' + _args.test1);
        alert(Object.keys(_args)[0]);
    };
    
    local_app.localsite_root = local_app.localsite_root || function() {
            if (localsite_repo) { // Use cached value if available
              return(localsite_repo);
            }
            // The folder localsite.js came from, at the root, within folders, or on a CDN
            const scriptBase = localsiteScriptBase();
            if (scriptBase) {
              localsite_repo = scriptBase;
              return scriptBase;
            }
            //alert("get localsite_repo");

            let scriptFolder = localsite_folder_from_script();
            if (scriptFolder) {
              localsite_repo = scriptFolder;
              return (scriptFolder);
            }

            // Otherwise get web_root and append "/localsite/"
            let web_root = this.web_root();
            let theroot = web_root + "/localsite/";
            
            // Handle special case for Georgia domain
            if (location.host.indexOf("georgia") >= 0) { 
              // For feedback link within embedded map, and ga-layers.json
              // Keep the theroot as determined by web_root + "/localsite/"
              // This maintains compatibility with embedded maps
            }
            
            localsite_repo = theroot; // Cache to reduce repeated calls
            return (theroot);
    };
    
    local_app.community_data_root = local_app.community_data_root || function() { // General US states and eventually some international
            let theroot = "https://model.earth/community-data/";
            if (location.host.indexOf('localhost') >= 0 && !onlineApp) {
              theroot = location.protocol + '//' + location.host + '/community-data/';
            }
            return (theroot);
    };
    
    local_app.web_root = local_app.web_root || function() { // General US states and eventually some international
            // Check if web_root was already populated by widget-embed.js or other scripts
            // Avoid infinite recursion by checking if window.local_app is a different object
            if (window.local_app && window.local_app !== local_app && 
                typeof window.local_app.web_root === 'function') {
                // Use the existing function from widget-embed.js or other source
                let existingResult = window.local_app.web_root();
                if (existingResult) {
                    modelearth_repo = existingResult; // Cache the result
                    return existingResult;
                }
            }
            
            if (modelearth_repo) { // Use cached value if available
                return modelearth_repo;
            }
            
            let theroot = "https://model.earth";

            // Try to find script synchronously first, prioritizing localsite.js
            let scripts = document.getElementsByTagName('script'); 
            let myScript;
            
            // Use path to localsite.js as location for supporting files - for embedding
            for (var i = 0; i < scripts.length; ++i) {
                if(scripts[i].src && scripts[i].src.indexOf('localsite.js') !== -1){
                    myScript = scripts[i];
                    break;
                }
            }
            
            // If localsite.js not found, try map-embed.js as fallback
            /*
            if (!myScript) {
                for (var i = 0; i < scripts.length; ++i) {
                    if(scripts[i].src && scripts[i].src.indexOf('map-embed.js') !== -1){
                        myScript = scripts[i];
                        break;
                    }
                }
            }
            */

            if (!myScript) {
                // If not found, try async approach (for future calls)
                findScript('localsite.js').then(script => {
                    if (script) {
                        let hostnameAndPort = extractHostnameAndPort(script.src);
                        let result = theroot;
                        if (hostnameAndPort != window.location.hostname + ((window.location.port) ? ':'+window.location.port :'')) {
                            result = hostnameAndPort;
                        } else if ((location.host.indexOf('localhost') >= 0 && location.port == "8887") || location.host.indexOf('127.0.0.1') >= 0) {
                            result = location.protocol + '//' + location.host;
                        }
                        modelearth_repo = result; // Cache for future calls
                    } else {
                        /*
                        // Try map-embed.js as fallback if localsite.js fails
                        findScript('map-embed.js').then(fallbackScript => {
                            if (fallbackScript) {
                                let hostnameAndPort = extractHostnameAndPort(fallbackScript.src);
                                let result = theroot;
                                if (hostnameAndPort != window.location.hostname + ((window.location.port) ? ':'+window.location.port :'')) {
                                    result = hostnameAndPort;
                                } else if ((location.host.indexOf('localhost') >= 0 && location.port == "8887") || location.host.indexOf('127.0.0.1') >= 0) {
                                    result = location.protocol + '//' + location.host;
                                }
                                modelearth_repo = result; // Cache for future calls
                            }
                        });
                        */
                    }
                });
                // Return default for immediate use
                console.log("There was an alert here for months, but it wasn't reached (displayed) to my knowledge - LH. theroot: " + theroot)
                return theroot;
            }
            
            let hostnameAndPort = extractHostnameAndPort(myScript.src);
            // The webroot holding localsite, including any folders (null when localsite.js is on a CDN)
            const scriptWebroot = localsiteWebrootFromScript();
            if (hostnameAndPort != window.location.hostname + ((window.location.port) ? ':'+window.location.port :'')) {
              // External webroot. A CDN copy of localsite has no sibling repos, so those come from model.earth.
              modelearth_repo = scriptWebroot || theroot; // Cache result
              return (modelearth_repo);
            }
            // Currently assuming all other ports don't have localsite folder.
            if ((location.host.indexOf('localhost') >= 0 && location.port == "8887") || location.host.indexOf('127.0.0.1') >= 0) {
              theroot = scriptWebroot || (location.protocol + '//' + location.host);
            }
            modelearth_repo = theroot; // Cache result
            return (theroot);
    };
    
    local_app.topojson_root = local_app.topojson_root || function() { // General US states and eventually some international
            // These repos will typically reside on github, so no localhost.
            let theroot = "https://model.earth";
            //alert("hack")
            //theroot = "http://localhost:8887";
            if (!onlineApp) {
              theroot = "";
            }
            return (theroot);
    };
    
    local_app.custom_data_root = local_app.custom_data_root || function() { // Unique US states - will use javascript, domain, cookies and json.
            let theroot = location.protocol + '//' + location.host;
            //if (location.host.indexOf('localhost') < 0) {
            //  theroot = ""; // Could be pointed at a site-specific domain and folder for additional map .csv files.
            //}
            return (theroot);
    };

})(local_app); // End of extending local_app

//local_app.loctitle = "what"
//alert(local_app.loctitle);

//local_app.init(["somevalue", 1, "controlId"]); // Does not work since switched from array to objdec
//local_app.init({test1: "1", controlId: "okay"});
//local_app.helloWorld("test2");

// Above can also be used as alternative to placing params in javascript include path:
// https://stackoverflow.com/questions/2190801/passing-parameters-to-javascript-files


// USE params (plural) to isolate within functions when creating embedable widgets.
// USE param for any html page using localsite.js.
// mix gives priority to the first (allowing it to delete using blanks). extend gives priority to the second.
let paramIncludeFile = getParamInclude(); // From localsite.js include file param.

if(typeof hiddenhash == 'undefined') {
  var hiddenhash = {};
}
if (hiddenhash.geoview) {
    console.log("BUG L1 hiddenhash.geoview " + hiddenhash.geoview);
}
// param values from page are placed in hiddenhash. (UNLESS THEY ARE ALREADY IN THE HASH.)
// hiddenhash is loaded into hash in gethash if hash does not have an existing value.
// priorHash holds the initial param value hardcoded in page, then changes with each hash update.
if(typeof param != 'undefined') { // From settings in HTML page
  // hiddenhash and hash allow params to be altered after initial load.
  // hiddenhash DOES NOT contain location.search
  hiddenhash = mix(hiddenhash,paramIncludeFile); // Before URL values added. Priority to hiddenhash.
  hiddenhash = mix(param,hiddenhash); // param set in page takes priority over param set on localsite.js URL.

  // param includes location.search, but might not need to.
  // param is coming in from page settings, so we give it priority over localsite.js includes and the URL
  param = mix(param,loadParams(location.search,location.hash)); // Priority to first, the param values set in page.
  param = mix(param,paramIncludeFile);

} else { // No param object in page, but could be set in localsite.js include.
  hiddenhash = mix(hiddenhash,paramIncludeFile);
  var param = {};

  // Now we add in the hash, after hiddenhash is set without hash
  // TO DO - comment this line out since window.param seems to also sets param.  (Observed that in embed.js or map.js)
  param = structuredClone(extend(true, loadParams(location.search,location.hash), paramIncludeFile)); // Subsequent overrides first giving priority to setting in page over URL. Clone/copy object without entanglement. 
  //param = loadParams(location.search,location.hash); // Includes localsite.js include.

  // Allows embed.js to access. 
  window.param = structuredClone(extend(true, loadParams(location.search,location.hash), paramIncludeFile)); // Subsequent overrides first giving priority to setting in page over URL. Clone/copy object without entanglement. 
  
  //alert("param set in localsite. param.map " + param.map);
}

if (param.state) {
  defaultState = param.state; // For /explore/locations/index.html
}
// TO DO: Add paramIncludeFile to call once rather than in both function
function getParamInclude() {
  let paramInclude = {};
  let scripts = document.getElementsByTagName('script'); 
  let myScript = scripts[ scripts.length - 1 ]; // Last script on page, typically the current script localsite.js
  // But use localsite.js
  for (var i = 0; i < scripts.length; ++i) {
      if(scripts[i].src && scripts[i].src.indexOf('localsite.js') !== -1){
        myScript = scripts[i];
      }
  }
  //let myScript = null;
  // Now try to find one containing map-embed.js
  /*
  for (var i = 0; i < scripts.length; ++i) {
      if(scripts[i].src && scripts[i].src.indexOf('map-embed.js') !== -1){
        myScript = scripts[i];
      }
  }
  */

  // Check if script resides on current server.
  //alert("myScript.src hostname and port: " + extractHostnameAndPort(myScript.src) + "\rwindow.location hostname and port: " + window.location.hostname + ((window.location.port) ? ':'+window.location.port :''));

  //local_app.localsite_root("https://model.earth");
  //alert(local_app.localsite_root())

  let includepairs = myScript.src.substring(myScript.src.indexOf('?') + 1).split('&');
  for (let i = 0; i < includepairs.length; i++) {
    if(!includepairs[i]) continue;
    let pair = includepairs[i].split('=');
    if (pair[1]) {
      paramInclude[pair[0].toLowerCase()] = decodeURIComponent(pair[1].replace(/\+/g, " "));
      //consoleLog("Param from javascript include: " + pair[0].toLowerCase() + " " + decodeURIComponent(pair[1]));
    }
  }
  return paramInclude;
}

// Loads params with priority given to:
// 1. Hash values on URL.
// 2. Parameters on URL.
// 3. Parameters on javascript include file.
function loadParams(paramStr,hashStr) {
  paramStr = paramStr.substring(paramStr.indexOf('?') + 1);
  hashStr = hashStr.substring(hashStr.indexOf('#') + 1);
  // NOTE: Hardcoded to pull params from last script, else 'embed-map.js' only
  // Get Script - https://stackoverflow.com/questions/403967/how-may-i-reference-the-script-tag-that-loaded-the-currently-executing-script
  let scripts = document.getElementsByTagName('script'); 
  //let myScript = scripts[ scripts.length - 1 ]; // Last script on page, typically the current script localsite.js
  let myScript = null;

  for (var i = 0; i < scripts.length; ++i) {
      if(scripts[i].src && scripts[i].src.indexOf('localsite.js') !== -1){
        myScript = scripts[i];
        break;
      }
  }

  // Now try to find one containging embed-map - to be removed
  //for (var i = 0; i < scripts.length; ++i) {
  //    if(scripts[i].src && scripts[i].src.indexOf('map-embed.js') !== -1){
  //      myScript = scripts[i];
  //    }
  //}
  //alert(myScript.src);

  let params = {};
  //console.log("Get param from " + myScript.src);
  let includepairs = myScript.src.substring(myScript.src.indexOf('?') + 1).split('&');
  for (let i = 0; i < includepairs.length; i++) {
    if(!includepairs[i]) continue;
    let pair = includepairs[i].split('=');
    params[pair[0].toLowerCase()] = decodeURIComponent(pair[1]);
    //consoleLog("Param from javascript include: " + pair[0].toLowerCase() + " " + decodeURIComponent(pair[1]));
  }

  let pairs = paramStr.split('&');
  for (let i = 0; i < pairs.length; i++) {
      if(!pairs[i])
          continue;
      let pair = pairs[i].split('=');
      params[decodeURIComponent(pair[0]).toLowerCase()] = decodeURIComponent(pair[1]);
  }
   
  let hashPairs = hashStr.split('&');
  for (let i = 0; i < hashPairs.length; i++) {
      if(!hashPairs[i])
          continue;
      if (hashPairs[i].indexOf("=") == -1) {
        if (!params[""]) {
          params[""] = decodeURIComponent(hashPairs[i]);  // Allows a standalone hash token in any position.
        }
        continue;
      }
      let hashPair = hashPairs[i].split('=');
      params[decodeURIComponent(hashPair[0]).toLowerCase()] = decodeURIComponent(hashPair[1]);
   }
   
   return params;
}
function mix(incoming, target) { // Combine two objects, priority to incoming. Delete blanks indicated by incoming.
   let target2;

   let target1 = structuredClone(extend(true, {}, target)); // Clone/copy object without entanglement - prevents making hashhidden = hash
   //console.log("mix incoming and default (target). Incoming has priority.");
   //console.log(incoming);
   //console.log(target);
   if (window.jQuery) {
    target2 = structuredClone(extend(true, target1, incoming)); // structuredClone prevents entanglement, subsequent overrides first.
   } else {
    consoleLog("USING non-jquery extend")
    // This non-JQuery extend results in "Uncaught (in promise) RangeError: Maximum call stack size exceeded" with map.js mix(dp,defaults)
    target2 = structuredClone(extend(true, target1, incoming)); // Clone/copy object without entanglement, subsequent overrides first.
   }
   for(var key in incoming) {
     if (incoming.hasOwnProperty(key)) {
        if (incoming[key] === null || incoming[key] === undefined || incoming[key] === '') {
          delete target2[key];
        } else {
          // Already set by extend above.
          //target2[key] = incoming[key];
        }
     }
   }
   //console.log("mixed output");
   //console.log(target2);
   return target2;
}
function getHash() {
  let hash = mix(getHashOnly(),hiddenhash); // Includes hiddenhash
  // geoview=us works the same as geoview=country. The URL keeps "us", since updateHash() builds from getHashOnly().
  if (hash.geoview === 'us') hash.geoview = 'country';
  return hash;
}
function ensureHideWhenGeoviewStyle() {
  if (document.getElementById('hide-when-geoview-style')) return;
  var style = document.createElement('style');
  style.id = 'hide-when-geoview-style';
  style.textContent = '.hash-has-geoview .hideWhenGeoview{display:none !important;}';
  document.head.appendChild(style);
}
// A nullschool map path: "current" or a time (2026/11/24/2100Z), then a mode, such as wind (Air) or ocean, at any height,
// with any overlay and projection, as the #beanPanel filters write them (earth-filters.js formatEarthFiltersHash()).
function isEarthHashValue(token) {
  return typeof token === 'string' && /^(current|\d{4}\/\d{1,2}\/\d{1,2}\/\d{3,4}Z)\/(wind|ocean|chem|particulates|space|bio)\//.test(token);
}
function syncDerivedHiddenhashFromHashOnly() {
  let hashOnly = getHashOnly();
  if (!hashOnly.geoview) {
    if (isEarthHashValue(hashOnly.earth) || isEarthHashValue(hashOnly[""])) {
      hiddenhash.geoview = 'earth';
    } else if (hiddenhash.geoview == 'earth') {
      delete hiddenhash.geoview;
    }
  }
}
function syncHideWhenGeoviewFromHash() {
  let hash = getHash();
  let hasGeoview = !!hash.geoview;
  ensureHideWhenGeoviewStyle();
  document.documentElement.classList.toggle('hash-has-geoview', hasGeoview);
  if (document.body) {
    document.body.classList.toggle('hash-has-geoview', hasGeoview);
  }
  document.querySelectorAll('.hideWhenGeoview').forEach(function(el) {
    el.style.display = hasGeoview ? 'none' : '';
  });
}
function getHashOnly() {
  return (function (pairs) {
    if (pairs == "") return {};
    var result = {};
    pairs.forEach(function (pair) {
      if (!pair) {
        return;
      }
      if (pair.indexOf('=') === -1) {
        if (!result[""]) {
          result[""] = decodeURIComponent(pair);
        }
        return;
      }
      // Split the pair on "=" to get key and value
      let keyValue = pair.split('=');
      let key = keyValue[0];
      let value = keyValue.slice(1).join('=');
      // Replace "%26" with "&" in the value
      value = value.replace(/%26/g, '&');

      // Reserved names aren't hash keys
      if (key.split('.').some(function(k) { return ['__proto__', 'constructor', 'prototype'].includes(k); })) {
        return;
      }
      
      // Handle nested object structure for any dotted keys
      if (key.includes('.')) {
        let keys = key.split('.');
        let current = result;
        
        // Navigate/create the nested structure
        for (let i = 0; i < keys.length - 1; i++) {
          if (!current[keys[i]]) {
            current[keys[i]] = {};
          }
          current = current[keys[i]];
        }
        
        // Set the final value
        current[keys[keys.length - 1]] = value;
      } else {
        result[key] = value;
      }
    });
    return result;
  })(window.location.hash.substr(1).split('&'));
}

// updateHash avoids triggering hash change event.
// Also called by goHash, which does trigger hash change event.

function updateHash(addToHash, addToExisting, removeFromHash) {
    //alert("updateHash object: " + JSON.stringify(addToHash))
    //let debugMsg = "updateHash called with: " + JSON.stringify(addToHash) + " addToExisting: " + addToExisting + " isPopstateNavigation: " + (typeof isPopstateNavigation !== 'undefined' ? isPopstateNavigation : "undefined");
    //alert(debugMsg);
    console.log("updateHash called with:", JSON.stringify(addToHash), "addToExisting:", addToExisting);
    let hash = {}; // Limited to this function
    if (addToExisting != false) {
      hash = getHashOnly(); // Include all existing. Excludes hiddenhash.
    }
    console.log("updateHash addToHash:", addToHash)
    const newObj = {}; // For removal of blank keys in addToHash
    Object.entries(addToHash).forEach(([k, v]) => {
      if (v != null) {
        newObj[k] = addToHash[k];
      }
    });
    // Secondary way to remove, using a string
    if (removeFromHash) {
      if (typeof removeFromHash == "string") {
        removeFromHash = removeFromHash.split(",");
      }
      for(var i = 0; i < removeFromHash.length; i++) {
          delete hash[removeFromHash[i]];
          delete hiddenhash[removeFromHash[i]];
      }
    }
    hash = mix(newObj,hash); // Gives priority to addToHash
    
    // Flatten nested objects for URLSearchParams
    const flatHash = {};
    Object.entries(hash).forEach(([key, value]) => {
        if (value && typeof value === 'object' && !Array.isArray(value)) {
            // Flatten nested object properties
            Object.entries(value).forEach(([subKey, subValue]) => {
                // Encode & characters in values to prevent hash parsing issues
                flatHash[`${key}.${subKey}`] = String(subValue).replace(/&/g, '%26');
            });
        } else {
            // Encode & characters in values to prevent hash parsing issues
            flatHash[key] = String(value).replace(/&/g, '%26');
        }
    });
    
    let standaloneHashKey = "";
    if (typeof flatHash[""] !== "undefined" && flatHash[""] !== "") {
      standaloneHashKey = decodeURIComponent(encodeURIComponent(String(flatHash[""])));
      delete flatHash[""];
    }
    const hashParamString = decodeURIComponent(new URLSearchParams(flatHash).toString()); // decode to display commas and slashes in URL hash values
    const hashString = standaloneHashKey
      ? (hashParamString ? standaloneHashKey + "&" + hashParamString : standaloneHashKey)
      : hashParamString;
    var pathname = window.location.pathname.replace(/\/\/+/g, '\/')
    var queryString = "";
    if (window.location.search) { // Existing, for parameters that are retained as hash changes.
      queryString += window.location.search; // Contains question mark (?)
    }
    if (hashString) { // Remove the hash here if adding to other
      queryString += "#" + hashString;
    }
    let searchTitle = 'Page ' + hashString;
    let newURL = pathname + queryString;
    let currentURL = window.location.pathname + window.location.search + window.location.hash;
    console.log("pushState - Old URL:", currentURL, "New URL:", newURL);

    // Only push to history if the URL is actually changing
    if (currentURL !== newURL) {
      // Use replaceState during back/forward navigation to avoid creating new history entries
      if (typeof isPopstateNavigation !== 'undefined' && isPopstateNavigation) {
        // alert("Using REPLACESTATE\nOld: " + currentURL + "\nNew: " + newURL); // Temp for testing
        window.history.replaceState("", searchTitle, newURL);
        console.log("replaceState executed - history entry updated (popstate navigation)");
      } else {
        //alert("Using PUSHSTATE\nOld: " + currentURL + "\nNew: " + newURL); // Temp for testing
        window.history.pushState("", searchTitle, newURL);
        console.log("pushState executed - new history entry created");
      }
    } else {
      console.log("SKIPPING history update - URL unchanged\nURL: " + currentURL); // Temp for testing
      console.log("pushState/replaceState skipped - URL unchanged");
    }
}
function goHash(addToHash,removeFromHash) {
  //alert("goHash called with: " + JSON.stringify(addToHash) + "\nremoveFromHash: " + removeFromHash);
  consoleLog("goHash\n" + JSON.stringify(addToHash, null, 2));
  // Get and normalize the current hash
  const currentHash = normalizeHash(window.location.hash);
  updateHash(addToHash,true,removeFromHash); // true = Include all of existing hash
  // Get and normalize the new hash after updateHash() runs
  const newHash = normalizeHash(window.location.hash);
  // Only trigger the event if the normalized hash actually changed
  if (currentHash !== newHash) {
    //console.log("goHash triggering hashChangeEvent\nOld hash: " + currentHash + "\nNew hash: " + newHash);
    triggerHashChangeEvent();
  } else {
    consoleLog("goHash NOT triggering hashChangeEvent - hash unchanged");
  }
}
// Like goHash but uses replaceState so the change does not create a browser history entry.
// Use when toggling UI state (e.g. opening a settings panel) so the user can press Back
// without the panel reopening.
function goHashNoHistory(addToHash,removeFromHash) {
  consoleLog("goHashNoHistory\n" + JSON.stringify(addToHash, null, 2));
  const currentHash = normalizeHash(window.location.hash);
  isPopstateNavigation = true; // Causes updateHash to use replaceState instead of pushState
  updateHash(addToHash,true,removeFromHash);
  isPopstateNavigation = false;
  const newHash = normalizeHash(window.location.hash);
  if (currentHash !== newHash) {
    triggerHashChangeEvent();
  } else {
    consoleLog("goHashNoHistory NOT triggering hashChangeEvent - hash unchanged");
  }
}
function go(addToHash) {
  consoleLog("go ")
  // Get and normalize the current hash
  const currentHash = normalizeHash(window.location.hash);
  updateHash(addToHash,false); // Drop existing
  // Get and normalize the new hash after updateHash() runs
  const newHash = normalizeHash(window.location.hash);
  // Only trigger the event if the normalized hash actually changed
  if (currentHash !== newHash) {
    triggerHashChangeEvent();
  }
}

// While Sveltia CMS is on the page, a #/... hash is its route (e.g. #/collections/page/entries/markdown),
// not the page's hash params, so hash change handlers leave the page as it is. closeCMS restores the page's hash.
function isCmsRouteHash() {
  return location.hash.indexOf('#/') === 0 && !!document.getElementById('nc-root');
}

// Used only when comparing if hash has changed.
// Function to normalize the hash by sorting key-value pairs and converting keys to lowercase
function normalizeHash(hashString) {
  if (!hashString.startsWith("#")) return "";

  const params = new URLSearchParams(hashString.substring(1));
  const sortedParams = new URLSearchParams();

  // Normalize keys to lowercase, keep values unchanged, and sort by keys
  [...params.entries()]
    .map(([key, value]) => [key.toLowerCase(), value]) // Only lowercase keys
    .sort()
    .forEach(([key, value]) => {
      sortedParams.append(key, value);
    });

  return sortedParams.toString();
}

// Used by navigation.js, map.js
if(typeof priorHash == 'undefined') {
  var priorHash = {};
}
//let nextPriorHash = {};
let nextPriorHash = structuredClone(param); // Param values set in pages and the include URL are passed forward as a hiddenhash.
// param includes the URL hash, including its geoview. The first hashChanged() in navigation.js (on document ready,
// with an empty priorHash) opens the location filter for it, so the first hashChangeEvent must not see the geoview
// as changed, or filterLocationChange() closes and reopens #geoPicker on the first map click.
var isPopstateNavigation = false; // Flag to track if we're in a back/forward navigation. Temp for testing
// Triggers custom hashChangeEvent in multiple widgets.
// Exception, React widgets use a different process.
var triggerHashChangeEvent = function () {
    syncDerivedHiddenhashFromHashOnly();
    // priorHash includes remaining values in hiddenhash (which originate from param values in page)
    priorHash = structuredClone(nextPriorHash || {});
    //alert("hiddenhash.geoview " + hiddenhash.geoview);
    //nextPriorHash = getHashOnly();
    nextPriorHash = getHash(); // Includes hiddenhash

    // Create a new event
    var event = new CustomEvent('hashChangeEvent');
    // Dispatch the event
    document.dispatchEvent(event);
};
document.addEventListener('hashChangeEvent', syncHideWhenGeoviewFromHash, false);
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function() {
    syncDerivedHiddenhashFromHashOnly();
    syncHideWhenGeoviewFromHash();
  });
} else {
  syncDerivedHiddenhashFromHashOnly();
  syncHideWhenGeoviewFromHash();
}

// COMMON
function loadScript(url, callback)
{
  //let urlID = url.replace(/^.*\/\/[^\/]+/, ''); // Allows id's to always omit the domain.
  let urlID = getUrlID3(url);
  var loadFile = true;

    // TODO: load a comma separated list of filenames in param.existing_files into an array that can be searched here. Try to allow for
    // minified and debug versions, i.e. use the filename only and no extension. Load the array outside of this function so the array
    // doesn't have to be rebuilt each time this function is called.
  if (param.existing_files == "jquery" && url.indexOf(param.existing_files) >= 0) {
     loadFile = false;
  }

  // Nested calls are described here: https://books.google.com/books?id=ZOtVCgAAQBAJ&pg=PA6&lpg=PA6
  if (loadFile && !document.getElementById(urlID)) { // Prevents multiple loads.
      consoleLog("loadScript seeking " + url + " via urlID: " + urlID);
      var script = document.createElement('script');
      script.type = 'text/javascript';
      script.src = url;
      script.id = urlID; // Prevents multiple loads.

      var head = document.getElementsByTagName('head')[0];
      head.appendChild(script);

      script.onload = function() {
        consoleLog("loadScript loaded: " + url); // Once the entire file is processed.
        if(callback) callback();
      }
  } else {
    consoleLog("loadScript script already available: " + url + " via ID: " + urlID);
    if(callback) callback();
  }
}

var localsite_repo3; // TEMP HERE
/*
function extractHostnameAndPort(url) { // TEMP HERE
    consoleLog("hostname from: " + url);
    let hostname;
    let protocol = "";
    //find & remove protocol (http, ftp, etc.) and get hostname

    if (url.indexOf("//") > -1) {
        protocol = url.split('//')[0] + "//"; // Retain http or https
        hostname = protocol + url.split('/')[2];
    } else {
        hostname = url.split('/')[0];
    }

    //find & remove port number
    //hostname = hostname.split(':')[0];
    //find & remove "?"
    hostname = hostname.split('?')[0];

    console.log("hostname: " + hostname);
    return hostname;
}
*/

function toggleFullScreen(alsoToggleHeader) {
  if (document.fullscreenElement && !alsoToggleHeader) { // Already fullscreen and not small header
    consoleLog("Already fullscreenElement");
    if (alsoToggleHeader) {
      hideHeaderBar();
    }
    if (document.exitFullscreen) {
      consoleLog("Exit fullscreen")
      document.exitFullscreen();
      if (alsoToggleHeader) {
        showHeaderBar();
        $('.reduceSlider').hide();
        $('.expandSlider').show();
      } else {
        $('.reduceFromFullscreen').hide();
        $('.expandToFullscreen').show();
      }
      return;
    }
  }
  if ((document.fullScreenElement && document.fullScreenElement !== null) ||    
   (!document.mozFullScreen && !document.webkitIsFullScreen)) {
    // EXPAND
    // Only if video is not visible. Otherwise become black.
    $('.moduleBackground').css({'z-index':'0'});   
    $('.expandFullScreen span').text("Shrink");
    // To do: Change icon to &#xE5D1;
    if (document.documentElement.requestFullScreen) {  
      document.documentElement.requestFullScreen();  
    } else if (document.documentElement.mozRequestFullScreen) {  
      document.documentElement.mozRequestFullScreen();  
    } else if (document.documentElement.webkitRequestFullScreen) {  
      document.documentElement.webkitRequestFullScreen(Element.ALLOW_KEYBOARD_INPUT);  
    }
    
    if (alsoToggleHeader) { // Use only small header
      hideHeaderBar();
      $("#filterFieldsHolder").addClass("filterFieldsHolderFixed");
      $("body").addClass("filterFieldsBodyTop");
      $(".pagecolumn").removeClass("pagecolumnLower");
      $('.expandSlider').hide();
      $('.reduceSlider').show();
    } else {
      $('.expandToFullscreen').hide();
      $('.reduceFromFullscreen').show();
    }
  } else {
    $('.moduleBackground').css({'z-index':'-1'}); // Allows video to overlap.
    $('.expandFullScreen span').text("Expand");
    if (document.cancelFullScreen) {  
      document.cancelFullScreen();  
    } else if (document.mozCancelFullScreen) {  
      document.mozCancelFullScreen();  
    } else if (document.webkitCancelFullScreen) {  
      document.webkitCancelFullScreen();  
    }
    if (alsoToggleHeader) { // Restore taller header bar
      showHeaderBar();
      $("#filterFieldsHolder").removeClass("filterFieldsHolderFixed");
      $("body").removeClass("filterFieldsBodyTop");
      $(".pagecolumn").addClass("pagecolumnLower");
      $(".pagecolumn").removeClass("pagecolumnToTop");
      $('.reduceSlider').hide();
      $('.expandSlider').show();
    } else {
      $('.reduceFromFullscreen').hide();
      $('.expandToFullscreen').show();
    }
  }
}

// Determined by where localsite.js if fetched from.

var theroot = get_localsite_root(); // Try using let instead of var to find other declarations.

// TO DO - eliminate theroot and use local_app.localsite_root instead.
// TO DO - Then eliminate the following get_localsite_root

// The folder holding localsite.js, taken from the script's own URL so supporting files load relative to it.
// Keeps any path prepended to localsite, e.g. https://example.com/commons/localsite/js/localsite.js → https://example.com/commons/localsite/
// Returns null when localsite.js is not found in a js/ folder.
function localsite_folder_from_script() {
  let scripts = document.getElementsByTagName('script');
  for (let i = scripts.length - 1; i >= 0; --i) { // Last match, as before
    let match = scripts[i].src && scripts[i].src.match(/^(.*\/)js\/localsite\.js([?#]|$)/); // .src is always an absolute URL
    if (match) {
      return match[1];
    }
  }
  return null;
}

function get_localsite_root() { // Also in two other places
  if (localsite_repo3) { // Intensive, so limit to running once.
    //alert(localsite_repo);
    return(localsite_repo3);
  }
  // The folder localsite.js came from: at the root, within folders, or on a CDN such as jsDelivr,
  // whose path (/gh/ModelEarth/localsite@main/) the host-based fallback below would drop.
  const scriptBase = localsiteScriptBase();
  if (scriptBase) {
    localsite_repo3 = scriptBase;
    return scriptBase;
  }

  let scriptFolder = localsite_folder_from_script();
  if (scriptFolder) {
    localsite_repo3 = scriptFolder;
    return (scriptFolder);
  }

  let scripts = document.getElementsByTagName('script'); 

  // let myScript = scripts[ scripts.length - 1 ]; // Last script on page, typically the current script localsite.js - Doesn't work for embedded widgets - returns cloudflare

  let hostnameAndPort = window.location.protocol + '//' + window.location.host; // The base, which includes the port.
  let myScript;
  for (var i = 0; i < scripts.length; ++i) { // Using current script
      if(scripts[i].src && scripts[i].src.indexOf('localsite.js') !== -1){
        myScript = scripts[i];
      }
  }
  if (myScript) {
      hostnameAndPort = extractHostnameAndPort(myScript.src);
      consoleLog("hostnameAndPort from " + myScript.src + " is " + hostnameAndPort);
  }
  let theroot = location.protocol + '//' + location.host + '/localsite/';

  if (location.host.indexOf("georgia") >= 0) { // For feedback link within embedded map
    theroot = hostnameAndPort + "/localsite/";
  }
  if (hostnameAndPort != window.location.hostname + ((window.location.port) ? ':'+window.location.port :'')) {
    theroot = hostnameAndPort + "/localsite/";
    console.log("theroot from remotely called localsite: " + theroot);
    //consoleLog("window.location hostname and port: " + window.location.hostname + ((window.location.port) ? ':'+window.location.port :''));
  }
  if (location.host.indexOf('localhost') >= 0) {
    // Enable to test embedding without locathost repo in site theroot. Rename your localsite folder.
    //theroot = "https://model.earth/localsite/";
  }
  localsite_repo3 = theroot; // Save to reduce DOM hits
  return (theroot);
}

function clearHash(toClear) {
  let hash = getHashOnly(); // Include all existing
  let clearArray = toClear.split(/\s*,\s*/);
  if (!clearArray.some(key => key in hash)) {
    return; // Nothing to clear, so no history entry (else Back steps through a duplicate)
  }
  for(var i = 0; i < clearArray.length; i++) {
    delete hash[clearArray[i]];
  }
  var hashString = decodeURIComponent($.param(hash)); // decode to display commas in URL
  var pathname = window.location.pathname;
  var queryString = "";
  if (window.location.search) { // Existing, for parameters that are retained as hash changes.
    queryString += window.location.search; // Contains question mark (?)
  }
  let searchTitle = 'Page';
  if (hashString) { // Remove the hash here if adding to other 
    queryString += "#" + hashString;
    searchTitle = 'Page ' + hashString;
  }
  window.history.pushState("", searchTitle, pathname + queryString);
}

var consoleLogHolder = ""; // Hold until div available in DOM
function consoleLog(text,value) {
  let thetime = (Date.now() - localStart)/1000;
  if (value) {
    console.log((Date.now() - localStart)/1000 + ": " + text, value);
  } else {
    console.log((Date.now() - localStart)/1000 + ": " + text);
  }
  
  // Avoiding waitForElm("#logText") here because it would get called numerous times.
  // Instead, hold in consoleLogHolder until #logText is available.

  let dsconsole = document.getElementById("logText");
  if (1==2 && dsconsole) { // Once in DOM
    //dsconsole.style.display = 'none'; // hidden
    if (consoleLogHolder.length > 0) { // Called only once to display pre-DOM values
      //dsconsole.innerHTML = consoleLogHolder;

      // New alternative to above line, haven't fully tested
      let contentPreDom = document.createTextNode(consoleLogHolder + "DOM NOW AVAILABLE\n");
      dsconsole.appendChild(contentPreDom);

      consoleLogHolder = "";
    }
    dsconsole.style.display = 'block';
    if (value) {
      //dsconsole.innerHTML += (text + " " + value + "\n");
      let content = document.createTextNode(text + " " + value + "\n");
      dsconsole.appendChild(content);

    } else {
      //dsconsole.innerHTML += (text + "\n");
      let content = document.createTextNode(thetime + ": " + text + "\n");
      dsconsole.appendChild(content);
    }

    // Avoid since this would run many times
    //dsconsole.scrollTo({ top: dsconsole.scrollHeight, behavior: 'smooth'});

  } else {

    if (value) {
      consoleLogHolder += (text + " " + value + "\n");
    } else {
      consoleLogHolder += (text + "\n");
    }
  }
  
}

function loadLocalTemplate() {
  consoleLog("loadLocalTemplate()");
  let datascapeFile = theroot + "info/template-main.html";
  // Use body if #datascape doesn't exist
  let datascapeFileDiv = $("#datascape").length ? "#datascape" : "body";

  waitForElm(datascapeFileDiv).then((elm) => {

    $.get(datascapeFile, function(theTemplate) { // Get and append template-main.html to #datascape
      if (document.getElementById("templateLoaded")) { // Already appended by an earlier call. A second copy duplicates ids like #mainframe.
        consoleLog("loadLocalTemplate skipped, template-main.html is already on the page");
        return;
      }
      $(theTemplate).appendTo(datascapeFileDiv);

      // Console Log (#log_display, shown when Online is false in Settings): the page's load date and time after "LogText".
      // Set as textContent rather than value, so lines appended later as text nodes still show.
      const logText = document.getElementById("logText");
      if (logText) {
        const loadTime = new Date().toLocaleString(undefined, {year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit'});
        logText.textContent = "LogText " + loadTime + "\n";
      }

      // On pages with a hero (localsite/info), #hero_holder moves into #heroHolderPlaceholder (template-main.html),
      // after the header and filters and before the map display (#map1) and listings (#list_main), which stay in place
      const heroHolder = document.getElementById("hero_holder");
      const heroPlaceholder = document.getElementById("heroHolderPlaceholder");
      if (heroHolder && heroPlaceholder) {
        heroPlaceholder.appendChild(heroHolder);
      }

      // The account panel (#accountPanelInserts) now exists — load the auth
      // repo's in-page sign-in UI into it (config-driven via support/site/config.yaml).
      initAuthPlugin();
      initAccountButton();

      //$("#insertedTextSource").remove(); // For map/index.html. Avoids dup header.

      //$('img').each(function() {
      //  $(this).attr('src', 'https://model.earth' + $(this).attr('src'));
      //});

      let elemDiv = document.createElement('div');
      elemDiv.id = "localsiteDetails";
      elemDiv.style.cssText = "display:none";
      elemDiv.innerHTML = "testing";
      document.body.appendChild(elemDiv);

      consoleLog("Template Loaded: " + datascapeFile);
      initSitelook();
      if (typeof relocatedStateMenu != "undefined") {
        // DEACTIVATED, OCCURRED ON LOAD OF /localsite/info/
        // Move elsewhere if still needed.
        //relocatedStateMenu.appendChild(state_select); // For apps hero
        $(".stateFilters").hide();
      }
      if (typeof relocatedScopeMenu != "undefined") {
        // DROPDOWN #selectScope was REMOVED  relocatedScopeMenu.appendChild(selectScope); // For apps hero
      }
      onElmReady('#filterClickLocation', function() {
        if (param.showstates != "false") {
            $("#geoviewSelectHolder").show();
        }
        // A page's own place for the map filters (#datascape.pageDatascape), such as under its own header, keeps them
        $("#mapFilters").prependTo(document.querySelector("#datascape.pageDatascape") || "#main-content");
        // Move back up to top. Used when header.html loads search-filters later (when clicking search icon)
        $("#main-header").insertBefore("#main-container");
        //$("#headerbaroffset").prependTo("#main-container");
        //$("#headerbar").prependTo("#main-container");
      });
      
      onElmReady('#main-container', function() {
        $("#main-header").insertBefore("#main-container");

        //$("#headerbaroffset").prependTo("#main-container");
        //$("#headerbar").prependTo("#main-container"); // Move back up to top.


        //$("#bodyMainHolder").prependTo("#main-container"); // Move back up to top.
        $("#rightSideTabs").prependTo("#main-container"); // Move back up to top.

        // Replace paths in div

        if(location.host.indexOf("dreamstudio") >= 0 || location.host.indexOf("planet.live") >= 0 || location.host.indexOf("8888") >= 0) {
          $("#dreamstudio-nav a").each(function() {
            $(this).attr('href', $(this).attr('href').replace(/\/dreamstudio\//g,"\/"));
          });
        }
        if (param.shortheader != "true") {
          //showHeaderBar();
        }
      });

      if (location.host.indexOf('model') >= 0) {
        $(".showSearch").show();
        $(".showSearch").removeClass("local");
      }
      if (param.showyear == "true") {
        $("#selectYear").show();
      }
    });
  });
}
function hideHeaderBar() {
  // what$('#headerbar').addClass("headerbarhide");
  $('#local-header').hide();
  $('#headerbar').hide();
  $('.bothSideIcons').removeClass('sideIconsLower');
}
function showHeaderBar() {
  onElmReady('#headerbar', function() {
    console.log("showHeaderBar")
    //$('.headerOffset').show();
    $('#headerbar').show();
    $('#headerbar').removeClass("headerbarhide");
    $('.bothSideIcons').addClass('sideIconsLower');
    $(".pagecolumn").addClass("pagecolumnLower"); // Didn't seem to be working
    onElmReady('#main-nav', function() {
      $("#main-nav").addClass("pagecolumnLower");
    });
    if (param.shortheader != "true") {
      $('#local-header').show();
    }
  });
}

// Header Layout in Settings (#headerlayout), kept in the headerlayout cookie. "full" shows the header and the search
// filters (#mapFilters) below it. "bar" shows only the search filters, fixed at the top of the window as when scrolled
// down the page (.filterFieldsHolderFixed). "none" hides both, leaving a 9-dot button (#headerLayoutDots) that opens
// Settings to bring them back. Except with "full", the scroll handler in navigation.js leaves the header as it is.
function getHeaderLayout() {
  const layout = typeof Cookies != 'undefined' ? Cookies.get('headerlayout') : null;
  return layout === 'bar' || layout === 'none' ? layout : 'full';
}
function setHeaderLayout(layout) {
  if (layout !== 'bar' && layout !== 'none') layout = 'full';
  const root = document.documentElement;
  root.classList.toggle('headerlayout-bar', layout === 'bar');
  root.classList.toggle('headerlayout-none', layout === 'none');
  waitForElm('#headerlayout').then((elm) => { elm.value = layout; });
  if (layout !== 'full' && !document.getElementById('headerLayoutDots')) {
    const dots = document.createElement('button');
    dots.id = 'headerLayoutDots';
    dots.type = 'button';
    dots.title = 'Settings';
    dots.setAttribute('aria-label', 'Settings');
    dots.innerHTML = '<i class="material-icons" aria-hidden="true">&#xE5C3;</i>';
    dots.addEventListener('click', function(event) {
      event.stopPropagation();
      const open = typeof getHash === 'function' && getHash().sidetab;
      (typeof goHashNoHistory === 'function' ? goHashNoHistory : goHash)({'sidetab': open ? '' : 'settings'});
      if (open && typeof closeSideTabs === 'function') closeSideTabs();
    });
    document.body.appendChild(dots);
  }
  if (layout === 'full') {
    showHeaderBar();
    if (window.scrollY === 0) {
      $("#filterFieldsHolder").removeClass("filterFieldsHolderFixed filterFieldsUnderHeader").css("top", "");
      $("body").removeClass("filterFieldsBodyTop");
      $('#logoholderbar').hide();
    }
    return;
  }
  hideHeaderBar();
  waitForElm('#filterFieldsHolder').then((holder) => {
    const bar = getHeaderLayout() === 'bar';
    $(holder).toggleClass("filterFieldsHolderFixed", bar).removeClass("filterFieldsUnderHeader").css("top", "");
    $("body").toggleClass("filterFieldsBodyTop", bar);
  });
  waitForElm('#logoholderbar').then((elm) => { $(elm).toggle(getHeaderLayout() === 'bar'); }); // In map/filter.html, loaded later
  if (layout === 'bar') {
    waitForElm('#filterFieldContent').then(() => {
      if (getHeaderLayout() === 'bar') $("#filterFieldsHolder").show().removeClass("filterFieldsHidden");
    });
  }
}

function loadSearchFilterCss() {
  includeCSS3(theroot + 'css/base.css',theroot);
  includeCSS3(theroot + 'css/menu.css',theroot);
  includeCSS3(theroot + 'css/search-filters.css',theroot);
  if (param.preloadmap != "false") {
    includeCSS3(theroot + 'css/map-display.css',theroot);
  }
}
// || param.display == "d3"
function loadLeafletAndMapFilters() {
  console.log("loadLeafletAndMapFilters() param.showheader " + param.showheader)
  //if (param.shownav) {

  // URL ? value does not currently override include.
  //alert("param.showheader " + param.showheader);

  if (param.showheader != "false" || param.showsearch == "true") {
    loadScript(theroot + 'js/impact-sets.js'); // Impact sets shared by the header icons (iNav), naics.js and dropdowns
    loadScript(theroot + 'js/navigation.js', function(results) {
      //$(document).ready(function () {
      // Apparently this is NOT triggered when backing up and reloading. Reload must be hit a second time.
      // But navigation.js won't be in the DOM if we don't waitForElm('#bodyloaded'). Used $(document).ready above instead.
      waitForElm('#bodyloaded').then((elm) => {
        console.log("body is now available"); // If missing header persists, remove waitForElm('#bodyloaded') here (line above annd closure)
        // Puts space above flexmain for main-nav to be visible after header
        $("body").prepend("<div id='local-header' class='flexheader noprint' style='display:none'></div>\r");
        waitForElm('#local-header').then((elm) => {
          $("#local-header").prependTo("#main-container"); // Move back up to top. Used when header.html loads search-filters later (when clicking search icon)
          if (param.shortheader != "true") {
            // Inital page load
            $('#local-header').show();
          }
        });

      });
    });
  }
  if ((param.display == "map" || param.display == "everything") && param.show) {
    // Later we could omit map.js from info page unless dp.dataset or googleDocID.
    loadScript(theroot + 'js/d3.v5.min.js', function(results) { // For getScale
      // Had to add these two here since calling within map.js did not value from leaflet.icon-material.js
      // Leaflet L.IconMaterial undefined = leaflet.icon-material.js not loaded
      loadScript(theroot + 'js/leaflet.js', function(results) {
        loadScript(theroot + 'js/leaflet.icon-material.js', function(results) { // Could skip when map does not use material icon colors
          loadScript(theroot + 'js/map.js', function(results) {
          });
        });
      });
    });
  }
}
if (typeof Cookies != 'undefined') {
  //alert('sitelook' + Cookies.get('sitelook'));
};
// WAIT FOR JQuery
loadScript(theroot + 'js/jquery.min.js', function(results) {
  var waitForJQuery = setInterval(function () { // Waits for $ within jquery.min.js file to become available.

    if (typeof $ != 'undefined') {

      //Doc ready was here, now further down

      consoleLog("Ready DOM Loaded (But not template yet). Using theroot: " + theroot)
      // Add id to body tag
      //document.body.id = "bodyloaded"; //Works, but avoid incase body already has an id.

      //var divForBodyLoaded = '<div id="bodyloaded"></div>'; // Tells us the body is loaded, since body is not detected.
      var divForBodyLoaded = document.createElement('div');
      divForBodyLoaded.id = "bodyloaded";
      divForBodyLoaded.innerHTML = '<span style="display:none">&nbsp;</span>'; // Tells us the body is loaded, since body is not detected.
      
      $(document).ready(function () {
        useSet(); // Below

        // This approach brakes events. Do not "add" to innerHTML. Use DOM API e.g. appendChild
        //document.getElementsByTagName('body')[0].innerHTML += divForBodyLoaded;
        
        document.body.appendChild(divForBodyLoaded);

        // Reveal .local elements on localhost (or ?view=local); hide them everywhere else.
        // Moved here from navigation.js so it also applies to pages that don't load navigation.js.
        if (location.host.indexOf('localhost') >= 0 || param["view"] == "local") {
          $("<div />", {
              html: '<style>.local{display:inline-block !important}.local-block{display:block !important}.localonly{display:block !important}.hidelocal{display:none}</style>'
            }).appendTo("body");
        } else {
          $("<div />", {
              html: '<style>.local{display:none}.localonly{display:none}</style>'
            }).appendTo("body");
        }

        let sitelook;
        if (typeof Cookies != 'undefined' && Cookies.get('sitelook')) {
          sitelook = Cookies.get('sitelook');
        }
        if (param.sitelook) {
          sitelook = param.sitelook;
        }
        if (sitelook == "light") {
          ////removeElement(theroot + 'css/bootstrap.darkly.min.css');
          removeElement(theroot + '../explore/css/site-dark.css');
          //includeCSS3(theroot + 'css/light.css',theroot);
          if (typeof Cookies != 'undefined') {
              waitForElm('#sitelook').then((elm) => {
                $("#sitelook").val(sitelook);
              });
              Cookies.set('sitelook', sitelook);
              console.log("Bring on the sitelook: " + Cookies.get('sitelook'));
          }
        }
      });

      $(document).on('click', function(event) { // Hide open menus in core
        $('.hideOnDocClick').hide();
      });

      $(document).on("click", ".uOut", function(event) {
        console.log(".uOut clicked");
        Cookies.remove('at_a');
        localStorage.removeItem('email');
        window.location = "/"
        return;

        //event.stopPropagation();
      });


      function isValidEmail(email) {
          var emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          return emailRegex.test(email);
      }
      function isValid(email) { // loc a
          var vDom=['Z2VvcmdpYS5vcmc=', 'Z2FhcnRzLm9yZw==']; var eDom=email.split('@')[1]; for (var i = 0; i < vDom.length; i++) {if (eDom === atob(vDom[i])) {return true;}} return false;
      }

      // The handleEvent(e) function is wrapped inside an Immediately Invoked Function Expression (IIFE), 
      // so it becomes scoped and cannot be accessed from elsewhere in the code.
      (function() {

          $(document).on("click", ".uIn", function(event) {
            handleEmail(event);
          });

          $(document).on('keypress', function(e) {
            if (e.which === 13 && $('#input123').is(':focus')) { // Return is key code 13.
                const email = $('#input123').val().trim();
                if (email.length == 0) {
                  // TODO Clear email here
                  delete localStorage.email;
                  $(".uOut").hide();
                } else { 
                  handleEmail(e);
                }
                //console.log("Return key pressed in #input123");
            }
          });

          // Handle gravatar checkbox and email field changes
          $(document).on('change', '#getGravatar', function() {
            updateGravatarDisplay();
          });

          $(document).on('input', '#input123', function() {
            updateGravatarDisplay();
          });

          function updateGravatarDisplay() {
            const email = $('#input123').val().trim();
            const gravatarChecked = $("#getGravatar").is(":checked");
            const gravatarLine = $("#getGravatar").parent();
            $("#gravatarLine").show();
            // Hide gravatar line when email is blank
            if (!email) {
              gravatarLine.hide();
              $("#gravatarImg").empty();
              delete localStorage.email;
              $(".uOut").hide();
              return;
            } else {
              gravatarLine.show();
            }
            
            // Show/hide gravatar image based on checkbox and valid email
            if (gravatarChecked && isValidEmail(email)) {
                // https://pajhome.org.uk/crypt/md5/md5.js
              loadScript(localsitePath('js/md5.js'), function(results) { // For gravatar image display
                let userImg = $.gravatar(email);
                if (userImg) {
                  localStorage.userImg = userImg;
                  $("#gravatarImg").html("<img src='" + localStorage.userImg + "' style='width:100%;max-width:100px;border-radius:50px;'><br><br>");
                }
              });
            } else {
              $("#gravatarImg").empty();
            }
          }

          // Save clicked
          function handleEmail(e) {
              // For both keypress and click events
              let email = $('#input123').val();
              if (isValidEmail(email)) {
                localStorage.email = email;
                $(".uIn").hide();
                if (isValid(email)) {
                  Cookies.set('golog', window.location.href);
                  if (location.host.indexOf('localhost') >= 0) {
                    alert("Redirect to explore - invalid email")
                  }
                  window.location = "/explore";
                  return;
                }

                if ($("#getGravatar").is(":checked")) {
                  // BUGBUG - Redirect above will bypass.
                  loadScript(localsitePath('js/md5.js'), function(results) {
                    let userImg = $.gravatar(email);
                    if (userImg) {
                      localStorage.userImg = userImg;
                      //alert("userImg: " + localStorage.userImg)
                      $("#gravatarImg").html("<img src='" + localStorage.userImg + "' style='width:100%;max-width:200px;border-radius:30px;'><br><br>")
                    }
                  });
                }
              } else {
                //alert("email required"); // TO DO: Display in browser
                $("#input123").focus();
              }
          }

          // Initialize gravatar display when DOM is ready
          $(document).ready(function() {
            if (typeof waitForElm === 'function') {
              waitForElm('#input123').then(() => {
                updateGravatarDisplay();
              });
            } else {
              // Fallback if waitForElm is not available
              setTimeout(() => {
                if ($("#input123").length) {
                  updateGravatarDisplay();
                }
              }, 100);
            }
          });
      })();

      $.gravatar = function(emailAddress, overrides)
      { // Requires http://pajhome.org.uk/crypt/md5/md5.js
          //alert("what up2 " + emailAddress);
            let options = $.extend({
                // Defaults are not hardcoded here in case gravatar changes them on their end.
                // integer size: between 1 and 512, default 80 (in pixels)
                size: '300',
                // rating: g (default), pg, r, x
                rating: '',
                // url to define a default image (can also be one of: identicon, monsterid, wavatar)
                image: '',
                // secure
                secure: true,
                // support css on img element
                classes: ''
            }, overrides);

            let baseUrl = options.secure ? 'https://secure.gravatar.com/avatar/' : 'http://www.gravatar.com/avatar/';

            return baseUrl +
                hex_md5(emailAddress) +
                '.jpg?' +
                (options.size ? 's=' + options.size + '&' : '') +
                (options.rating ? 'r=' + options.rating + '&' : '') +
                (options.image ? 'd=' + encodeURIComponent(options.image) : '');

            return $('<img src="' + baseUrl +
                hex_md5(emailAddress) +
                '.jpg?' +
                (options.size ? 's=' + options.size + '&' : '') +
                (options.rating ? 'r=' + options.rating + '&' : '') +
                (options.image ? 'd=' + encodeURIComponent(options.image) : '') +
                '"' +
                (options.classes ? ' class="' + options.classes + '"' : '') +
                ' />').bind('error', function()
                {
                    $(this).remove();
                });
        
      };

      (function() {
    function handleEvent(e) {
        // Your shared logic for both keypress and click events
    }
})();


      $(document).ready(function () {
        /*! jQuery & Zepto Lazy v1.7.10 - http://jquery.eisbehr.de/lazy - MIT&GPL-2.0 license - Copyright 2012-2018 Daniel 'Eisbehr' Kern */
        // Used by data-src attr. DS earth.
        
        !function(t,e){"use strict";function r(r,a,i,u,l){function f(){L=t.devicePixelRatio>1,i=c(i),a.delay>=0&&setTimeout(function(){s(!0)},a.delay),(a.delay<0||a.combined)&&(u.e=v(a.throttle,function(t){"resize"===t.type&&(w=B=-1),s(t.all)}),u.a=function(t){t=c(t),i.push.apply(i,t)},u.g=function(){return i=n(i).filter(function(){return!n(this).data(a.loadedName)})},u.f=function(t){for(var e=0;e<t.length;e++){var r=i.filter(function(){return this===t[e]});r.length&&s(!1,r)}},s(),n(a.appendScroll).on("scroll."+l+" resize."+l,u.e))}function c(t){var i=a.defaultImage,o=a.placeholder,u=a.imageBase,l=a.srcsetAttribute,f=a.loaderAttribute,c=a._f||{};t=n(t).filter(function(){var t=n(this),r=m(this);return!t.data(a.handledName)&&(t.attr(a.attribute)||t.attr(l)||t.attr(f)||c[r]!==e)}).data("plugin_"+a.name,r);for(var s=0,d=t.length;s<d;s++){var A=n(t[s]),g=m(t[s]),h=A.attr(a.imageBaseAttribute)||u;g===N&&h&&A.attr(l)&&A.attr(l,b(A.attr(l),h)),c[g]===e||A.attr(f)||A.attr(f,c[g]),g===N&&i&&!A.attr(E)?A.attr(E,i):g===N||!o||A.css(O)&&"none"!==A.css(O)||A.css(O,"url('"+o+"')")}return t}function s(t,e){if(!i.length)return void(a.autoDestroy&&r.destroy());for(var o=e||i,u=!1,l=a.imageBase||"",f=a.srcsetAttribute,c=a.handledName,s=0;s<o.length;s++)if(t||e||A(o[s])){var g=n(o[s]),h=m(o[s]),b=g.attr(a.attribute),v=g.attr(a.imageBaseAttribute)||l,p=g.attr(a.loaderAttribute);g.data(c)||a.visibleOnly&&!g.is(":visible")||!((b||g.attr(f))&&(h===N&&(v+b!==g.attr(E)||g.attr(f)!==g.attr(F))||h!==N&&v+b!==g.css(O))||p)||(u=!0,g.data(c,!0),d(g,h,v,p))}u&&(i=n(i).filter(function(){return!n(this).data(c)}))}function d(t,e,r,i){++z;var o=function(){y("onError",t),p(),o=n.noop};y("beforeLoad",t);var u=a.attribute,l=a.srcsetAttribute,f=a.sizesAttribute,c=a.retinaAttribute,s=a.removeAttribute,d=a.loadedName,A=t.attr(c);if(i){var g=function(){s&&t.removeAttr(a.loaderAttribute),t.data(d,!0),y(T,t),setTimeout(p,1),g=n.noop};t.off(I).one(I,o).one(D,g),y(i,t,function(e){e?(t.off(D),g()):(t.off(I),o())})||t.trigger(I)}else{var h=n(new Image);h.one(I,o).one(D,function(){t.hide(),e===N?t.attr(C,h.attr(C)).attr(F,h.attr(F)).attr(E,h.attr(E)):t.css(O,"url('"+h.attr(E)+"')"),t[a.effect](a.effectTime),s&&(t.removeAttr(u+" "+l+" "+c+" "+a.imageBaseAttribute),f!==C&&t.removeAttr(f)),t.data(d,!0),y(T,t),h.remove(),p()});var m=(L&&A?A:t.attr(u))||"";h.attr(C,t.attr(f)).attr(F,t.attr(l)).attr(E,m?r+m:null),h.complete&&h.trigger(D)}}function A(t){var e=t.getBoundingClientRect(),r=a.scrollDirection,n=a.threshold,i=h()+n>e.top&&-n<e.bottom,o=g()+n>e.left&&-n<e.right;return"vertical"===r?i:"horizontal"===r?o:i&&o}function g(){return w>=0?w:w=n(t).width()}function h(){return B>=0?B:B=n(t).height()}function m(t){return t.tagName.toLowerCase()}function b(t,e){if(e){var r=t.split(",");t="";for(var a=0,n=r.length;a<n;a++)t+=e+r[a].trim()+(a!==n-1?",":"")}return t}function v(t,e){var n,i=0;return function(o,u){function l(){i=+new Date,e.call(r,o)}var f=+new Date-i;n&&clearTimeout(n),f>t||!a.enableThrottle||u?l():n=setTimeout(l,t-f)}}function p(){--z,i.length||z||y("onFinishedAll")}function y(t,e,n){return!!(t=a[t])&&(t.apply(r,[].slice.call(arguments,1)),!0)}var z=0,w=-1,B=-1,L=!1,T="afterLoad",D="load",I="error",N="img",E="src",F="srcset",C="sizes",O="background-image";"event"===a.bind||o?f():n(t).on(D+"."+l,f)}function a(a,o){var u=this,l=n.extend({},u.config,o),f={},c=l.name+"-"+ ++i;return u.config=function(t,r){return r===e?l[t]:(l[t]=r,u)},u.addItems=function(t){return f.a&&f.a("string"===n.type(t)?n(t):t),u},u.getItems=function(){return f.g?f.g():{}},u.update=function(t){return f.e&&f.e({},!t),u},u.force=function(t){return f.f&&f.f("string"===n.type(t)?n(t):t),u},u.loadAll=function(){return f.e&&f.e({all:!0},!0),u},u.destroy=function(){return n(l.appendScroll).off("."+c,f.e),n(t).off("."+c),f={},e},r(u,l,a,f,c),l.chainable?a:u}var n=t.jQuery||t.Zepto,i=0,o=!1;n.fn.Lazy=n.fn.lazy=function(t){return new a(this,t)},n.Lazy=n.lazy=function(t,r,i){if(typeof (r) ==='function' &&(i=r,r=[]),typeof (i) === 'function'){t=n.isArray(t)?t:[t],r=n.isArray(r)?r:[r];for(var o=a.prototype.config,u=o._f||(o._f={}),l=0,f=t.length;l<f;l++)(o[t[l]]===e||typeof (o[t[l]]) === 'function')&&(o[t[l]]=i);for(var c=0,s=r.length;c<s;c++)u[r[c]]=t[0]}},a.prototype.config={name:"lazy",chainable:!0,autoDestroy:!0,bind:"load",threshold:500,visibleOnly:!1,appendScroll:t,scrollDirection:"both",imageBase:null,defaultImage:"data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==",placeholder:null,delay:-1,combined:!1,attribute:"data-src",srcsetAttribute:"data-srcset",sizesAttribute:"data-sizes",retinaAttribute:"data-retina",loaderAttribute:"data-loader",imageBaseAttribute:"data-imagebase",removeAttribute:!0,handledName:"handled",loadedName:"loaded",effect:"show",effectTime:0,enableThrottle:!0,throttle:250,beforeLoad:e,afterLoad:e,onError:e,onFinishedAll:e},n(t).on("load",function(){o=!0})}(window);
        $(function() {
              $('.lazy').Lazy(); // Lazy load all divs with class .lazy
        });
        
      });

      $(window).on('hashchange', function() { // Avoid window.onhashchange since overridden by map and widget embeds
        //alert("HASHCHANGE event fired!\nNew URL: " + window.location.href);
        if (isCmsRouteHash()) return;
        consoleLog("window hashchange");
        consoleLog("delete hiddenhash.name");
        delete hiddenhash.name; // Not sure where this is set.
        delete hiddenhash.cat; // Not sure where this is set.
        //delete hiddenhash.geo; // Not sure where this is set.

        triggerHashChangeEvent();
      });

      // Handle browser back/forward button navigation
      window.addEventListener('popstate', function(event) {
        console.log("popstate event, back/forward button navigation - URL:", window.location.href);
        if (isCmsRouteHash()) return;
        isPopstateNavigation = true;
        // The hashchange event should handle the actual hash change,
        // but we trigger it explicitly to ensure it fires
        triggerHashChangeEvent();

        // Reset flag after a short delay to allow hash change handlers to complete
        setTimeout(function() {
          isPopstateNavigation = false;
        }, 100);

      });
      //MutationObserver.observe(hiddenhash, triggerHashChangeEvent);


      var strVarCss = "<style>";
      if (param["show"] == "suppliers" || param["show"] == "smart") {
        console.log("Custom for suppliers and smart");
        if (location.host == 'georgia.org' || location.host == 'georgia.org') {
          // display:block !important // Caused space above fixed header in Drupal. Prevented movement to top during scrolling.
          strVarCss += ".headerOffsetOne {height:75px;}.headerOffset {height:75px !important;}"; 
        }
        strVarCss += "h1 {font-size:38px;margin-top:20px}"; // Larger header for Drupal
        //strVarCss += ".headerOffsetOne{display:none !important}";
        strVarCss += ".component--main_content{margin-top:70px}";

        // Limit where this occurs
        strVarCss += "p {margin: 0 0 2.2rem;}"; // Overrides Drupal 3.4rem bottom
      }
      strVarCss += "<\/style>";
      //document.write(strVarCss);
      document.head.insertAdjacentHTML("beforeend", strVarCss);

      $(document).on("click", ".expandSlider, .reduceSlider", function(event) {
        toggleFullScreen(true);
      });
      $(document).on("click", ".expandToFullscreen, .reduceFromFullscreen", function(event) {
        toggleFullScreen(false);
      });
      // Match the icon to the actual full screen state, since Esc leaves full screen without a click and a request can be refused.
      // toggleFullScreen uses webkitRequestFullScreen, for which Chrome sends the webkit events.
      $(document).on("fullscreenchange webkitfullscreenchange fullscreenerror webkitfullscreenerror", function() {
        const isFullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement);
        $('.expandToFullscreen').toggle(!isFullscreen);
        $('.reduceFromFullscreen').toggle(isFullscreen);
      });
      $(document).on("click", ".showSearch", function(event) {
        showSearchFilter();
        if (typeof goHashNoHistory === 'function') {
            goHashNoHistory({'sidetab':''}); // sidetab changes don't add browser history entries
        } else if (typeof goHash === 'function') {
            goHash({'sidetab':''});
        } else {
            updateHash({"sidetab":""});
        }
      });
      
      clearInterval(waitForJQuery); // Escape the loop

      if (param.showsearch == "true") {
        waitForElm('#mapFilters').then((elm) => {
          showSearchFilter();
        });
      }

  /**
  *  RECOMMENDED CONFIGURATION VARIABLES: EDIT AND UNCOMMENT THE SECTION BELOW TO INSERT DYNAMIC VALUES FROM YOUR PLATFORM OR CMS.
  *  LEARN WHY DEFINING THESE VARIABLES IS IMPORTANT: https://disqus.com/admin/universalcode/#configuration-variables*/
  /*
  var disqus_config = function () {
  this.page.url = PAGE_URL;  // Replace PAGE_URL with your page's canonical URL variable
  this.page.identifier = PAGE_IDENTIFIER; // Replace PAGE_IDENTIFIER with your page's unique identifier variable
  };
  */

  /* Avoiding because disqus places doubleclick cookie */
  /* Uncomment to reactivate
  (function() { // DON'T EDIT BELOW THIS LINE
  var d = document, s = d.createElement('script');
  s.src = 'https://locally.disqus.com/embed.js';
  s.setAttribute('data-timestamp', +new Date());
  (d.head || d.body).appendChild(s);
  })();
  */


  /*
  <link rel="stylesheet" href="css/reveal.css">
  <link rel="stylesheet" href="css/theme/night.css">

  */



  /*  placed before loadMarkdown 

  Configuration
  https://github.com/hakimel/reveal.js#markdown
  */
  /*
  <script src="js/reveal.js"></script>
  <script>
    Reveal.initialize();

    // For long slides
    function resetSlideScrolling(slide) {
        slide.classList.remove('scrollable-slide');
    }

    function handleSlideScrolling(slide) {
        if (slide.scrollHeight >= 800) {
            slide.classList.add('scrollable-slide');
        }
    }
    Reveal.addEventListener('ready', function (event) {
        handleSlideScrolling(event.currentSlide);
    });

    Reveal.addEventListener('slidechanged', function (event) {
        if (event.previousSlide) {
            resetSlideScrolling(event.previousSlide);
        }
        handleSlideScrolling(event.currentSlide);
    });

  </script>
  */


  let fullsite = false;
  // FULL SITE - everything or map
  if (param.showheader == "true" || param.showsearch == "true" || param.display == "everything" || param.display == "locfilters" || param.display == "navigation" || param.display == "map") {
    //alert("added param.show above as test " + param.show)
    if (param.showheader != "false" || param.showsearch == "true" || param.display == "map") {

      fullsite = true;
      includeCSS3(theroot + 'css/map.css',theroot); // Before naics.js so #industries can be overwritten.
      //includeCSS3(theroot + '../team/projects/map/location.css',theroot);

      // TODO - Try limiting to param.display == "everything"
      //includeCSS3(theroot + 'css/naics.css',theroot);
      
      // customD3loaded
      if (param.preloadmap != "false" && (param.showheader == "true" || param.shownav == "true" || param.display == "map" || param.display == "everything")) {
        loadScript(theroot + 'js/navigation.js', function(results) {
          //if (param.shownav == "true" || param.display == "map" || param.display == "everything") {
            loadLeafletAndMapFilters();
          //}
        });
      }
      if (param.display == "everything") {
        loadTabulator();
        includeCSS3(theroot + 'css/naics.css',theroot);
        loadScript(theroot + '../io/build/lib/useeio_widgets.js', function(results) {
          loadScript(theroot + 'js/d3.v5.min.js', function(results) {
            waitForVariable('customD3loaded', function() {
              loadScript(theroot + 'js/impact-sets.js', function() { // Impact set titles and indicators for naics.js
                loadScript(theroot + 'js/naics.js', function(results) {
                  console.log("everything");
                  loadScript(theroot + '../profile/js/state-energy.js'); // eGRID energy view for set=energy
                });
              });
            });
          });
        });
        includeCSS3(theroot + '../io/build/widgets.css',theroot);
        includeCSS3(theroot + '../io/build/iochart.css',theroot);
      }
      loadSearchFilterCss();
      includeCSS3(theroot + 'css/leaflet.icon-material.css',theroot);
    }
    if (param.geoview || param.appview) {
      loadMapAndMapFilters();
    }

  } else if (param.showsearch == "true" || param.showmap || param.appview) { // Second two were hash, but not defined here
    loadLocalTemplate();
    loadMapAndMapFilters();
  } else {
    includeCSS3(theroot + 'css/base.css',theroot);
  }

  function loadMapAndMapFilters() {
    return; //TEMP
    console.log("loadScript called from localsite.js");
    loadSearchFilterCss(); 
    loadScript(theroot + 'js/navigation.js', function(results) {
    });
    //loadScript(theroot + 'js/map.js', function(results) { // Load list before map
    //});
  }

  if (param.material_icons != "false") {
    param.material_icons = "true"; // Could lazy load if showSideTabs changed to graphic.
  }
  if (fullsite || param.material_icons == "true") {
    // This was inside FULL SITE above, but it is needed for menus embedded in external sites.
    !function() {
      // Same process is also implemented in core/js/browserutil.js (used on core/net WebForms
      // pages) - this flag lets whichever of the two scripts runs first claim the job.
      if (window.materialIconsFontCheckStarted) {
        return;
      }
      window.materialIconsFontCheckStarted = true;

      // Setting up listener for font checking
      var font = "1rem 'Material Symbols Outlined'";
      var canTrackFontLoad = !!(document.fonts && document.fonts.load);
      function markMaterialIconsLoaded() {
        document.documentElement.classList.add('material-icons-loaded');
        if (typeof document.dispatchEvent === 'function') {
          document.dispatchEvent(new CustomEvent('materialIconsLoaded'));
        }
      }

      // Not sure why we had this. It renders on load, and then again each time browser is resized.
      //document.fonts.addEventListener('loadingdone', function(event) {
      //    console.log("Font loaded: ${font}: ${ document.fonts.check(font)}");
      //})

      // Loading font
      let link = document.createElement('link'),
          head = document.getElementsByTagName('head')[0];

      link.addEventListener('load', function() {
          if (!canTrackFontLoad) {
            markMaterialIconsLoaded();
          }
          //alert('Font loaded');
          $(document).ready(function () {
            //$(".show-on-load").show(); // This might only get applied to first instance of class.
            $(".show-on-load").removeClass("show-on-load");
          });
      })

      link.type = 'text/css';
      link.rel = 'stylesheet';
      link.href = theroot + 'css/fonts/materialicons/icon.css';
      // Haven't tested if this external URL works with multiple load prevention.
      //link.href = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200';
      link.id = getUrlID3(link.href,"");
      
      if (!document.getElementById(link.id)) { // Prevents multiple loads.
        head.appendChild(link);
        console.log("head.appendChild link for font");
        $(document).ready(function () {
          //body.appendChild(link); // Doesn't get appended. Error: body is not defined
        });
      } else {
        if (document.fonts && document.fonts.check && document.fonts.check(font)) {
          markMaterialIconsLoaded();
        }
        console.log("link.id " + link.id);
      }

      if (canTrackFontLoad) {
        document.fonts.load(font).then(function() {
          markMaterialIconsLoaded();
        }).catch(function() {
          markMaterialIconsLoaded(); // Shows the icon names rather than leaving the base.css rule hiding them
        });
      }
    }();
  } else {
    // localsite.js isn't loading the font, so stop hiding the icons
    document.documentElement.classList.add('material-icons-loaded');
  }



  } else { // jQuery not available yet!

    if(location.host.indexOf('localhost') >= 0) {
      alert("Localhost alert: JQUERY NOT YET AVAILABLE - JQuery probably needs to be added to calling page.");
    } else {
      console.log('%cALERT: JQUERY NOT YET AVAILABLE! JQuery probably needs to be added to calling page.', 'color: red; background: yellow; font-size: 14px');    
    }
  }

}, 10); // End block, could move to end of jQuery loadScript.

}); // End JQuery loadScript

// Might REPLACE WITH loadGeos(), not sure yet
// 
function getStateFips(hash) {

  // Called three times, once per map?
  //alert("getStateFips")

  if (hash.geo) {
      //if (hash.geo.includes(",")) {
          var geos=hash.geo.split(",");
          fips=[]
          for (var i = 0; i < geos.length; i++){
              let fip = geos[i].split("US")[1];
              if (fip) {
                  if (fip.startsWith("0")){
                      fips.push(parseInt(geos[i].split("US0")[1]))
                  } else {
                      fips.push(parseInt(geos[i].split("US")[1]))
                  }
              } else {
                  console.log("fip without US = " + geos[i]);
              }
          }
          st=(geos[0].split("US")[1]).slice(0,2)
          if (st.startsWith("0")){
              dataObject.stateshown=(geos[0].split("US0")[1]).slice(0,1)
          } else {
              if (geos[0].split("US")[1].length==4){
                  dataObject.stateshown=(geos[0].split("US")[1]).slice(0,1)
              } else {
                  dataObject.stateshown=(geos[0].split("US")[1]).slice(0,2)
              }
              
          }
          /* BUG - was loading Westion County from Wyoming when only one county selected.
          } else {
              //alert("split on US")
              fip=hash.geo.split("US")[1]
              
              if (fip.startsWith("0")){
                  fips=parseInt(hash.geo.split("US0")[1])
              } else {
                  fips=parseInt(hash.geo.split("US")[1])
              }
              st=(hash.geo.split("US")[1]).slice(0,2)
              if (st.startsWith("0")){
                      dataObject.stateshown=(hash.geo.split("US0")[1]).slice(0,1)
              } else {
                  if (hash.geo.split("US")[1].length==4){
                      dataObject.stateshown=(hash.geo.split("US")[1]).slice(0,1)
                  } else {
                      dataObject.stateshown=(hash.geo.split("US")[1]).slice(0,2)
                  }
              
              }
          }
          */
  } else if (hash.state) {
      //fips = $("#state_select").find(":selected").attr("stateid").trimLeft("0");
      fips = stateID[hash.state.split(",")[0].toUpperCase()];
      dataObject.stateshown = fips;
      //alert("the fips " + fips)
  } else {
      fips = dataObject.stateshown;
  }
  stuff=[]
  stuff.push(fips)
  stuff.push(dataObject.stateshown)
  return stuff
}

function loadGeos(geo, attempts, callback) {
  // Commented out in navigation.js since being called from map.js too.

  // load only, no search filter display - get county name from geo value.
  // created from a copy of loadStateCounties() in search-filters.js

  // Not being reached.
  //alert("loadGeos")
  
  if (typeof d3 !== 'undefined') {

    let hash = getHash();
    let stateID = {AL:1,AK:2,AZ:4,AR:5,CA:6,CO:8,CT:9,DE:10,FL:12,GA:13,HI:15,ID:16,IL:17,IN:18,IA:19,KS:20,KY:21,LA:22,ME:23,MD:24,MA:25,MI:26,MN:27,MS:28,MO:29,MT:30,NE:31,NV:32,NH:33,NJ:34,NM:35,NY:36,NC:37,ND:38,OH:39,OK:40,OR:41,PA:42,RI:44,SC:45,SD:46,TN:47,TX:48,UT:49,VT:50,VA:51,WA:53,WV:54,WI:55,WY:56,AS:60,GU:66,MP:69,PR:72,VI:78,}
    //let theState = "GA"; // TEMP - TODO: loop trough states from start of geo
    let theState = hash.state ? hash.state.split(",")[0].toUpperCase() : undefined;
    if (!theState) {
      goHash({'geoview':'state'});
      filterClickLocation();
    }
    //if (theState && theState.includes(",")) {
    //  theState = theState.substring(0, 2);
    //}
    var geos=geo.split(",");
    fips=[]
    for (var i = 0; i < geos.length; i++){
        fip=geos[i].split("US")[1]
        if (fip) {
          if(fip.startsWith("0")){
              fips.push(parseInt(geos[i].split("US0")[1]))
          }else{
              fips.push(parseInt(geos[i].split("US")[1]))
          }
        } else {
          console.log("ALERT: geo value does not start with US.")
        }
    }
    if (geos[0].split("US")[1]) {
      st=(geos[0].split("US")[1]).slice(0,2)
      if(st.startsWith("0")){
          dataObject.stateshown=(geos[0].split("US0")[1]).slice(0,1)
      }else{
          if(geos[0].split("US")[1].length==4){
              dataObject.stateshown=(geos[0].split("US")[1]).slice(0,1)
          }else{
              dataObject.stateshown=(geos[0].split("US")[1]).slice(0,2)
          }
      }
    } else {
      console.log("ALERT: geos[0].split(US)[1] does not start with US.")
    }

    //Load in contents of CSV file
    if (theState) {
      d3.csv(local_app.community_data_root() + "us/state/" + theState + "/" + theState + "counties.csv").then(function(myData,error) {
        if (error) {
          //alert("error")
          console.log("Error loading file. " + error);
        }
        let geoArray = [];

        myData.forEach(function(d, i) {

          let geoParams = {};
          d.difference =  d.US_2007_Demand_$;

          // OBJECTID,STATEFP10,COUNTYFP10,GEOID10,NAME10,NAMELSAD10,totalpop18,Reg_Comm,Acres,sq_miles,Label,lat,lon
          //d.name = ;
          //d.idname = "US" + d.GEOID + "-" + d.NAME + " County";

          //d.perMile = Math.round(d.totalpop18 / d.sq_miles).toLocaleString(); // Breaks sort
          d.perMile = Math.round(d.totalpop18 / d.sq_miles);

          d.sq_miles = Number(Math.round(d.sq_miles).toLocaleString());
          var activeGeo = false;
          var theGeo = "US" + d.GEOID;
          //alert(geo + " " + theGeo)
          let geos=geo.split(",");
          //fips=[]
          for (var i = 0; i<geos.length; i++){
              if (geos[i] == theGeo) {
                activeGeo = true;
              }
          }


          geoParams.name = d.NAME;
          geoParams.pop = d.totalpop18;
          geoParams.permile = d.perMile;
          geoParams.active = activeGeo;

          geoArray.push([theGeo, geoParams]); // Append a key-value with an object as the value
        });

        console.log("geoArray")
        console.log(geoArray)
        dataObject.geos = geoArray;

        //alert("localStorage.length ");
        //alert(localStorage.length);
        //alert(theState)
        // Doesn't get populated: localStorage.geos[theState]

        // TO DO: We'll probably push on multiple sets of counties for different states (plus individual states and countries: AK and US)
        localStorage.setItem("geos", JSON.stringify(geoArray));

        //localStorage.setItem("geos.GA", JSON.stringify(geoArray));

        console.log("localStorage.geos")
        //console.log(JSON.parse(localStorage.geos)); // Works
        //console.log(JSON.parse(localStorage.geos.GA)); // Nope

        // About localStorage 
        // https://blog.logrocket.com/localstorage-javascript-complete-guide/

        //alert("loadGeos return");
        callback(); // TypeError: callback is not a function
        return;
      });
    }
  } else {
    attempts = attempts + 1;
        if (attempts < 2000) {
          // To do: Add a loading image after a coouple seconds. 2000 waits about 300 seconds.
          setTimeout( function() {
            loadGeos(geo,attempts,callback);
          }, 20 );
        } else {
          alert("D3 javascript not available for loading counties csv.")
        }
  }
}

function includeCSS3(url,theroot) {
    console.log("includeCSS3 url: " + url);
    let urlID = getUrlID3(url,theroot); // AVOID using theroot parameter. It can be eliminated.
    if (!document.getElementById(urlID) && !pageHasStylesheet(url)) { // Prevents multiple loads, including a stylesheet already linked in the page's HTML.
        var link  = document.createElement('link');
        link.id   = urlID;
        link.rel  = 'stylesheet';
        link.type = 'text/css';
        link.href = url;
        link.media = 'all';
        //$(document).ready(function () { /* Not necessary if appending to head */
            //var body  = document.getElementsByTagName('body')[0];
            //body.appendChild(link);
        //});
        var head  = document.getElementsByTagName('head')[0];
        
        // Not using because css needs to follow site.css.
        //head.insertBefore(link, head.firstChild);
        // Beaware, not all html pages contain a head tag. https://www.stevesouders.com/blog/2010/05/11/appendchild-vs-insertbefore/
        // Also see "postscribe" use in this page.
        head.appendChild(link); // Since site-narrow.css comes after site.css
    }
}
function getDomain(url) {

    url = url.replace(/(https?:\/\/)?(www.)?/i, '');


        //url = url.split('.');

        //url = url.slice(url.length - 2).join('.');


    if (url.indexOf('/') !== -1) {
        return url.split('/')[0];
    }

    return url;
}

function getUrlID3(url,theroot) {

  // AVOID using theroot parameter. It can be eliminated.

  // TODO: .NET compatible id will use underscores.  Also lowercase it and removing starter slash:
  // id="icon_family_material_icons"
  // Already added to go, walker

  let startingUrl = url;
  // Remove hash since it has no effect when on an include tag.
  if (url.indexOf('#') > 0) {
    url = url.substring(0,url.indexOf('#')); 
  }

  // Remove domain and port from url
  // url = "/" +   BUG: Added double // as in //localsite/css/dev.css
  url = url.replace(/^[a-z]{4,5}\:\/{2}[a-z]{1,}\:[0-9]{1,4}.(.*)/, '$1'); // http or https
  if (url.indexOf("//") == -1 && url[0] != "/") { // Not https:// and not already starting with /
    url = "/" + url;
  }
  //url = theroot + url;

  // Retain domain if not local. Prevents two external IDs from matching.
  let domain = getDomain(url);
  if (domain) {
    // No changes to url
    console.log("getUrlID3 no change to url since domain: " + url + " Domain: " + domain);
  } else {
    // url = url.replace("/localsite/../localsite/","/localsite/"); // hack for /localsite/../localsite/css/tabulator.min.css
              
    console.log("getUrlID3 url: " + url);
    // Remove front folder for each ../
    
      if (100==100) {
        //alert("url before " + url);

        let climbcount = (url.match(/\.\.\//g) || []).length; // Number of ../ instances in url
        // TODO: Adjust for non-consecutive ../
        if (climbcount >= 1) {
            let beginning = url.split("../");

            
              //alert(url);
              //alert(beginning[0]);

              let newbeginning = beginning[0].replace(/^\/+|\/+$/g, ''); // Remove beginning and ending slashes
              let beginningFolder = newbeginning.split("/"); // Split on remaining slashes
              if (beginningFolder.length >= 1) {
                
                let keepcount = beginningFolder.length - climbcount;
                if (keepcount < 0) {
                  keepcount = 0;
                }
                keepfolders = "/";
                // Omit from right side of front.
                for (i = 0; i < beginningFolder.length; i++) {
                  if (i < keepcount) {
                    keepfolders += beginningFolder[i] + keepfolders;
                  }
                }
              }
              //alert("keepfolders: " + keepfolders);
              //alert("trim " + beginning[0] + " from " + url);
              //alert(url.trimLeft(beginning[0]));
              //url = keepfolders + url.trimLeft(beginning[0]); // Didn't work

              //alert(url.replace(beginning[0],""));
              //alert(url);

              url = keepfolders + url.replace(beginning[0],"").replace(new RegExp('../', 'g'),""); // All instances of ../
              //alert(url);
              console.log("beginningFolder.length " + beginningFolder.length + " for " + startingUrl  + " leads to urlID " + url);
        }
      }
  }

  //let urlID = url.replace(theroot,"").replace("https://","").replace("http://","");
  ////.replace(/\//g,"-").replace(/\./g,"-");

  let urlID = url

  if (urlID.indexOf('?') > 0) {
    // Keeping an external site reuses the same file path with different parameters.
    //urlID = urlID.substring(0,urlID.indexOf('?')); // Remove parameter so ?v=1 is not included in id.
  }

  urlID = urlID.replace(/^.*\/\/[^\/]+/, '');

  //console.log("urlID after adjustment: " + urlID);
  return urlID;
}

function loadMapFiltersJS(theroot, count) {
  console.log("loadMapFiltersJS");
  if (typeof customD3loaded !== 'undefined' && typeof localsite_map !== 'undefined') {
      if (document.getElementById("/icon?family=Material+Icons")) {
          $(".show-on-load").removeClass("show-on-load");
      }
  } else if (count<100) { // Wait a milisecond and try again
    setTimeout( function() {
      consoleLog("try loadMapFiltersJS again")
      loadMapFiltersJS(theroot,count+1);
    }, 10 );
  } else {
    consoleLog("ERROR: loadMapFiltersJS exceeded 100 attempts.");
    if (typeof customD3loaded === 'undefined') {
      consoleLog("REASON customD3loaded undefined");
    }
    if (typeof localsite_map === 'undefined') {
      consoleLog("REASON localsite_map undefined");
    }
  }

} 

// Pass in the objects to merge as arguments.
// For a deep extend, set the first argument to `true`.
// https://gomakethings.com/vanilla-javascript-version-of-jquery-extend/
function extend () {

  // Variables
  var extended = {};
  var deep = false;
  var i = 0;
  var length = arguments.length;

  // Check if a deep merge
  if ( Object.prototype.toString.call( arguments[0] ) === '[object Boolean]' ) {
    deep = arguments[0];
    i++;
  }

  // Merge the object into the extended object
  var merge = function (obj) {
    for ( var prop in obj ) {
      if ( Object.prototype.hasOwnProperty.call( obj, prop ) ) {
        // If deep merge and property is an object, merge properties
        if ( deep && Object.prototype.toString.call(obj[prop]) === '[object Object]' ) {
          extended[prop] = structuredClone(extend( true, extended[prop], obj[prop] ));
        } else {
          extended[prop] = obj[prop];
        }
      }
    }
  };

  // Loop through each object and conduct a merge
  for ( ; i < length; i++ ) {
    var obj = arguments[i];
    merge(obj);
  }

  return extended;
};

var _tabulatorReadyPromise = null;
function loadTabulator() {
  if (_tabulatorReadyPromise) {
    return _tabulatorReadyPromise;
  }
  if (typeof Tabulator !== 'undefined') {
    _tabulatorReadyPromise = Promise.resolve();
    return _tabulatorReadyPromise;
  }
  _tabulatorReadyPromise = new Promise(function(resolve) {
    var cssLoaded = false;
    var jsLoaded = false;
    function checkReady() {
      if (cssLoaded && jsLoaded) {
        resolve();
      }
    }
    // Load CSS with onload detection
    var cssUrl = theroot + 'css/tabulator.min.css';
    var cssUrlID = getUrlID3(cssUrl);
    var existingLink = document.getElementById(cssUrlID);
    if (existingLink) {
      cssLoaded = true;
    } else {
      var link = document.createElement('link');
      link.id = cssUrlID;
      link.rel = 'stylesheet';
      link.type = 'text/css';
      link.href = cssUrl;
      link.media = 'all';
      link.onload = function() {
        cssLoaded = true;
        checkReady();
      };
      link.onerror = function() {
        cssLoaded = true;
        checkReady();
      };
      document.getElementsByTagName('head')[0].appendChild(link);
    }
    includeCSS3(theroot + 'css/base-tabulator.css',theroot);
    // Be aware that including observablehq/runtime@4/dist/runtime.js in page breaks nav location filter's topojson and tabulator
    loadScript(theroot + 'js/tabulator.min.js', function(results) {
      jsLoaded = true;
      checkReady();
    });
    // If CSS was already loaded, just wait for JS
    if (cssLoaded) {
      checkReady();
    }
  });
  return _tabulatorReadyPromise;
}

// Tabulator paging shared by tables (Top US Industries in naics.js, Electricity by State in profile/js/state-energy.js).
// Spread tabulatorPagingOptions(5) into the Tabulator options, then call addTabulatorPaging(table) right after new Tabulator().
// Footer: the prev and next buttons with a "Page 1" box between them that opens a page list,
// and row count links (5, 10, 20, 50, 200 and the total) on the right. Styles: .tabulatorPaging in css/base-tabulator.css
function tabulatorPagingOptions(pageSize) {
  return {pagination:true, paginationSize:pageSize || 5, paginationButtonCount:0};
}
function addTabulatorPaging(table) {
  var pageBox, pageMenu, pageSizesWrap;
  var scrollToTopPending = false; // Set by the row count links, then done by renderComplete
  table.on("tableBuilt", function() {
    table.element.classList.add("tabulatorPaging");
    var footer = table.element.querySelector(".tabulator-footer");
    if (!footer) return;
    // "Page 1" between the prev and next buttons. Clicking it opens togglePageMenu().
    // Uses the buttons' tabulator-page class for the same border, colors, margin and hover, plus their font,
    // which browsers set smaller for buttons than for a span.
    var paginator = footer.querySelector(".tabulator-paginator");
    if (paginator) {
      var nextBtn = paginator.querySelector(".tabulator-page[data-page='next']");
      pageBox = document.createElement("span");
      pageBox.className = "tabulator-page tabulatorPageBox";
      pageBox.setAttribute("role", "button");
      pageBox.setAttribute("aria-haspopup", "listbox");
      pageBox.tabIndex = 0;
      if (nextBtn) {
        var buttonStyle = getComputedStyle(nextBtn);
        ["fontFamily", "fontSize", "fontWeight", "lineHeight"].forEach(function(prop) {
          pageBox.style[prop] = buttonStyle[prop];
        });
      }
      pageBox.addEventListener("click", togglePageMenu);
      pageBox.addEventListener("keydown", function(e) {
        if (e.key === "Enter" || e.key === " ") togglePageMenu(e);
      });
      paginator.insertBefore(pageBox, nextBtn || null);
    }
    // Row count choices to the right of the paginator (moved left in base-tabulator.css)
    pageSizesWrap = document.createElement("div");
    pageSizesWrap.className = "tabulatorPageSizes";
    pageSizesWrap.addEventListener("click", function(e) {
      var link = e.target.closest("a[data-size]");
      if (!link) return;
      e.preventDefault();
      scrollToTopPending = true;
      table.setPageSize(Number(link.dataset.size));
      updatePageSizes();
    });
    (footer.querySelector(".tabulator-footer-contents") || footer).appendChild(pageSizesWrap);
    updatePageSizes();
    updatePagination(table.getPage() || 1);
  });

  function updatePagination(pageno) {
    var hasLeftButton = false;
    ["first", "prev", "next", "last"].forEach(function(name) {
      var btn = table.element.querySelector(".tabulator-page[data-page='" + name + "']");
      if (btn) btn.style.display = btn.disabled ? "none" : "";
      if (btn && !btn.disabled && (name == "first" || name == "prev")) hasLeftButton = true;
    });
    if (pageBox) pageBox.style.marginLeft = hasLeftButton ? "" : "0"; // No gap when first and prev are hidden
    if (pageBox) pageBox.textContent = "Page " + (Number(pageno) || 1);
  }
  // Every page up to 10 pages. With more, every 5th page plus the first, last and current pages.
  function pageChoices(current) {
    var max = table.getPageMax() || 1;
    var pages = [];
    if (max <= 10) {
      for (var n = 1; n <= max; n++) pages.push(n);
    } else {
      pages.push(1);
      for (var m = 5; m < max; m += 5) pages.push(m);
      pages.push(max);
      if (!pages.includes(current)) pages.push(current);
      pages.sort((x, y) => x - y);
    }
    return pages;
  }
  // Page list under (or above, when there is more room) the "Page 1" box. Added to the body, since .tabulator crops overflow.
  function togglePageMenu(e) {
    e.preventDefault();
    e.stopPropagation(); // Keeps closePageMenu() on the document from closing it right away
    if (pageMenu) {
      closePageMenu();
      return;
    }
    var current = table.getPage() || 1;
    pageMenu = document.createElement("div");
    pageMenu.className = "tabulatorPageMenu";
    pageMenu.setAttribute("role", "listbox");
    pageMenu.innerHTML = pageChoices(current).map(function(page) {
      return "<div role='option' data-page='" + page + "'" + (page === current ? " class='active' aria-selected='true'" : "") + ">Page " + page + "</div>";
    }).join("");
    pageMenu.addEventListener("click", function(ev) {
      var item = ev.target.closest("[data-page]");
      if (!item) return;
      table.setPage(Number(item.dataset.page));
      closePageMenu();
    });
    document.body.appendChild(pageMenu);
    var box = pageBox.getBoundingClientRect();
    var menuHeight = pageMenu.offsetHeight;
    var below = window.innerHeight - box.bottom;
    var top = (below >= menuHeight + 4 || below >= box.top) ? box.bottom + 2 : box.top - menuHeight - 2;
    pageMenu.style.left = (box.left + window.scrollX) + "px";
    pageMenu.style.top = (top + window.scrollY) + "px";
    pageMenu.style.minWidth = box.width + "px";
    var active = pageMenu.querySelector(".active");
    if (active) pageMenu.scrollTop = active.offsetTop - (pageMenu.clientHeight - active.offsetHeight) / 2; // Without scrolling the page
    document.addEventListener("click", closePageMenu);
    document.addEventListener("keydown", closePageMenuOnEscape);
  }
  function closePageMenu() {
    if (pageMenu) pageMenu.remove();
    pageMenu = null;
    document.removeEventListener("click", closePageMenu);
    document.removeEventListener("keydown", closePageMenuOnEscape);
  }
  function closePageMenuOnEscape(e) {
    if (e.key === "Escape") closePageMenu();
  }
  // 5, 10, 20, 50, 200 and the total, with the current page size unlinked
  function updatePageSizes() {
    if (!pageSizesWrap) return;
    var total = table.getDataCount("active"); // Rows remaining after a filter, such as q in naics.js
    var current = table.getPageSize();
    var sizes = [5, 10, 20, 50, 200].filter(n => n < total).concat([total]);
    pageSizesWrap.innerHTML = sizes.map(function(n) {
      var label = n.toLocaleString();
      return n === current ? "<span class='active'>" + label + "</span>" : "<a href='#' data-size='" + n + "'>" + label + "</a>";
    }).join(", ");
  }
  // Hides the paginator when one page holds all the rows. Its space is kept, so the row counts stay on the right.
  // After page size, page and data changes.
  table.on("renderComplete", function() {
    var paginatorEl = table.element.querySelector(".tabulator-paginator");
    if (paginatorEl) paginatorEl.style.visibility = table.getPageMax() > 1 ? "" : "hidden";
    if (scrollToTopPending) {
      scrollToTopPending = false;
      scrollToTableTop();
    }
  });
  // After a row count link: the first row, and the top of the table when it is above the window (or under the sticky header)
  function scrollToTableTop() {
    var holder = table.element.querySelector(".tabulator-tableholder");
    if (holder) holder.scrollTop = 0; // Tables with a maxHeight scroll inside
    var header = document.getElementById("main-header");
    var headerHeight = header && getComputedStyle(header).position === "sticky" ? header.offsetHeight : 0;
    var tableTop = table.element.getBoundingClientRect().top;
    if (tableTop < headerHeight) {
      window.scrollTo({top: tableTop + window.scrollY - headerHeight - 70, behavior: "smooth"}); // 70px above, for the table's title
    }
  }
  table.on("pageLoaded", updatePagination);
  // Keeps the total current when replaceData() swaps in rows
  table.on("dataProcessed", updatePageSizes);
  table.on("dataFiltered", function() { setTimeout(updatePageSizes, 0); }); // After the filter is applied, for the new active count
  table.on("tableDestroyed", closePageMenu);
}

// Serialize a key/value object.
//var params = { width:1680, height:1050 };
//var str = jQuery.param( params );
//alert( str ); // Returns:  width=1680&height=1050

function updateHiddenhash(hashObject) {

  for (var key in hashObject) {
    if (hashObject.hasOwnProperty(key)) {
        //alert(key + " -> " + hashObject[key]);

        // Currently needed for heatmap, else coal appears first
        hiddenhash[key] = hashObject[key];

        // To Do: Populate hiddenhash div instead.
        
        // Temp - remove these two lines after activating hiddenhash div.
        var event = new CustomEvent('hiddenhashChangeEvent');
        document.dispatchEvent(event); // Dispatch the event

    }
  }
  return;
}

function extractHostnameAndPort(url) {
    //consoleLog("hostname from: " + url);
    let hostname;
    let protocol = "";
    // find & remove protocol (http, ftp, etc.) and get hostname
    if (url.indexOf("//") > -1) {
        protocol = url.split('//')[0] + "//"; // Retain http or https
        hostname = protocol + url.split('/')[2];
    } else {
        hostname = url.split('/')[0];
    }
    //find & remove "?" and parameters
    hostname = hostname.split('?')[0];
    //console.log("extractHostnameAndPort hostname: " + hostname);
    return hostname;
}


// Error on storage page: this.replace is not a function
// So renamed to toTitleCaseFormatFormat. Haven't confirmed.
String.prototype.toTitleCaseFormat = function () {
    return this.replace(/\w\S*/g, function(txt){return txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase();});
};

function getKeyByValue(object, value) {
  return Object.keys(object).find(key => object[key] === value);
}
function getState(stateCode) {
  switch (stateCode)
  {
      case "AL": return "Alabama";
      case "AK": return "Alaska";
      case "AS": return "American Samoa";
      case "AZ": return "Arizona";
      case "AR": return "Arkansas";
      case "CA": return "California";
      case "CO": return "Colorado";
      case "CT": return "Connecticut";
      case "DE": return "Delaware";
      case "DC": return "District Of Columbia";
      case "FM": return "Federated States Of Micronesia";
      case "FL": return "Florida";
      case "GA": return "Georgia";
      case "GU": return "Guam";
      case "HI": return "Hawaii";
      case "ID": return "Idaho";
      case "IL": return "Illinois";
      case "IN": return "Indiana";
      case "IA": return "Iowa";
      case "KS": return "Kansas";
      case "KY": return "Kentucky";
      case "LA": return "Louisiana";
      case "ME": return "Maine";
      case "MH": return "Marshall Islands";
      case "MD": return "Maryland";
      case "MA": return "Massachusetts";
      case "MI": return "Michigan";
      case "MN": return "Minnesota";
      case "MS": return "Mississippi";
      case "MO": return "Missouri";
      case "MT": return "Montana";
      case "NE": return "Nebraska";
      case "NV": return "Nevada";
      case "NH": return "New Hampshire";
      case "NJ": return "New Jersey";
      case "NM": return "New Mexico";
      case "NY": return "New York";
      case "NC": return "North Carolina";
      case "ND": return "North Dakota";
      case "MP": return "Northern Mariana Islands";
      case "OH": return "Ohio";
      case "OK": return "Oklahoma";
      case "OR": return "Oregon";
      case "PW": return "Palau";
      case "PA": return "Pennsylvania";
      case "PR": return "Puerto Rico";
      case "RI": return "Rhode Island";
      case "SC": return "South Carolina";
      case "SD": return "South Dakota";
      case "TN": return "Tennessee";
      case "TX": return "Texas";
      case "UT": return "Utah";
      case "VT": return "Vermont";
      case "VI": return "Virgin Islands";
      case "VA": return "Virginia";
      case "WA": return "Washington";
      case "WV": return "West Virginia";
      case "WI": return "Wisconsin";
      case "WY": return "Wyoming";
  }
}
// Country names by two-letter code (US -> United States), from info/data/map-filters/countries-full.csv,
// the list the Countries map uses. Resolves to a Map (in the file's order, not sorted), loaded once.
var countryNamesPromise = null;
function loadCountryNames() {
  if (!countryNamesPromise) {
    countryNamesPromise = fetch(localsitePath("info/data/map-filters/countries-full.csv"))
      .then(response => {
        if (!response.ok) throw new Error("countries-full.csv " + response.status);
        return response.text();
      })
      .then(text => {
        const lines = text.trim().split(/\r?\n/);
        const header = lines.shift().split(",");
        const codeCol = header.indexOf("Country");
        const nameCol = header.indexOf("CountryName");
        const names = new Map();
        lines.forEach(line => {
          const cells = line.split(","); // No quoted fields in this file
          if (cells[codeCol]) names.set(cells[codeCol].trim().toUpperCase(), (cells[nameCol] || "").trim());
        });
        return names;
      })
      .catch(error => {
        countryNamesPromise = null; // Try again next time
        throw error;
      });
  }
  return countryNamesPromise;
}

// Hidden by the user (its "Hide Filter Bar" or the Search icon), the bar leaves html.filterBarHidden, which shows the
// Search icon (.showSearch) at the top of the settings (#goatIcons, base.css) on sites that otherwise hide it there.
function showSearchFilter() {
  if ($("#filterFieldsHolder").is(':visible') ) {
    $("#filterFieldsHolder").hide();
    $("#showSideFromHeader").show();
    document.documentElement.classList.add('filterBarHidden');
    return;
  }
  let loadFilters = false;
  let headerHeight = $("#headerbar").height(); // Not sure why this is 99 rather than 100
  //closeSideTabs(); // Later search will be pulled into side tab.
  if (!$("#filterFieldsHolder").length) { // Resides in template-main.html. Filter doesn't exist yet, initial map/index.html load.
    //if (!$("#datascape").length) {
    //  $('body').prepend("<div id='datascape'></div>");
    //}
    //loadLocalTemplate(); // Loaded a second time on community page
    loadSearchFilterCss();
    loadScript(theroot + 'js/navigation.js', function(results) {
      //console.log('DEACTIVATED %cloadLeafletAndMapFilters called by showSearchFilter(). Might cause dup', 'color: red; background: yellow; font-size: 14px');
      //loadLeafletAndMapFilters();
    });
    $('html,body').scrollTop(0);
    loadFilters = true;
    // template-main.html may still be loading; once its container arrives, load filter.html into it
    waitForElm('#filterFieldsHolder').then(function() {
      if (!document.getElementById('filterFieldContent')) {
        $("#filterFieldsHolder").load(localsitePath("map/filter.html"));
      }
    });
  } else {
    let filterTop = $("#filterFieldsHolder").offset().top - window.pageYOffset;
    consoleLog("showSearchFilter #filterFieldsHolder offset top: " + filterTop);
    //  || (!$("#headerbar").is(':visible') && filterTop >= 0)
    if ($("#filterFieldsHolder").is(':visible') && (($("#headerbar").is(':visible') && filterTop >= headerHeight) )) { // Might need to allow for coverage by header.
      consoleLog("Hide #filterFieldsHolder");
      $("#filterFieldsHolder").hide();
      $("#filterFieldsHolder").addClass("filterFieldsHidden");
      document.documentElement.classList.add('filterBarHidden');
    } else {
      // #datascape is needed for map/index.html to apply $("#filterFieldsHolder").show()
      // Also prevents search filter from flashing briefly in map/index.html before moving into #datascape
        
      if (document.getElementById("filterFieldContent") == null) { 
        //alert("load filter.html")
        let filterFile = localsitePath("map/filter.html");
        $("#filterFieldsHolder").load(filterFile, function( response, status, xhr ) {

        }); // End $("#filters").load

        loadFilters = true;
      } else { // Already exists, show filters
        revealFilters();
      }
    }

    let expandIcon = '<div class="hideNarrow" style="position:absolute;z-index:10000">' +
            '<div class="closeSideTabs expandToFullscreen" style="border:0px;"><i class="material-icons menuTopIcon" style="font-size:42px;opacity:0.7;margin-top:-4px">&#xE5D0;</i></div>' +
            '<div class="closeSideTabs reduceFromFullscreen" style="display:none; border:0px;"><i class="material-icons menuTopIcon" style="font-size:42px;opacity:0.7;margin-top:-4px">&#xE5D1;</i></div>' +
        '</div>';
    //$('#datascape').prepend(expandIcon);

    if (loadFilters) {
      waitForElm('#filterFieldContent').then((elm) => {
        revealFilters();
      });
    }
  }

}
function closeSideTabs() {
  console.log("closeSideTabs()");
  if (typeof goHashNoHistory === 'function') {
    goHashNoHistory({'sidetab':''});
  } else if (typeof goHash === 'function') {
    goHash({'sidetab':''});
  } else {
    updateHash({"sidetab":""});
  }
  $("#rightSideTabs").hide();
  $("body").removeClass("bodyRightMargin");
  if (!$('body').hasClass('bodyLeftMargin')) {
    $('body').removeClass('mobileView');
  }
  $("#closeSideTabs").hide();
  $("#showSideTabs").show();
}
function revealFilters() {
  //console.log("show #filterFieldsHolder");
  $("#showSideFromHeader").hide();
  $("#filterFieldsHolder").show();
  $("#filterFieldsHolder").removeClass("filterFieldsHidden");
  document.documentElement.classList.remove('filterBarHidden');
  //$("#filterbaroffset").show();
  $(".hideWhenPop").show();
  $('html,body').scrollTop(0);
}
// The search filters' section toggle (#filterFieldToggleHolder, map/filter.html) and its menu. They stay in the search
// filters' bar while it shows (filterBarShown()). While it's hidden ("Hide Filter Bar"), they go first in the stack of
// controls of the map that shows (placeFilterToggle()): the Earth map's (stackEarthControls in placeEarthDisplay()),
// else a page's own map's (.mapControlStack, initMapControls()), and back to where they were (filterToggleHome) once
// neither shows. A page without the search filters, like project/goals, gets them from load too, taken from
// filter.html (.filterToggleLone): in #fullscreen's upper right, where the map's controls stack, else at the start of
// the header's icons. Once the search filters load, their own replace them.
var filterToggleHome = null;
var restackEarthControls = null;
var pageMapStacks = []; // Each page map's .mapControlStack (initMapControls())
function filterBarShown() {
  var holder = document.getElementById('filterFieldsHolder');
  return !!holder && holder.getClientRects().length > 0;
}
window.filterBarShown = filterBarShown; // The toggle's menu says Hide or Show Filter Bar by it (navigation.js)
function filterToggleStack() {
  return filterBarShown() ? null : shownMapStack();
}
// The stack of controls of the map that shows: the Earth map's, else a page map's
function shownMapStack() {
  var fullscreen = document.getElementById('fullscreen');
  var earth = fullscreen && fullscreen.classList.contains('earthShown') &&
    fullscreen.querySelector('#mainEarthDisplay .earth-zoom-controls');
  if (earth) return earth;
  for (var i = 0; i < pageMapStacks.length; i++) {
    if (pageMapStacks[i].isConnected && pageMapStacks[i].getClientRects().length) return pageMapStacks[i];
  }
  return null;
}
function placeFilterToggle() {
  var toggle = document.getElementById('filterFieldToggleHolder'), menu = document.getElementById('filterFieldMenu');
  if (!toggle) return;
  readyFilterToggle(toggle);
  var stack = filterToggleStack();
  var inStack = !!toggle.parentElement && toggle.parentElement.matches('.earth-zoom-controls, .mapControlStack');
  if (stack && toggle.parentElement !== stack) {
    if (!inStack) {
      var next = toggle.nextSibling === filterCloseX ? filterCloseX.nextSibling : toggle.nextSibling;
      // A menu lifted to <body> while open (liftFilterMenuWhileOpen()) comes from #fullscreen
      var menuLifted = menu && menu.classList.contains('filterMenuLifted');
      filterToggleHome = { parent: toggle.parentElement, next: next, menuParent: menu && (menuLifted ? document.getElementById('fullscreen') : menu.parentElement), menuNext: menu && (menuLifted ? null : menu.nextSibling) };
    }
    stack.insertBefore(toggle, stack.firstChild);
    if (menu) stack.appendChild(menu);
  } else if (!stack && inStack && filterToggleHome) {
    var back = function(el, parent, next) { parent.insertBefore(el, next && next.parentNode === parent ? next : null); };
    back(toggle, filterToggleHome.parent, filterToggleHome.next);
    if (menu && filterToggleHome.menuParent) back(menu, filterToggleHome.menuParent, filterToggleHome.menuNext);
  }
  placeFilterCloseX();
}
// Hovering the toggle in the bar shows the map's close-X too (base.css). Meanwhile a see-through bridge
// (#filterToggleBridge) covers the gap from the toggle down to the map's controls, so the pointer stays over one of them
// on its way down. It goes once the pointer leaves it or the toggle for anything else.
var filterToggleBridge = null;
function removeFilterToggleBridge() {
  if (filterToggleBridge) filterToggleBridge.remove();
  filterToggleBridge = null;
}
document.addEventListener('mouseover', function(e) {
  var toggle = e.target.closest && e.target.closest('#filterFieldToggleHolder, #filterFieldToggleInHeader');
  if (!toggle || toggle.closest('.earth-zoom-controls, .mapControlStack')) return;
  var stack = shownMapStack();
  if (!stack) return;
  var t = toggle.getBoundingClientRect(), s = stack.getBoundingClientRect();
  if (s.top <= t.bottom) return;
  if (!filterToggleBridge) {
    filterToggleBridge = document.createElement('div');
    filterToggleBridge.id = 'filterToggleBridge';
    filterToggleBridge.setAttribute('aria-hidden', 'true');
    filterToggleBridge.addEventListener('mouseleave', removeFilterToggleBridge);
    document.body.appendChild(filterToggleBridge);
  }
  var left = Math.min(t.left, s.left), right = Math.max(t.right, s.right);
  filterToggleBridge.style.cssText = 'top:' + t.bottom + 'px; height:' + (s.top - t.bottom) + 'px; left:' + left + 'px; width:' + (right - left) + 'px';
});
document.addEventListener('mouseout', function(e) {
  if (!filterToggleBridge || e.target === filterToggleBridge) return;
  var from = e.target.closest && e.target.closest('#filterFieldToggleHolder, #filterFieldToggleInHeader');
  if (from && !(e.relatedTarget && (from.contains(e.relatedTarget) || e.relatedTarget === filterToggleBridge))) removeFilterToggleBridge();
});
// The bar shows and hides by its holder's style and class, and goes with the header (html.headerlayout-none)
waitForElm('#filterFieldsHolder').then(function(holder) {
  new MutationObserver(placeFilterToggle).observe(holder, { attributes: true, attributeFilter: ['style', 'class'] });
  new MutationObserver(placeFilterToggle).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
});
function readyFilterToggle(toggle) {
  if (toggle.hasAttribute('tabindex')) return;
  toggle.setAttribute('tabindex', '0');
  toggle.setAttribute('role', 'button');
  toggle.setAttribute('aria-label', toggle.title || 'Filter sections');
  toggle.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle.click(); }
  });
}
// A close-X to the toggle's right (#filterFieldCloseX) closes the countries, states and counties panel, as the
// panel's own close-X does (.hideAdvanced in navigation.js). It shows while the panel does (.locationFilterOpen,
// base.css), and follows the toggle where it goes.
var filterCloseX = null;
function placeFilterCloseX() {
  var toggle = document.getElementById('filterFieldToggleHolder');
  if (!toggle) return;
  if (!filterCloseX) {
    filterCloseX = document.createElement('div');
    filterCloseX.id = 'filterFieldCloseX';
    filterCloseX.className = 'hideAdvanced filterTopIconHolder';
    filterCloseX.title = 'Close locations';
    filterCloseX.innerHTML = '<i class="material-icons bar-centered-icon filter-toggle-circle">circle</i>' +
      '<span class="material-icons bar-centered-icon filter-close-icon" aria-hidden="true">close</span>';
    readyFilterToggle(filterCloseX);
  }
  if (toggle.nextSibling !== filterCloseX) toggle.after(filterCloseX);
}
waitForElm('#filterFieldToggleHolder').then(placeFilterCloseX);
function addLoneFilterToggle() {
  var hasFilters = function() {
    return document.getElementById('filterFieldToggleHolder') || document.getElementById('filterFieldContent');
  };
  if (hasFilters()) return;
  // Without the header (showheader=false, as on project/goals/world/energy), navigation.js, which answers the toggle and
  // opens the location panels from its menu, waits for the toggle's first use (loadNavigationOnDemand())
  var onDemand = param.showheader == "false" && param.showsearch != "true";
  fetch(localsitePath('map/filter.html')).then(function(response) { return response.text(); }).then(function(html) {
    var home = document.getElementById('fullscreen') || document.getElementById('headerIcons');
    if (hasFilters() || !home) return;
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var toggle = doc.getElementById('filterFieldToggleHolder'), menu = doc.getElementById('filterFieldMenu');
    if (!toggle) return;
    toggle.classList.add('filterToggleLone');
    readyFilterToggle(toggle);
    home.insertBefore(toggle, home.id === 'headerIcons' ? home.firstChild : null);
    if (menu) {
      menu.classList.add('filterToggleLone');
      home.appendChild(menu);
      liftFilterMenuWhileOpen(menu);
    }
    if (onDemand) {
      // A hash that opens a location panel or app (#geoview=countries, after a reload) loads it now
      var hash = getHash();
      if (hash.geoview || hash.appview) loadNavigationOnDemand();
      toggle.addEventListener('click', function(e) {
        if (typeof refreshFilterToggleIcon === 'function') return; // navigation.js answers it
        e.stopPropagation();
        loadNavigationOnDemand().then(function() { toggle.click(); });
      });
    }
    placeFilterCloseX();
    if (restackEarthControls) restackEarthControls();
    waitForElm('#filterFieldContent').then(function() {
      document.querySelectorAll('.filterToggleLone').forEach(function(el) { el.remove(); });
      filterToggleHome = null;
      placeFilterCloseX();
      if (restackEarthControls) restackEarthControls();
    });
  }).catch(function() {});
}
if (document.readyState === 'complete') addLoneFilterToggle();
else window.addEventListener('load', addLoneFilterToggle);
// On a page without the header (showheader=false), the search filters' toggle loads navigation.js when first used, as
// a page with the header does from its start (the full site's start below), so the toggle's menu and the location
// panels it opens work. The header stays hidden (html.navigationOnDemand, base.css). The map filters and panels go in
// the page's own #datascape when it has one (<div id="datascape" class="pageDatascape">), such as a placeholder under
// its own header (project/goals/world/energy's .page-head), else at the top of the page. Resolves once navigation.js answers the toggle and its template
// (info/template-main.html, which moves the page into #main-content) is on the page, or after 10 seconds.
var navigationOnDemand = null;
function loadNavigationOnDemand() {
  if (navigationOnDemand) return navigationOnDemand;
  navigationOnDemand = new Promise(function(resolve) {
    document.documentElement.classList.add('navigationOnDemand');
    param.showsearch = "true"; // navigation.js then loads its template (loadLocalTemplate()), with the map filters
    includeCSS3(theroot + 'css/map.css', theroot);
    loadSearchFilterCss();
    includeCSS3(theroot + 'css/leaflet.icon-material.css', theroot);
    loadScript(theroot + 'js/impact-sets.js');
    loadScript(theroot + 'js/navigation.js', function() {
      loadLeafletAndMapFilters();
      var tries = 0;
      (function ready() {
        if ((typeof refreshFilterToggleIcon === 'function' && document.getElementById('templateLoaded')) || ++tries > 100) {
          requestAnimationFrame(resolve);
        }
        else setTimeout(ready, 100);
      })();
    });
  });
  return navigationOnDemand;
}
// The toggle's menu in #fullscreen opens over the page's floating panels, such as the timeline's legend
// (#floating-legend, fixed at z-index 999). #fullscreen is a layer of its own (the voice widget isolates it), which no
// z-index inside it gets above, so while open the menu goes to <body>, beside its toggle (.filterMenuLifted), and back
// once it closes. It follows the toggle each frame while open, as the page's layout can still move it (a header
// arriving, a scroll bar, the location panel). A menu in a map's stack of controls stays there.
function liftFilterMenuWhileOpen(menu) {
  var home = null;
  var place = function() {
    if (!home) return;
    if (menu.parentElement !== document.body) { // Moved while open: into a map's stack it stays, else back to <body>
      if (menu.parentElement && menu.parentElement.matches('.earth-zoom-controls, .mapControlStack')) return putBack();
      document.body.appendChild(menu);
    }
    var toggle = document.getElementById('filterFieldToggleHolder');
    if (toggle) {
      var t = toggle.getBoundingClientRect();
      var top = (t.top + window.scrollY) + 'px', right = (document.documentElement.clientWidth - t.left - window.scrollX + 8) + 'px';
      if (menu.style.top !== top) menu.style.top = top;
      if (menu.style.right !== right) menu.style.right = right;
    }
    requestAnimationFrame(place);
  };
  var putBack = function() {
    menu.classList.remove('filterMenuLifted');
    menu.style.top = menu.style.right = '';
    if (!menu.parentElement || !menu.parentElement.matches('.earth-zoom-controls, .mapControlStack')) {
      home.parent.insertBefore(menu, home.next && home.next.parentNode === home.parent ? home.next : null);
    }
    home = null;
  };
  new MutationObserver(function() {
    var open = menu.style.display !== 'none';
    if (open && !home && menu.parentElement && menu.parentElement.id === 'fullscreen') {
      home = { parent: menu.parentElement, next: menu.nextSibling };
      menu.classList.add('filterMenuLifted');
      document.body.appendChild(menu);
      place();
    } else if (home && !open) {
      putBack();
    }
  }).observe(menu, { attributes: true, attributeFilter: ['style'] });
}

// A page's own Leaflet map (profile/trade/advantage, profile/trade/map and its state.html) takes the Earth map's stack of
// controls in its upper right (.mapControlStack, base.css) in place of Leaflet's zoom buttons: zoom in and out, then a
// close-X, shown while the stack is hovered, that closes the map view (options.view, else the map's parent). While the
// search filters' bar is hidden, their section toggle and its menu go first in it (placeFilterToggle()), and the stack
// shows only the toggle until it's hovered. The toggle's menu has "Open Map View" to bring a closed map back
// (#filterFieldMenuPageMap, navigation.js).
var pageMaps = [];
function initMapControls(map, options) {
  if (!map || typeof map.getContainer !== 'function' || map._mapControlStack) return null;
  options = options || {};
  var container = map.getContainer();
  if (map.zoomControl) map.zoomControl.remove();
  var stack = document.createElement('div');
  stack.className = 'mapControlStack squareclass'; // squareclass: Leaflet's earlier dark squares (base.css). Remove it for circles.
  stack.innerHTML = '<div class="mapControlZoom">' +
      '<button type="button" class="mapControlZoomIn" title="Zoom in" aria-label="Zoom in">+</button>' +
      '<button type="button" class="mapControlZoomOut" title="Zoom out" aria-label="Zoom out">&#x2212;</button>' +
    '</div>' +
    '<button type="button" class="mapControlClose" title="Close map view" aria-label="Close map view">' +
      // Drawn, so its stroke can be bolder with .squareclass (base.css), which the close icon's font can't
      '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>';
  container.appendChild(stack);
  map._mapControlStack = stack;
  // Leaflet leaves clicks on it to the page (the toggle's menu listens on document) but doesn't take them as the map's
  if (window.L && L.DomEvent) {
    L.DomEvent.disableClickPropagation(stack);
    L.DomEvent.disableScrollPropagation(stack);
  }
  var zoomIn = stack.querySelector('.mapControlZoomIn'), zoomOut = stack.querySelector('.mapControlZoomOut');
  zoomIn.addEventListener('click', function() { map.zoomIn(); });
  zoomOut.addEventListener('click', function() { map.zoomOut(); });
  var syncZoom = function() {
    zoomIn.disabled = map.getZoom() >= map.getMaxZoom();
    zoomOut.disabled = map.getZoom() <= map.getMinZoom();
  };
  map.on('zoomend zoomlevelschange', syncZoom);
  map.whenReady(syncZoom);
  var entry = { map: map, view: options.view || container.parentElement, stack: stack };
  stack.querySelector('.mapControlClose').addEventListener('click', function() { setPageMapClosed(true); });
  pageMaps.push(entry);
  pageMapStacks.push(stack);
  placeFilterToggle();
  return stack;
}
// The page's maps close (.mapViewClosed, base.css, and html.pageMapClosed) or open again, and the search filters'
// toggle goes where it fits
function setPageMapClosed(closed) {
  pageMaps.forEach(function(entry) {
    if (entry.view) entry.view.classList.toggle('mapViewClosed', closed);
    if (!closed) entry.map.invalidateSize();
  });
  document.documentElement.classList.toggle('pageMapClosed', closed && pageMaps.length > 0);
  var menu = document.getElementById('filterFieldMenu');
  if (menu && closed) menu.style.display = 'none';
  placeFilterToggle();
}
window.initMapControls = initMapControls;
window.pageMapState = function() {
  return { has: pageMaps.length > 0, closed: document.documentElement.classList.contains('pageMapClosed') };
};
window.togglePageMap = function() { setPageMapClosed(!window.pageMapState().closed); };
waitForElm('#filterFieldToggleHolder').then(placeFilterToggle);

// While geoview's countries, states or counties panel (#locationFilterHolder) shows, <html> has .locationFilterOpen,
// and a fixed #fullscreen (.fullscreen-fixed) goes below the panel in the page instead of behind it
// (.fullscreenPushed, base.css). On <html>, --fullscreen-pushed is the panel's height, and --fullscreen-pushed-h is
// #fullscreen's, which the page content laid over it moves up by.
function initLocationFilterWatch() {
  if (typeof ResizeObserver !== 'function') return;
  waitForElm('#locationFilterHolder').then(function(panel) {
    var root = document.documentElement;
    var fullscreen = null;
    var observer = new ResizeObserver(function() {
      var open = panel.offsetHeight;
      root.classList.toggle('locationFilterOpen', open > 0);
      if (!fullscreen) return;
      root.classList.toggle('fullscreenPushed', open > 0);
      root.style.setProperty('--fullscreen-pushed', open + 'px');
      root.style.setProperty('--fullscreen-pushed-h', fullscreen.offsetHeight + 'px');
    });
    observer.observe(panel);
    waitForElm('#fullscreen.fullscreen-fixed').then(function(el) {
      fullscreen = el;
      observer.observe(el);
    });
  });
}
initLocationFilterWatch();

// The Earth map (#mainEarthDisplay) goes in the page's #fullscreen when it has one (as project/goals does),
// over what's there, such as hero images. Otherwise it stays where info/template-main.html puts it.
// Where the voice widget and talk circle show when a page limits them to local use (data-voice="local", and the #fullscreen
// added below): on localhost (cloudroot.localhost too), with view=local in the URL, or in dev mode (devmode cookie, Settings),
// and on the sites with a backend for Claude's replies (agentsBackend()).
function agentsLocal() {
  var view = typeof param !== 'undefined' && param["view"] == "local";
  var dev = typeof Cookies !== 'undefined' && Cookies.get('devmode') == 'dev';
  return location.hostname.indexOf('localhost') >= 0 || location.hostname == '127.0.0.1' || view || dev || agentsBackend();
}
// The sites whose Worker answers /api/voice-chat for the voice widget and the talk circle: the CloudRoot Worker's
// (routes in CloudRoot's worker/wrangler.toml) and the DreamStudio Worker's (routes in dreamstudio's worker/wrangler.toml).
// Elsewhere, the talk circle links to cloud.model.earth (engine/js/talk-circle.js showLinks).
var AGENTS_BACKEND_HOSTS = ['cloud.model.earth', 'neighborhood.org', 'dreamstudio.com', 'membercommons.org'];
function agentsBackend() {
  var host = location.hostname.replace(/^www\./, '');
  return AGENTS_BACKEND_HOSTS.indexOf(host) >= 0;
}
// Locally (agentsLocal()), a page without its own #fullscreen gets one when the Earth map first opens, as navigation.js adds #datascape: after
// #datascape, the window's height below the header (base.css). It holds the map, the talk circle over it with
// engine/talk-circle.yaml's questions (engine/js/talk-circle.js), and the voice widget, which initFullscreenVoice() adds to
// any #fullscreen. It closes with the map (.fullscreenInserted, placeEarthDisplay()).
function insertFullscreen() {
  var fullscreen = document.getElementById('fullscreen');
  if (fullscreen || !document.getElementById('mainEarthDisplay') || !agentsLocal()) return fullscreen;
  fullscreen = document.createElement('div');
  fullscreen.id = 'fullscreen';
  fullscreen.className = 'fullscreenInserted';
  var datascape = document.getElementById('datascape');
  if (datascape && datascape.parentElement) datascape.after(fullscreen);
  else (document.getElementById('main-content') || document.body).prepend(fullscreen);
  addFullscreenTalk(fullscreen);
  return fullscreen;
}
// The talk circle (engine/js/talk-circle.js) over #fullscreen, in .fullscreenTalk (base.css), with the questions in yaml
// (an address), else engine/talk-circle.yaml's. Once per page: not where the page has its own (engine/index.html).
// icon: the corner where it starts as a small talk icon instead of large (data-talk-icon, talk-circle.js), if any.
function addFullscreenTalk(fullscreen, yaml, icon) {
  if (!fullscreen || window.TalkCircle || document.querySelector('[data-talk-circle]')) return;
  var talk = document.createElement('div');
  talk.className = 'fullscreenTalk';
  talk.setAttribute('data-talk-circle', yaml || webrootPath('engine/talk-circle.yaml'));
  if (icon != null) talk.setAttribute('data-talk-icon', icon);
  fullscreen.appendChild(talk);
  includeCSS3(webrootPath('engine/css/talk-circle.css'));
  loadScript(webrootPath('engine/js/talk-circle.js'));
}
// A page's own #fullscreen gets the talk circle when it asks with data-talk, naming its questions' .yaml file beside the
// page, or engine/talk-circle.yaml's when empty: <div id="fullscreen" data-talk="talk-circle.yaml"> (profile/footprint/).
// With data-talk-icon too, it starts as a small talk icon that opens it, in the corner named (upper-left, upper-right, lower-left or
// lower-right), else in the lower right before the voice widget's settings gear: <div id="fullscreen" data-talk
// data-talk-icon="lower-right"> (profile/trade/advantage/). TALK_ALL_PAGES gives every page's #fullscreen the circle, with
// engine/talk-circle.yaml's questions unless it names its own, starting as the icon in the lower right on pages that
// don't ask for it with data-talk. Either way, only where agentsLocal() allows Claude's replies.
var TALK_ALL_PAGES = false;
function initFullscreenTalk() {
  var fullscreen = document.getElementById('fullscreen');
  if (!fullscreen || !(TALK_ALL_PAGES || fullscreen.hasAttribute('data-talk')) || !agentsLocal()) return;
  var yaml = fullscreen.getAttribute('data-talk');
  var icon = fullscreen.hasAttribute('data-talk') ? fullscreen.getAttribute('data-talk-icon') : 'lower-right';
  addFullscreenTalk(fullscreen, yaml ? new URL(yaml, location.href).href : '', icon);
}
function placeEarthDisplay() {
  var fullscreen = insertFullscreen();
  var earthDisplay = document.getElementById('mainEarthDisplay');
  if (fullscreen && earthDisplay && earthDisplay.parentElement !== fullscreen) fullscreen.appendChild(earthDisplay);
  if (fullscreen && earthDisplay && earthDisplay.parentElement === fullscreen) {
    // The voice widget's floating words (engine/js/voice-chat.js) show over the map, which stays in view beneath them
    // rather than fading out with the rest of #fullscreen's content.
    earthDisplay.setAttribute('data-words-stay', '');
    initEarthScrollCover(document.getElementById('globalMapHolder'));
    initEarthControls(earthDisplay);
    // .earthShown on #fullscreen while the map shows. When the map closes (#earthClose), #fullscreen closes too
    // (.fullscreenEmpty, base.css) unless something else in it still shows, like project/goals' hero photos or the
    // voice widget (engine/js/voice-chat.js), whose words and controls stay so the conversation can go on.
    // The play/pause button sits on the map, so it doesn't count. Each child's own computed style is checked, which
    // still reads true while #fullscreen is closed, and <html> class changes (the goals hero view) recheck it.
    if (!fullscreen.dataset.earthShownBound) {
      fullscreen.dataset.earthShownBound = 'true';
      var syncEarthShown = function() {
        var shown = earthDisplay.parentElement === fullscreen && earthDisplay.style.display !== 'none';
        fullscreen.classList.toggle('earthShown', shown);
        if (miniNavPill) renderMiniNavPill(); else homeMiniNavPill();
        var othersShow = Array.prototype.some.call(fullscreen.children, function(child) {
          if (child === earthDisplay || child.id === 'beanLayer' || child.id === 'earthPlayPauseButton' || child.id === 'filterFieldCloseX' || child.classList.contains('filterToggleLone')) return false;
          var style = getComputedStyle(child);
          return style.display !== 'none' && style.visibility !== 'hidden';
        });
        fullscreen.classList.toggle('fullscreenEmpty', !shown && (!othersShow || fullscreen.classList.contains('fullscreenInserted')));
      };
      new MutationObserver(syncEarthShown).observe(earthDisplay, {attributes: true, attributeFilter: ['style']});
      new MutationObserver(syncEarthShown).observe(document.documentElement, {attributes: true, attributeFilter: ['class']});
      syncEarthShown();
      // Under the map, #earthUnderMap holds the time sliders, "Small Slider" (#slider-on-map) and "Large Slider"
      // (#slider-full), both from nouislider.min.js, in #earthSlidersUnder (base.css), and below them the filters
      // panel when it's set to "Under Map" (showEarthFilters()). It goes after #fullscreen, which the map fills, so
      // it scrolls with the page. A fixed #fullscreen (project/goals) takes no room in the page, so it goes after the
      // content laid over it instead, before the footer (#main-footer), and moves up with it. It's placed again once
      // the page has loaded, since the page's own stylesheet may be what fixes #fullscreen, and its content may not
      // all be there yet. It shows only with the map.
      var underMap = document.createElement('div');
      underMap.id = 'earthUnderMap';
      underMap.innerHTML = '<div id="earthSlidersUnder"></div>';
      var slidersUnder = underMap.firstChild;
      var placeUnderMap = function() {
        var after = fullscreen;
        if (getComputedStyle(fullscreen).position === 'fixed') {
          for (var next = fullscreen.nextElementSibling; next && next.id !== 'main-footer'; next = next.nextElementSibling) {
            if (next !== underMap) after = next;
          }
        }
        if (after.nextElementSibling !== underMap) after.insertAdjacentElement('afterend', underMap);
      };
      placeUnderMap();
      if (document.readyState !== 'complete') window.addEventListener('load', placeUnderMap);
      // The map's controls in its upper right stack top to bottom in tab order (base.css): the search filters' section
      // toggle (#filterFieldToggleHolder) with its menu while their bar is hidden (placeFilterToggle()), zoom in and
      // out, the close-X, then the scroll circle.
      var stackEarthControls = function() {
        var stack = earthDisplay.querySelector('.earth-zoom-controls');
        var close = document.getElementById('earthClose');
        if (!stack || !close) return;
        var zoom = stack.querySelector('.earth-control-zoom');
        if (zoom && zoom.nextElementSibling !== close) zoom.after(close);
        var scroll = document.getElementById('earthScrollButton');
        if (scroll && scroll.parentElement !== stack) stack.appendChild(scroll);
        placeFilterToggle();
      };
      restackEarthControls = stackEarthControls;
      waitForElm('#earthClose').then(stackEarthControls);
      waitForElm('#filterFieldToggleHolder').then(stackEarthControls);
      var syncUnderMap = function() {
        underMap.style.display = fullscreen.classList.contains('earthShown') ? '' : 'none';
        stackEarthControls();
      };
      new MutationObserver(syncUnderMap).observe(fullscreen, {attributes: true, attributeFilter: ['class']});
      syncUnderMap();
      waitForElm('#slider-on-map').then(function(slider) { slidersUnder.insertBefore(slider, slidersUnder.firstChild); });
      waitForElm('#slider-full').then(function(slider) { slidersUnder.appendChild(slider); });
      // #fullscreen gives up the height of a slider under the map (base.css), so the slider shows without scrolling
      if (typeof ResizeObserver === 'function') {
        new ResizeObserver(function() {
          var slidersHeight = slidersUnder.offsetHeight;
          fullscreen.style.setProperty('--earth-sliders-height', slidersHeight + 'px');
          fullscreen.classList.toggle('earthSlidersShown', slidersHeight > 0);
        }).observe(slidersUnder);
      }
    }
  }
}
// In #fullscreen, the lower left of the map has a dark bar (#earthControlsBar) holding a tune circle
// (#earthControlsToggle) and the date (#slider-toggle-wrap, nouislider.min.js) to its right, moved in once it's
// created. The tune circle opens and closes the lower-left panel, #beanPanel (toggleBeanPanel() below). While it's
// open, <html> has .earthControlsOpen, which a page can style by. The panel's own
// toggle over nullschool's "earth" button (.ef-map-toggle, earth-filters.js) is hidden here (base.css).
// A click on the date shows its picker in its place, in the wrap (.earthDateOpen on the bar and on <html>, which a page
// can use to raise #fullscreen above its content, as project/goals does).
// While the #beanPanel panel shows in the window (.earthFiltersOpen), the clock (#slider-toggle-btn, moved out
// of the wrap to #earthControlsIcons) takes the tune circle's place. It opens and closes the date's picker. While the
// panel doesn't show, closed, hidden or scrolled out of view (as under the map), the tune circle is back to open it.
function initEarthControls(earthDisplay) {
  if (document.getElementById('earthControls')) return;
  var controls = document.createElement('div');
  controls.id = 'earthControls';
  controls.innerHTML = '<div id="earthControlsBar" class="mapPill"><div id="earthControlsIcons">' +
    '<div id="earthControlsToggle" role="button" tabindex="0" title="Map controls" aria-label="Map controls" aria-expanded="false" aria-controls="beanPanel">' +
    '<i class="material-icons" aria-hidden="true">tune</i></div></div></div>';
  earthDisplay.appendChild(controls);
  var bar = document.getElementById('earthControlsBar');
  var icons = document.getElementById('earthControlsIcons');
  var toggle = document.getElementById('earthControlsToggle');
  var filtersInView = false; // #beanPanel showing in the window (IntersectionObserver below)
  // Closes the panel while it shows. Otherwise opens it, and scrolls to it when it's open out of view.
  toggle.addEventListener('click', function(e) {
    e.stopPropagation();
    var filtersDiv = document.getElementById('beanPanel');
    toggleBeanPanel(!(filtersInView && filtersDiv && !filtersDiv.classList.contains('ef-closed')));
  });
  toggle.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle.click(); }
  });
  waitForElm('#slider-toggle-wrap').then(function(wrap) {
    bar.appendChild(wrap);
    var clock = document.getElementById('slider-toggle-btn');
    if (clock) {
      icons.insertBefore(clock, toggle);
      // Outside the wrap now, so its clicks are passed on to the wrap, which opens or closes the picker
      clock.addEventListener('click', function(e) { e.stopPropagation(); wrap.click(); });
    }
    waitForElm('#beanPanel').then(function(filtersDiv) {
      var syncFiltersOpen = function() {
        bar.classList.toggle('earthFiltersOpen', filtersInView && !filtersDiv.classList.contains('ef-closed')); // ef-closed: earth-filters.js
      };
      new MutationObserver(syncFiltersOpen).observe(filtersDiv, {attributes: true, attributeFilter: ['class']});
      // In view of the window, which is also false while it's hidden (display: none)
      if (typeof IntersectionObserver === 'function') {
        new IntersectionObserver(function(entries) {
          filtersInView = entries[entries.length - 1].isIntersecting;
          syncFiltersOpen();
        }).observe(filtersDiv);
      } else {
        filtersInView = true;
      }
      syncFiltersOpen();
    });
    var syncDateOpen = function() {
      var open = wrap.classList.contains('earth-picker-open');
      bar.classList.toggle('earthDateOpen', open);
      document.documentElement.classList.toggle('earthDateOpen', open);
    };
    new MutationObserver(syncDateOpen).observe(wrap, {attributes: true, attributeFilter: ['class']});
    syncDateOpen();
  });
}
// In #fullscreen (project/goals, engine), the Earth iframe would take the mouse wheel for its globe, which stops the
// page scrolling. So it ignores the pointer (base.css) until it's clicked, and scrolling over it moves the page.
// A click (landing on #globalMapHolder beneath) hands it the pointer. Page scrolling comes back with the
// #earthScrollButton circle left of the zoom buttons and close-X, a click elsewhere on the page, or on its own EARTH_SCROLL_MS
// after the click, as its ring closes, or when the pointer leaves the globe. Clicks inside the globe go to nullschool's
// page, another site, so they can't be seen here.
var EARTH_SCROLL_MS = 8000;
// Where the user drags the globe can't be seen here, but the first click, which lands on #globalMapHolder, shows the place
// they went for. getEarthLatLonAtPoint() finds the place under that click, and later zooms and reloads center on it:
// applyEarthClickCenter() swaps it in for the lon,lat the map last loaded with (from).
var earthClickCenter = null; // {from: [lon, lat], to: [lon, lat]}
// Inverts nullschool's orthographic projection: rotate [-lon, -lat], scale is the globe's radius in pixels,
// centered in the frame. Returns [lon, lat], or null when the point is off the globe.
function getEarthLatLonAtPoint(frame, clientX, clientY) {
  var m = (frame.getAttribute('src') || '').match(/orthographic=(-?[\d.]+),(-?[\d.]+),([\d.]+)/);
  if (!m) return null;
  var rect = frame.getBoundingClientRect();
  var radius = +m[3];
  var x = (clientX - rect.left - rect.width / 2) / radius;
  var y = (rect.top + rect.height / 2 - clientY) / radius;
  var rho = Math.sqrt(x * x + y * y);
  if (!radius || rho > 1) return null;
  if (!rho) return [+m[1], +m[2]];
  var rad = Math.PI / 180;
  var lat0 = +m[2] * rad;
  var c = Math.asin(rho), sinC = Math.sin(c), cosC = Math.cos(c);
  var lat = Math.asin(cosC * Math.sin(lat0) + y * sinC * Math.cos(lat0) / rho) / rad;
  var lon = +m[1] + Math.atan2(x * sinC, rho * cosC * Math.cos(lat0) - y * sinC * Math.sin(lat0)) / rad;
  lon = ((lon + 540) % 360) - 180;
  return [+lon.toFixed(3), +lat.toFixed(3)];
}
// A url or #earth= hash still holding the lon,lat the map last loaded with gets the clicked place. Another place is kept.
function applyEarthClickCenter(earthUrl) {
  if (!earthClickCenter) return earthUrl;
  return earthUrl.replace(/orthographic=(-?[\d.]+),(-?[\d.]+)(?=,)/, function(all, lon, lat) {
    var from = earthClickCenter.from;
    if (Math.abs(lon - from[0]) > 0.01 || Math.abs(lat - from[1]) > 0.01) return all;
    return 'orthographic=' + earthClickCenter.to[0] + ',' + earthClickCenter.to[1];
  });
}
function setEarthClickCenter(frame, e) {
  var m = (frame.getAttribute('src') || '').match(/orthographic=(-?[\d.]+),(-?[\d.]+),/);
  var to = getEarthLatLonAtPoint(frame, e.clientX, e.clientY);
  if (!m || !to) return; // A click off the globe keeps the prior estimate
  earthClickCenter = {from: [+m[1], +m[2]], to: to};
  consoleLog("Earth map click estimate: " + to.join(","));
  fixEarthHashCenter();
}
// The #earth= page hash gets the clicked place too, so a page reload keeps it. Quiet, so the map doesn't reload now.
function fixEarthHashCenter() {
  var hash = (typeof getHash === 'function') ? getHash() : {};
  if (!hash.earth) return;
  var fixed = applyEarthClickCenter(hash.earth);
  if (fixed !== hash.earth) goHashQuiet({'earth': fixed});
}
// The zoom buttons and time slider write the #earth= hash from the lon,lat the map last loaded with
document.addEventListener('hashChangeEvent', fixEarthHashCenter, false);
var earthScrollTimer = null;
function setEarthScrollActive(holder, on) {
  holder.classList.toggle('earthScrollActive', on);
  var btn = document.getElementById('earthScrollButton');
  if (btn) {
    btn.hidden = !on;
    // Restart the countdown ring (base.css), which closes at the top as the time runs out
    btn.classList.remove('earthScrollRun');
    if (on) { void btn.offsetWidth; btn.classList.add('earthScrollRun'); }
  }
  clearTimeout(earthScrollTimer);
  if (on) earthScrollTimer = setTimeout(function() { setEarthScrollActive(holder, false); }, EARTH_SCROLL_MS);
}
// A note just under the first click, faded away after 2 seconds (#earthClickNote in base.css). It ignores the pointer,
// so the next click reaches the globe.
var earthClickNoteTimer = null;
function showEarthClickNote(e) {
  var note = document.getElementById('earthClickNote');
  if (!note) {
    note = document.createElement('div');
    note.id = 'earthClickNote';
    note.textContent = 'Click twice to interact';
    document.body.appendChild(note);
  }
  note.style.left = e.clientX + 'px';
  note.style.top = e.clientY + 'px';
  note.classList.add('earthClickNoteShow');
  clearTimeout(earthClickNoteTimer);
  earthClickNoteTimer = setTimeout(function() { note.classList.remove('earthClickNoteShow'); }, 2000);
}
// A page's content floating over the Earth map has the class .mapoverlay: project/goals' .goals-row, with its tabs, and
// each open set of page tabs (localsite/js/page-tabs.js, such as the talk circle's Weather, Voices and Locations).
// The click that hands the map the pointer (initEarthScrollCover(), "Click twice to interact") or starts its playback
// (the play button, .earthPlay) closes all of it (html.mapoverlayHidden, base.css) so the map can be seen and used, and a
// page can start with it closed (project/goals). The mini nav pill (#mininavpill) shows in its place: right of the map's
// controls bar (#earthControlsBar) while the map shows, else right of the bean (#beanLayer). It holds the tabs of one
// tab set (role="tablist") in the .mapoverlay content, other than #beanPanel's: the set shown last (data-shown-at,
// page-tabs.js), else the first, keeping the selected tab. A set of page tabs closed by its × stays in the pill, as just
// its expand icon (miniNavClosed(), html.mininavClosed). The expand icon, at the pill's left end, shows its first few tabs
// (MININAV_TABS) at first. A click on its lower right half or a swipe right shows all of them, or hides them again; a
// click on its upper left half or a swipe up brings the set back and the pill goes. Arrow keys on it do the same. A tab
// in the pill brings the set back on that tab.
// The pill starts with the current page's tab (pageTabName(), such as "Trade Flows"), which shows whenever #fullscreen
// does, with or without the set's tabs. It's marked current while the page's own background shows, and a click on it
// brings that back from another one: it closes the Earth map, and a page's background shown here from another page
// (data-staged-background, such as the Impact Map from profile/footprint/js/footprint-layout.js) goes on the
// fullscreen:current event.
var MININAV_TABS = 4;
var MININAV_SWIPE = 24; // px a swipe on the expand icon moves before it counts
var miniNavLevel = 'few'; // The pill's tabs: 'icon' (none), 'few' (MININAV_TABS) or 'all'
var miniNavClosedSet = null; // A .mapoverlay set closed by its ×, which the pill still holds
function miniNavClosed(overlay) {
  miniNavClosedSet = overlay || null;
  document.documentElement.classList.toggle('mininavClosed', !!miniNavClosedSet);
  if (miniNavClosedSet) { miniNavLevel = 'icon'; renderMiniNavPill(); }
}
window.miniNavClosed = miniNavClosed;
// Page tabs (js/page-tabs.js) for any page with #fullscreen, loaded when first asked for: loadPageTabs().then(function(PageTabs) {...})
function loadPageTabs() {
  if (window.PageTabs) return Promise.resolve(window.PageTabs);
  return new Promise(function(resolve) {
    loadScript(theroot + 'js/page-tabs.js', function() { resolve(window.PageTabs); });
    waitForVariable('PageTabs', function() { resolve(window.PageTabs); });
  });
}
// Minimizing content with tabs the pill shows puts them in the pill in place of a closed set's. Content whose tabs stay
// out of the pill (data-mininav="off") leaves the closed set there, so the pill keeps showing.
function setMapOverlayHidden(hidden) {
  if (hidden && !document.querySelector('.mapoverlay:not([hidden])')) return;
  if (hidden) {
    if (overlayTabList()) {
      miniNavClosed(null);
      miniNavLevel = 'few';
    }
    renderMiniNavPill();
  }
  document.documentElement.classList.toggle('mapoverlayHidden', hidden);
}
var miniNavPill = null;
var miniNavPillList = null; // The tablist the pill was drawn from
function homeMiniNavPill() {
  var pill = miniNavPill;
  if (!pill) return;
  var fullscreen = document.getElementById('fullscreen');
  var home = fullscreen && fullscreen.classList.contains('earthShown') && document.getElementById('earthControls') ||
    document.getElementById('beanLayer');
  if (!home) { waitForElm('#beanLayer').then(homeMiniNavPill); return; }
  if (pill.parentElement !== home) home.appendChild(pill);
}
document.addEventListener('click', function(e) {
  var play = e.target.closest && e.target.closest('#earthPlayPauseButton, .earthPlay');
  var fullscreen = document.getElementById('fullscreen');
  if (!play || !fullscreen || !fullscreen.classList.contains('earthShown')) return;
  var icon = play.querySelector('.play-pause-icon');
  if (icon && icon.textContent.trim() === 'play_arrow') setMapOverlayHidden(true); // Before the button's own handler makes it pause
}, true);
// A tab's own text, without the words in its child elements that a wide window adds (goals: "Quality Control" is Quality)
function miniNavLabel(tab) {
  var own = Array.prototype.filter.call(tab.childNodes, function(n) { return n.nodeType === 3; })
    .map(function(n) { return n.textContent; }).join('').trim();
  return own || tab.textContent.trim();
}
// The tabs the mini nav pill shows: of the set closed last, else of the .mapoverlay shown last, except one marked
// data-mininav="off", whose page brings its tabs back another way (project/goals: an icon in the upper left).
function miniNavTabList() {
  if (miniNavClosedSet && miniNavClosedSet.isConnected) return miniNavClosedSet.querySelector('[role="tablist"]');
  return overlayTabList();
}
function overlayTabList() {
  var shownAt = function(list) { return Number(list.closest('.mapoverlay').dataset.shownAt) || 0; };
  return Array.prototype.filter.call(document.querySelectorAll('.mapoverlay:not([hidden]) [role="tablist"]'), function(l) { return !l.closest('#beanPanel, [data-mininav="off"]'); })
    .sort(function(a, b) { return shownAt(b) - shownAt(a); })[0];
}
function renderMiniNavPill() {
  var pill = miniNavPill;
  if (!pill) {
    pill = miniNavPill = document.createElement('nav');
    pill.id = 'mininavpill';
    pill.className = 'mapPill';
    pill.setAttribute('aria-label', 'Sections');
    // The tune circle's panel closes as the pill is pressed, and the press goes on to the pill's button.
    pill.addEventListener('pointerdown', function() {
      if (document.documentElement.classList.contains('earthControlsOpen')) toggleBeanPanel(false);
    }, true);
  }
  var list = miniNavTabList();
  pill.setAttribute('aria-label', list && list.getAttribute('aria-label') || 'Sections');
  var tabs = list ? Array.prototype.filter.call(list.querySelectorAll('[role="tab"]'), function(t) { return !t.hidden; }) : [];
  var selected = tabs.filter(function(t) { return t.getAttribute('aria-selected') === 'true'; })[0];
  var shown = miniNavLevel === 'all' ? tabs : miniNavLevel === 'icon' ? [] : tabs.slice(0, MININAV_TABS);
  if (miniNavLevel === 'few' && selected && shown.indexOf(selected) < 0) shown[shown.length - 1] = selected;
  var current = pageTabName(), atHome = pageBackgroundShown();
  // Drawn again only when it changes, so a press or swipe on it isn't cut short by its buttons being replaced
  var drawn = JSON.stringify([miniNavLevel, tabs.length, shown.map(miniNavLabel), selected ? miniNavLabel(selected) : '', current, atHome]);
  if (pill.dataset.drawn === drawn && pill.firstChild && list === miniNavPillList) { homeMiniNavPill(); return; }
  pill.dataset.drawn = drawn;
  miniNavPillList = list;
  pill.innerHTML = '';
  if (current) {
    var home = document.createElement('button');
    home.type = 'button';
    home.className = 'mininav-current';
    home.textContent = current;
    home.title = atHome ? current + ': this page' : 'Back to ' + current;
    if (atHome) home.setAttribute('aria-current', 'page');
    home.addEventListener('click', closePageTabs);
    pill.appendChild(home);
  }
  pill.classList.toggle('mininav-has-set', !!list);
  if (list) pill.appendChild(miniNavExpand(selected || tabs[0], tabs.length));
  shown.forEach(function(tab) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mininav-tab';
    btn.textContent = miniNavLabel(tab);
    if (tab === selected) btn.setAttribute('aria-current', 'true');
    btn.addEventListener('click', function() { miniNavOpen(tab); });
    pill.appendChild(btn);
  });
  homeMiniNavPill();
}
// A short name for the page: the mini nav pill's first tab, and the page's name for Claude (voice-chat.js sends it as
// pageName). <meta name="page-tab" content="Trade Flows"> names it, else the browser title does, without the site's
// name before it (localsiteTitle, navigation.js: "Georgia.org - ") and only its first part (before " - ", " | " or ":").
// A long one keeps its first words up to PAGE_TAB_CHARS, at least one: "Import Dependency and Competitive Advantage" is
// "Import".
var PAGE_TAB_CHARS = 16;
function pageTabName() {
  var meta = document.querySelector('meta[name="page-tab"]');
  var name = meta && (meta.getAttribute('content') || '').trim();
  if (name) return name;
  var title = (document.title || '').trim();
  if (localsiteTitle && title.indexOf(localsiteTitle + ' - ') === 0) title = title.slice(localsiteTitle.length + 3);
  title = title.split(/\s+[-–—|]\s+|:\s/)[0].trim();
  if (title.length <= PAGE_TAB_CHARS) return title;
  var words = title.split(/\s+/), short = words[0];
  for (var i = 1; i < words.length && (short + ' ' + words[i]).length <= PAGE_TAB_CHARS; i++) short += ' ' + words[i];
  return short.replace(/\s+(and|or|of|the|for|to|in|&)$/i, '');
}
window.pageTabName = pageTabName;
// Whether #fullscreen shows the page's own background, not another page's (data-staged-background) or the Earth map,
// unless the Earth map is the page's own (data-earth-background on #fullscreen, as on engine).
function earthIsHome(fullscreen) { return !!fullscreen && fullscreen.hasAttribute('data-earth-background'); }
function pageBackgroundShown() {
  var fullscreen = document.getElementById('fullscreen');
  if (!fullscreen) return true;
  var earth = fullscreen.classList.contains('earthShown');
  return earth === earthIsHome(fullscreen) && !fullscreen.querySelector(':scope > [data-staged-background]');
}
// The current page's tab: back to the page's own background (see MININAV_TABS above), the Earth map opened again
// where it's the page's own.
function showPageBackground() {
  var fullscreen = document.getElementById('fullscreen');
  var earth = fullscreen && fullscreen.classList.contains('earthShown');
  if (earth && !earthIsHome(fullscreen)) {
    var close = document.getElementById('earthClose');
    if (close) close.click();
    setMapOverlayHidden(false); // The page's panels over it, closed while the map was in use, come back with it
  }
  else if (fullscreen && !earth && earthIsHome(fullscreen) && typeof goHash === 'function') goHash({ geoview: 'earth' });
  document.dispatchEvent(new CustomEvent('fullscreen:current'));
  setTimeout(renderMiniNavPill, 0);
}
// The current page's tab shows only while a page tab set (#infoTabs) is open over #fullscreen (html.pagetabsOpen,
// base.css), and closes it as its × does (.pagetabs-close, page-tabs.js), back on the page's own background.
function closePageTabs() {
  Array.prototype.forEach.call(document.querySelectorAll('.pagetabs:not([hidden]) .pagetabs-close'), function(close) { close.click(); });
  showPageBackground();
}
// The set back on this tab (a closed set opens on it), and the pill gone.
function miniNavOpen(tab) {
  var overlay = tab && tab.closest('.mapoverlay');
  var closed = overlay && overlay.hidden;
  miniNavClosed(null);
  setMapOverlayHidden(false);
  if (tab && (closed || tab.getAttribute('aria-selected') !== 'true')) tab.click();
}
function miniNavShow(level) {
  miniNavLevel = level;
  renderMiniNavPill();
  var expand = miniNavPill && miniNavPill.querySelector('.mininav-expand');
  if (expand) expand.focus({ preventScroll: true });
}
// The expand icon, a right angle with one arrow up and one right (its corner low and left so the whole shape is
// centered), has a half for each: a click on its upper left half brings the set back on its selected tab, as a swipe
// up does, and a click on its lower right half shows all the tabs (or hides them), as a swipe right does. A swipe
// starting anywhere on it goes by its direction, not the half it starts on: up opens, right shows all, left none.
var MININAV_EXPAND_ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 4.5v12h12"/>' +
  '<path d="M4.5 7.5l3-3 3 3"/><path d="M16.5 13.5l3 3-3 3"/></svg>';
function miniNavExpand(tab, count) {
  var expand = document.createElement('button');
  expand.type = 'button';
  expand.className = 'mininav-expand';
  expand.title = 'Upper left or swipe up to open | Lower right or swipe right for all tabs';
  expand.setAttribute('aria-label', 'Tabs: arrow up to open, arrow right for all, arrow left for none');
  expand.setAttribute('aria-expanded', String(miniNavLevel !== 'icon'));
  expand.innerHTML = '<span class="mininav-half mininav-half-up" aria-hidden="true"></span>' +
    '<span class="mininav-half mininav-half-right" aria-hidden="true"></span>' + MININAV_EXPAND_ICON;
  var start = null, swiped = false;
  expand.addEventListener('pointerdown', function(e) {
    start = { x: e.clientX, y: e.clientY };
    swiped = false;
    if (expand.setPointerCapture) expand.setPointerCapture(e.pointerId);
  });
  expand.addEventListener('pointerup', function(e) {
    if (!start) return;
    var dx = e.clientX - start.x, dy = e.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < MININAV_SWIPE) return;
    swiped = true;
    if (-dy > Math.abs(dx)) miniNavOpen(tab);
    else if (Math.abs(dx) > Math.abs(dy)) miniNavShow(dx > 0 ? 'all' : 'icon');
  });
  expand.addEventListener('pointercancel', function() { start = null; });
  expand.addEventListener('click', function(e) {
    if (swiped) { swiped = false; return; }
    // The diagonal from its upper right corner to its lower left splits the halves. A click from the keyboard
    // (Enter or Space, no pointer) is the lower right half's.
    var r = expand.getBoundingClientRect();
    var upper = e.detail > 0 && r.width && r.height &&
      (e.clientX - r.left) / r.width + (e.clientY - r.top) / r.height < 1;
    if (upper) miniNavOpen(tab);
    else miniNavShow(miniNavLevel === 'icon' && count ? 'all' : 'icon');
  });
  expand.addEventListener('keydown', function(e) {
    var level = { ArrowRight: 'all', ArrowLeft: 'icon' }[e.key];
    if (level) { e.preventDefault(); miniNavShow(level); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); miniNavOpen(tab); }
  });
  return expand;
}
function initEarthScrollCover(holder) {
  if (!holder || holder.classList.contains('earthScrollCover')) return;
  holder.classList.add('earthScrollCover');
  holder.title = 'Click to use the globe. Until then, scrolling moves the page.';
  holder.addEventListener('click', function(e) {
    var frame = holder.querySelector('iframe');
    if (!holder.classList.contains('earthScrollActive')) {
      if (frame) setEarthClickCenter(frame, e);
      showEarthClickNote(e);
      setMapOverlayHidden(true);
    }
    setEarthScrollActive(holder, true);
  });
  // The parent page sees the pointer leave the iframe (mouseout on the iframe element), which gives scrolling back.
  // Moving onto the buttons over the map, such as #earthScrollButton, isn't leaving, so they stay.
  var earthDisplay = holder.closest('#mainEarthDisplay') || holder.parentElement;
  earthDisplay.addEventListener('mouseout', function(e) {
    if (!holder.classList.contains('earthScrollActive')) return;
    if (e.relatedTarget && earthDisplay.contains(e.relatedTarget)) return;
    setEarthScrollActive(holder, false);
  });
  document.addEventListener('click', function(e) {
    if (holder.classList.contains('earthScrollActive') && !holder.contains(e.target)) setEarthScrollActive(holder, false);
  });
  // createEarthZoomControls() in nouislider.min.js adds #earthClose when the map first opens
  waitForElm('#earthClose').then(function(close) {
    if (document.getElementById('earthScrollButton')) return;
    var btn = document.createElement('div');
    btn.id = 'earthScrollButton';
    btn.className = 'earthCircleIcons';
    btn.setAttribute('role', 'button');
    btn.setAttribute('tabindex', '0');
    btn.title = 'Scroll the page again';
    btn.setAttribute('aria-label', 'Scroll the page again');
    btn.style.setProperty('--earth-scroll-ms', EARTH_SCROLL_MS + 'ms');
    // Countdown ring: one arc that starts at the top and runs clockwise, closing the circle when EARTH_SCROLL_MS has passed
    btn.innerHTML = '<i class="material-icons" aria-hidden="true">swap_vert</i>' +
      '<svg class="earthScrollRing" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" pathLength="100" transform="rotate(-90 20 20)"/></svg>';
    var active = holder.classList.contains('earthScrollActive');
    btn.hidden = !active;
    if (active) btn.classList.add('earthScrollRun');
    btn.addEventListener('click', function(e) { e.stopPropagation(); setEarthScrollActive(holder, false); });
    btn.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); btn.click(); }
    });
    var stack = close.closest('.earth-zoom-controls'); // Already stacked by stackEarthControls(), where it goes after the zoom buttons
    if (stack) stack.appendChild(btn);
    else close.parentNode.insertBefore(btn, close.nextSibling);
  });
}
function showGlobalMap(globalMap) { // Used by community/index.html, green-sah
  // If a page manages its own #mainframe outside #mainEarthDisplay, don't create a duplicate.
  var existingFrame = document.getElementById('mainframe');
  if (existingFrame && !$('#mainEarthDisplay').find('#mainframe').length) {
    return;
  }
  placeEarthDisplay(); // Before the iframe loads, since moving an iframe reloads it

  $("#mainEarthDisplay").show();

  if (!existingFrame) {
    // Two steps prevent loading error
    $("#globalMapHolder").html('<iframe src="" class="iframe" name="mainframe" id="mainframe"></iframe><div id="mapText" style="padding-left:20px"></div>');
  }

  var _hashForMap = (typeof getHash === 'function') ? getHash() : {};
  if (_hashForMap.earth) {
    loadIframe("mainframe", getEarthIframeBaseUrl() + '#' + _hashForMap.earth);
  } else if (_hashForMap['']) {
    loadIframe("mainframe", getEarthIframeBaseUrl() + '#' + _hashForMap['']);
  } else {
    loadIframe("mainframe", globalMap.replace(/^https?:\/\/earth\.nullschool\.net\/[^?#]*/, getEarthIframeBaseUrl()));
  }
  showEarthFilters();

  includeCSS3(theroot + 'css/nouislider.min.css', '');
  if (typeof window.setupGlobalMapSlider === 'function') {
    window.setupGlobalMapSlider(globalMap);
  } else {
    loadScript(theroot + 'js/nouislider.min.js', function() {
      waitForVariable('setupGlobalMapSlider', function() {
        window.setupGlobalMapSlider(globalMap);
      });
    });
  }
  // Chem Currents NO2 - Since Wind makes NO2 clouds hard to see
  //loadIframe("mainframe","https://earth.nullschool.net/#current/chem/surface/currents/overlay=no2/orthographic=-115.84,31.09,1037");
}
// #beanPanel: the lower-left panel, opened and closed by the tune circle on the Earth map, or by the bean in the lower
// left of a page with #fullscreen.fullscreen-fixed (initBeanToggle() below). It holds the earth.nullschool.net menu
// filters (earth-filters.js), with room for more controls. Each filter change loads the map and updates the #earth= page
// hash. Opened from the bean (project/care, project/goals), the panel is in the bean's layer (#beanLayer), over the page,
// and on a page without the map its first change brings the Earth map into #fullscreen (showEarth()).
// #beanPanel is after #mainEarthDisplay rather than inside it, since the controls in the map's lower right are placed from the bottom of #mainEarthDisplay.
// While it's open over the page, <html> has .beanPanelOpen, so the talk circle (engine/js/talk-circle.js) moves to its right
// position, clear of it.
var mainEarthFilters = null;
function toggleBeanPanel(open) {
  var toggle = document.getElementById('earthControlsToggle');
  if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  var bean = document.getElementById('beanToggle');
  if (bean) bean.setAttribute('aria-expanded', open ? 'true' : 'false');
  document.documentElement.classList.toggle('earthControlsOpen', open);
  if (open && !mainEarthFilters) {
    showEarthFilters(function() { toggleBeanPanel(true); });
    return;
  }
  if (!mainEarthFilters || typeof mainEarthFilters.setMapPanelOpen !== 'function') return;
  // While the Earth map is closed (engine, after its close-X), the panel opens over the page in the bean's layer, as on a
  // page without the map, and goes back over the map when opened with the map showing (its tune circle).
  var filtersDiv = document.getElementById('beanPanel');
  var mapDisplay = document.getElementById('mainEarthDisplay');
  var mapShown = !!document.getElementById('mainframe') && !!mapDisplay && mapDisplay.style.display !== 'none' &&
    mapDisplay.getClientRects().length > 0;
  var panelHome = mapShown ? mapDisplay : document.getElementById('beanLayer');
  if (open && panelHome && typeof mainEarthFilters.setMapContainer === 'function') {
    mainEarthFilters.setMapContainer(panelHome);
    if (filtersDiv && panelHome.id === 'beanLayer') filtersDiv.style.display = ''; // Hidden with the map (showEarthFilters())
  }
  if (open && !mapShown && mainEarthFilters.place !== 'over') {
    mainEarthFilters.setMapPanelPlace('over'); // Before the map, in the lower left, rather than under the map
  }
  mainEarthFilters.setMapPanelOpen(open);
  // Opened from the bean, the panel is over the map by the bean, already in view, so the page doesn't scroll.
  if (open && filtersDiv && filtersDiv.getClientRects().length && !filtersDiv.closest('#beanLayer')) {
    filtersDiv.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  }
}
// The bean: a button in the lower left of a page's #fullscreen that opens and closes #beanPanel, as the tune circle does
// on the Earth map, with the mini nav pill to its right. It's in its own layer (#beanLayer, base.css), where the panel it
// opens goes too, so the page's content (project/goals: its tabs) doesn't cover them: over the window for a
// #fullscreen.fullscreen-fixed (project/care, project/goals), else in #fullscreen, over its lower left (engine,
// profile/footprint, profile/trade/advantage). It hides while the panel is open (closed with the close-X beside the
// panel's three dots, earth-filters.js), and steps aside for the map's own controls (#earthControls), where the pill goes.
// A globe: Font Awesome 4's fa-globe (4.4.0, the glyph for fa fa-globe in its font; font SIL OFL 1.1,
// https://fontawesome.com/v4/license/), inlined so no Font Awesome stylesheet or font loads for it. The font draws
// with y up, so the path is flipped; the viewBox is the glyph's 1536-unit square. Drawn in currentColor, the bean's.
var BEAN_ICON = '<svg class="fa-globe" viewBox="0 -1408 1536 1536" width="20" height="20" fill="currentColor" aria-hidden="true"><path transform="scale(1 -1)" d="M768 1408q209 0 385.5 -103t279.5 -279.5t103 -385.5t-103 -385.5t-279.5 -279.5t-385.5 -103t-385.5 103t-279.5 279.5t-103 385.5t103 385.5t279.5 279.5t385.5 103zM1042 887q-2 -1 -9.5 -9.5t-13.5 -9.5q2 0 4.5 5t5 11t3.5 7q6 7 22 15q14 6 52 12q34 8 51 -11 q-2 2 9.5 13t14.5 12q3 2 15 4.5t15 7.5l2 22q-12 -1 -17.5 7t-6.5 21q0 -2 -6 -8q0 7 -4.5 8t-11.5 -1t-9 -1q-10 3 -15 7.5t-8 16.5t-4 15q-2 5 -9.5 10.5t-9.5 10.5q-1 2 -2.5 5.5t-3 6.5t-4 5.5t-5.5 2.5t-7 -5t-7.5 -10t-4.5 -5q-3 2 -6 1.5t-4.5 -1t-4.5 -3t-5 -3.5 q-3 -2 -8.5 -3t-8.5 -2q15 5 -1 11q-10 4 -16 3q9 4 7.5 12t-8.5 14h5q-1 4 -8.5 8.5t-17.5 8.5t-13 6q-8 5 -34 9.5t-33 0.5q-5 -6 -4.5 -10.5t4 -14t3.5 -12.5q1 -6 -5.5 -13t-6.5 -12q0 -7 14 -15.5t10 -21.5q-3 -8 -16 -16t-16 -12q-5 -8 -1.5 -18.5t10.5 -16.5 q2 -2 1.5 -4t-3.5 -4.5t-5.5 -4t-6.5 -3.5l-3 -2q-11 -5 -20.5 6t-13.5 26q-7 25 -16 30q-23 8 -29 -1q-5 13 -41 26q-25 9 -58 4q6 1 0 15q-7 15 -19 12q3 6 4 17.5t1 13.5q3 13 12 23q1 1 7 8.5t9.5 13.5t0.5 6q35 -4 50 11q5 5 11.5 17t10.5 17q9 6 14 5.5t14.5 -5.5 t14.5 -5q14 -1 15.5 11t-7.5 20q12 -1 3 17q-5 7 -8 9q-12 4 -27 -5q-8 -4 2 -8q-1 1 -9.5 -10.5t-16.5 -17.5t-16 5q-1 1 -5.5 13.5t-9.5 13.5q-8 0 -16 -15q3 8 -11 15t-24 8q19 12 -8 27q-7 4 -20.5 5t-19.5 -4q-5 -7 -5.5 -11.5t5 -8t10.5 -5.5t11.5 -4t8.5 -3 q14 -10 8 -14q-2 -1 -8.5 -3.5t-11.5 -4.5t-6 -4q-3 -4 0 -14t-2 -14q-5 5 -9 17.5t-7 16.5q7 -9 -25 -6l-10 1q-4 0 -16 -2t-20.5 -1t-13.5 8q-4 8 0 20q1 4 4 2q-4 3 -11 9.5t-10 8.5q-46 -15 -94 -41q6 -1 12 1q5 2 13 6.5t10 5.5q34 14 42 7l5 5q14 -16 20 -25 q-7 4 -30 1q-20 -6 -22 -12q7 -12 5 -18q-4 3 -11.5 10t-14.5 11t-15 5q-16 0 -22 -1q-146 -80 -235 -222q7 -7 12 -8q4 -1 5 -9t2.5 -11t11.5 3q9 -8 3 -19q1 1 44 -27q19 -17 21 -21q3 -11 -10 -18q-1 2 -9 9t-9 4q-3 -5 0.5 -18.5t10.5 -12.5q-7 0 -9.5 -16t-2.5 -35.5 t-1 -23.5l2 -1q-3 -12 5.5 -34.5t21.5 -19.5q-13 -3 20 -43q6 -8 8 -9q3 -2 12 -7.5t15 -10t10 -10.5q4 -5 10 -22.5t14 -23.5q-2 -6 9.5 -20t10.5 -23q-1 0 -2.5 -1t-2.5 -1q3 -7 15.5 -14t15.5 -13q1 -3 2 -10t3 -11t8 -2q2 20 -24 62q-15 25 -17 29q-3 5 -5.5 15.5 t-4.5 14.5q2 0 6 -1.5t8.5 -3.5t7.5 -4t2 -3q-3 -7 2 -17.5t12 -18.5t17 -19t12 -13q6 -6 14 -19.5t0 -13.5q9 0 20 -10t17 -20q5 -8 8 -26t5 -24q2 -7 8.5 -13.5t12.5 -9.5l16 -8t13 -7q5 -2 18.5 -10.5t21.5 -11.5q10 -4 16 -4t14.5 2.5t13.5 3.5q15 2 29 -15t21 -21 q36 -19 55 -11q-2 -1 0.5 -7.5t8 -15.5t9 -14.5t5.5 -8.5q5 -6 18 -15t18 -15q6 4 7 9q-3 -8 7 -20t18 -10q14 3 14 32q-31 -15 -49 18q0 1 -2.5 5.5t-4 8.5t-2.5 8.5t0 7.5t5 3q9 0 10 3.5t-2 12.5t-4 13q-1 8 -11 20t-12 15q-5 -9 -16 -8t-16 9q0 -1 -1.5 -5.5t-1.5 -6.5 q-13 0 -15 1q1 3 2.5 17.5t3.5 22.5q1 4 5.5 12t7.5 14.5t4 12.5t-4.5 9.5t-17.5 2.5q-19 -1 -26 -20q-1 -3 -3 -10.5t-5 -11.5t-9 -7q-7 -3 -24 -2t-24 5q-13 8 -22.5 29t-9.5 37q0 10 2.5 26.5t3 25t-5.5 24.5q3 2 9 9.5t10 10.5q2 1 4.5 1.5t4.5 0t4 1.5t3 6q-1 1 -4 3 q-3 3 -4 3q7 -3 28.5 1.5t27.5 -1.5q15 -11 22 2q0 1 -2.5 9.5t-0.5 13.5q5 -27 29 -9q3 -3 15.5 -5t17.5 -5q3 -2 7 -5.5t5.5 -4.5t5 0.5t8.5 6.5q10 -14 12 -24q11 -40 19 -44q7 -3 11 -2t4.5 9.5t0 14t-1.5 12.5l-1 8v18l-1 8q-15 3 -18.5 12t1.5 18.5t15 18.5q1 1 8 3.5 t15.5 6.5t12.5 8q21 19 15 35q7 0 11 9q-1 0 -5 3t-7.5 5t-4.5 2q9 5 2 16q5 3 7.5 11t7.5 10q9 -12 21 -2q7 8 1 16q5 7 20.5 10.5t18.5 9.5q7 -2 8 2t1 12t3 12q4 5 15 9t13 5l17 11q3 4 0 4q18 -2 31 11q10 11 -6 20q3 6 -3 9.5t-15 5.5q3 1 11.5 0.5t10.5 1.5 q15 10 -7 16q-17 5 -43 -12zM879 10q206 36 351 189q-3 3 -12.5 4.5t-12.5 3.5q-18 7 -24 8q1 7 -2.5 13t-8 9t-12.5 8t-11 7q-2 2 -7 6t-7 5.5t-7.5 4.5t-8.5 2t-10 -1l-3 -1q-3 -1 -5.5 -2.5t-5.5 -3t-4 -3t0 -2.5q-21 17 -36 22q-5 1 -11 5.5t-10.5 7t-10 1.5t-11.5 -7 q-5 -5 -6 -15t-2 -13q-7 5 0 17.5t2 18.5q-3 6 -10.5 4.5t-12 -4.5t-11.5 -8.5t-9 -6.5t-8.5 -5.5t-8.5 -7.5q-3 -4 -6 -12t-5 -11q-2 4 -11.5 6.5t-9.5 5.5q2 -10 4 -35t5 -38q7 -31 -12 -48q-27 -25 -29 -40q-4 -22 12 -26q0 -7 -8 -20.5t-7 -21.5q0 -6 2 -16z"/></svg>';
function initBeanToggle() {
  waitForElm('#fullscreen').then(function() {
    var fullscreen = document.getElementById('fullscreen');
    if (!fullscreen || document.getElementById('beanToggle')) return;
    var bean = document.createElement('button');
    bean.type = 'button';
    bean.id = 'beanToggle';
    bean.title = 'Controls';
    bean.setAttribute('aria-label', 'Controls');
    bean.setAttribute('aria-expanded', 'false');
    bean.setAttribute('aria-controls', 'beanPanel');
    bean.innerHTML = BEAN_ICON;
    bean.addEventListener('click', function(e) {
      e.stopPropagation();
      var panel = document.getElementById('beanPanel');
      toggleBeanPanel(!(panel && !panel.classList.contains('ef-closed') && panel.getClientRects().length));
    });
    var layer = document.createElement('div');
    layer.id = 'beanLayer';
    layer.appendChild(bean);
    (fullscreen.classList.contains('fullscreen-fixed') ? document.body : fullscreen).appendChild(layer);
    // The pill, with the current page's tab, from the start, and again as the browser title gets the site's name
    renderMiniNavPill();
    var title = document.querySelector('head > title');
    if (title) new MutationObserver(function() { renderMiniNavPill(); }).observe(title, { childList: true, characterData: true, subtree: true });
  });
}
function syncBeanPanelOpen() {
  var panel = document.getElementById('beanPanel');
  var open = !!panel && panel.classList.contains('ef-over') && !panel.classList.contains('ef-closed') && panel.getClientRects().length > 0;
  document.documentElement.classList.toggle('beanPanelOpen', open);
}
function showEarthFilters(ready) {
  includeCSS3(theroot + 'css/earth-filters.css', '');
  loadScript(theroot + 'js/earth-filters.js', function() {
    waitForVariable('EarthFilters', function() {
      // From the bean, the panel goes in its layer (#beanLayer, initBeanToggle()), over the page and the map
      var earthDisplay = ready && document.getElementById('beanLayer') || document.getElementById('mainEarthDisplay');
      if (!earthDisplay) return;
      var filtersDiv = document.getElementById('beanPanel');
      if (!filtersDiv) {
        filtersDiv = document.createElement('div');
        filtersDiv.id = 'beanPanel';
        filtersDiv.style.padding = '0 16px 16px'; // Same as in info/template-main.html
        // After the 3-day #slider-full when it's already under the map
        (document.getElementById('slider-full') || earthDisplay).insertAdjacentElement('afterend', filtersDiv);
      }
      if (mainEarthFilters) {
        mainEarthFilters.setHash(getEarthFiltersHash());
        if (ready) ready();
        return;
      }
      // With the map in #fullscreen, the panel's place under the map is below the time sliders, in #earthUnderMap
      // (placeEarthDisplay()). Moved before EarthFilters.create(), which marks where "Under Map" puts it.
      var underMap = document.getElementById('earthUnderMap');
      if (underMap) underMap.appendChild(filtersDiv);
      // Under the map, show and hide with it, since several places in navigation.js and nouislider.min.js hide the map.
      // Not while it's in the bean's layer, over the page with the map closed (toggleBeanPanel()).
      var syncFiltersDisplay = function() {
        filtersDiv.style.display = earthDisplay.style.display === 'none' && !filtersDiv.closest('#beanLayer') ? 'none' : '';
      };
      new MutationObserver(syncFiltersDisplay).observe(earthDisplay, {attributes: true, attributeFilter: ['style']});
      syncFiltersDisplay();
      mainEarthFilters = EarthFilters.create(filtersDiv, {
        hash: getEarthFiltersHash(),
        mapContainer: earthDisplay, // Adds the Under map / Over map setting and the clear button over nullschool's "earth" button
        storagePrefix: 'mainEarthFilters',
        onChange: function(earthHash, filters) {
          if (typeof window.stopEarthSliderPlayback === 'function') window.stopEarthSliderPlayback();
          var mapDisplay = document.getElementById('mainEarthDisplay');
          var mapHidden = !document.getElementById('mainframe') || !mapDisplay || mapDisplay.style.display === 'none';
          if (mapHidden && typeof showEarth === 'function') {
            updateHash({'sidetab': '', 'geoview': 'earth', 'earth': earthHash}); // Read by showGlobalMap() for the map's view
            showEarth("show"); // Before the map opens, or after it's closed: the map comes in with this choice, as .showEarth opens it
            return;
          }
          loadIframe("mainframe", filters.getUrl()); // getUrl() has the language folder, such as https://earth.nullschool.net/es/
          goHash({'earth': earthHash});
        }
      });
      new MutationObserver(syncBeanPanelOpen).observe(filtersDiv, {attributes: true, attributeFilter: ['class', 'style']});
      new MutationObserver(syncBeanPanelOpen).observe(earthDisplay, {attributes: true, attributeFilter: ['style']});
      syncBeanPanelOpen();
      if (ready) ready();
      // The time slider and zoom buttons change the #earth= hash
      document.addEventListener('hashChangeEvent', function() {
        mainEarthFilters.setHash(getEarthFiltersHash());
      }, false);
    });
  });
}
function getEarthFiltersHash() {
  var hash = (typeof getHash === 'function') ? getHash() : {};
  var iframeSrc = $('#mainEarthDisplay #mainframe').attr('src') || '';
  return hash.earth || hash[''] || iframeSrc.split('#')[1] || '';
}
// The map's current address before the ? or #, so a language folder such as https://earth.nullschool.net/es/ is kept.
// Before the map loads, the folder saved by the earth filters (localsite/js/earth-filters.js) is used.
function getEarthIframeBaseUrl() {
  var iframe = document.getElementById('mainframe');
  var iframeSrc = (iframe && iframe.getAttribute('src')) || '';
  var baseMatch = iframeSrc.match(/^https?:\/\/earth\.nullschool\.net\/[^?#]*/);
  if (baseMatch) return baseMatch[0];
  var savedFolder = '';
  try {
    savedFolder = localStorage.getItem('earthLanguageFolder') || '';
  } catch (e) {}
  return 'https://earth.nullschool.net/' + (/^[\w-]+\/$/.test(savedFolder) ? savedFolder : '');
}
// true: a nullschool time or place change only swaps the iframe's #hash (no reload). false: the iframe reloads for each change.
// Stays false: hash changes are ignored by the iframe, so nullschool only shows a new time or place when it reloads.
var earthIframeHashOnly = false;
function loadIframe(iframeName, url) {
  // If the id is on the page twice, update the visible iframe. $('#id') would only return the first.
  var $iframes = $('[id="' + iframeName + '"]');
  var $iframe = $iframes.filter(':visible').first();
  if (!$iframe.length) $iframe = $iframes.first();
  if (!$iframe.length) return true;
  // nullschool measures its frame once as it starts, and later resizes keep the globe where that size put it. A map started
  // in a frame with no width or height (hidden while the page loads) shows a quarter globe in the upper left, so the
  // address waits until the frame has a size. The latest address waiting is the one loaded.
  if (url.indexOf('earth.nullschool.net') >= 0 && typeof ResizeObserver === 'function') {
    var frame = $iframe[0];
    var frameRect = frame.getBoundingClientRect();
    if (!frameRect.width || !frameRect.height) {
      frame.dataset.pendingSrc = url;
      if (!frame.earthSizeObserver) {
        consoleLog("loadIframe: the Earth map waits for its frame to have a size");
        frame.earthSizeObserver = new ResizeObserver(function() {
          var rect = frame.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          frame.earthSizeObserver.disconnect();
          frame.earthSizeObserver = null;
          var pendingSrc = frame.dataset.pendingSrc;
          delete frame.dataset.pendingSrc;
          if (pendingSrc) loadIframe(iframeName, pendingSrc);
        });
        frame.earthSizeObserver.observe(frame);
      }
      return false;
    }
    delete frame.dataset.pendingSrc; // A frame with a size loads now, replacing any address still waiting
  }
  if (url.indexOf('earth.nullschool.net') >= 0) url = applyEarthClickCenter(url);
  var priorSrc = $iframe.attr('src') || '';
  var isEarthChange = url.indexOf('earth.nullschool.net') >= 0 && priorSrc.indexOf('earth.nullschool.net') >= 0;
  // A different folder, such as the language folder in https://earth.nullschool.net/es/, needs a full load
  var isSameEarthPath = isEarthChange && priorSrc.split(/[?#]/)[0] === url.split(/[?#]/)[0];
  if (isSameEarthPath && (priorSrc.split('#')[1] || '') === (url.split('#')[1] || '')) return false; // Already showing this time and place
  var swappedHash = false;
  if (isSameEarthPath && earthIframeHashOnly && $iframe[0].contentWindow) {
    try {
      // The parent page may navigate a cross-origin iframe. Keeping the iframe's own address before the # makes this a #hash change,
      // and replace() keeps each step out of the Back history.
      url = priorSrc.split('#')[0] + '#' + (url.split('#')[1] || '');
      $iframe[0].contentWindow.location.replace(url);
      swappedHash = true;
    } catch (e) {
      consoleLog("loadIframe #hash swap failed, reloading the map instead: " + e.message);
    }
  }
  if (isEarthChange && !swappedHash) {
    // Reload fallback: a new query value before the # makes the iframe load the url. The language folder before the ? is kept.
    url = url.replace(/^(https?:\/\/earth\.nullschool\.net\/[^?#]*)[^#]*/, '$1?reload=' + Date.now());
  }
  $iframe.attr('src', url); // After a #hash swap this matches the iframe's address, so it doesn't navigate again
  $("#mainEarthDisplay #mainbucket").show();
  $(".earth-zoom-controls").show();
  return false;
}


function waitForSubObject(theObject, theSubObject, callback) { // To confirm: Declare object using var since let will not be detected.
  var interval = setInterval(function() {
    if (window[theObject]) {
      console.log('waitForSubObject. theObject: ' + theObject + '. Waiting for theSubObject: ' + theSubObject);
      if (theSubObject in window[theObject] && Object.keys(window[theObject][theSubObject]).length > 0) {
        //consoleLog("layers count " + );

        //if (window[theObject].layers["bioeconomy"].section) {

          clearInterval(interval);
          consoleLog('waitForSubObject found ' + theObject + '.' + theSubObject);
          callback();
          return;
        //}
      }
    }
    //consoleLog('waitForSubObject ' + theObject + '.' + theSubObject);
  }, 300);
}

// To Do, add object
if(typeof waitingForVarSince == 'undefined') {
  var waitingForVarSince = {};
}
function waitForVariable(variable, callback) { // Declare variable using var since "let" will not be detected.
  var interval = setInterval(function() {
    if(!waitingForVarSince[variable]) {
      waitingForVarSince[variable] = Date.now();
    }
    if (Date.now() - waitingForVarSince[variable] > 20000) { // 20 seconds
      clearInterval(interval);
      consoleLog('waitForVariable "' + variable + '" exceeded 20 seconds. ' + (Date.now() - waitingForVarSince[variable])/1000);
      return;
    }
    if (window[variable]) {
      waitingForVarSince[variable] = null;
      clearInterval(interval);
      consoleLog('waitForVariable found: ' + variable);
      callback();
      return;
    }
    consoleLog('waitForVariable "' + variable + '" since ' + waitingForVarSince[variable]);
  }, 100);
}

// TO DO: Optimize by checking just the nodes in the mutations
// https://stackoverflow.com/questions/5525071/how-to-wait-until-an-element-exists
function isSimpleClassSelector(selector) {
  return (selector || "").match(/^\.[^\s>+~#.:[\],]+$/) !== null;
}

function isSimpleIdSelector(selector) {
  return (selector || "").startsWith('#') && (selector || "").match(/^[#][^\s>+~.:[\],]+$/) !== null;
}

function waitForElmLookup(selector) {
    const rawSelector = `${selector || ''}`.trim();
    if (!rawSelector) return null;
    if (isSimpleClassSelector(rawSelector)) {
        return document.getElementsByClassName(rawSelector.slice(1))[0] || null;
    }
    if (isSimpleIdSelector(rawSelector)) {
        return document.getElementById(rawSelector.slice(1));
    }
    try {
        return document.querySelector(rawSelector);
    } catch (error) {
        const id = rawSelector.startsWith('#') ? rawSelector.slice(1) : rawSelector;
        return document.getElementById(id);
    }
}

function waitForElm(selector) {
    const existingElement = waitForElmLookup(selector);
    if (existingElement) {
        return Promise.resolve(existingElement);
    }
    return new Promise(resolve => {
        if (document.body) {
          waitForElmKickoff(selector,resolve);
        } else {
          // Wait for body to be available, but not stylesheets, images. Prevents error when body not yet available: TypeError: Failed to execute 'observe' on 'MutationObserver': parameter 1 is not of type 'Node'.
          document.addEventListener("DOMContentLoaded", function(event) {
            waitForElmKickoff(selector,resolve);
          });
        }
    });
}

function onElmReady(selector, callback) {
  const existingElement = waitForElmLookup(selector);
  if (existingElement) {
    callback(existingElement);
    return;
  }
  waitForElm(selector).then(callback);
}
function waitForElmKickoff(selector, resolve) {
  //consoleLog("waitForElm waiting for " + selector);
  const observer = new MutationObserver(mutations => {
      const foundElement = waitForElmLookup(selector);
      if (foundElement) {
          resolve(foundElement);
          observer.disconnect();
      }
  });

  observer.observe(document.body, {
      childList: true, //This is a must have for the observer with subtree
      subtree: true //Set to true if changes must also be observed in descendants.
  });
}

// Like waitForElm but waits for the element to have non-zero dimensions (layout complete).
// Uses ResizeObserver to detect when the browser finishes layout for the element.
function waitForLayout(elm) {
  return new Promise(function(resolve) {
    if (elm.offsetWidth > 0) {
      consoleLog("waitForLayout: element already has width " + elm.offsetWidth);
      return resolve(elm);
    }
    consoleLog("waitForLayout: waiting for element to get dimensions");
    var observer = new ResizeObserver(function(entries) {
      if (elm.offsetWidth > 0) {
        observer.disconnect();
        consoleLog("waitForLayout: element now has width " + elm.offsetWidth);
        resolve(elm);
      }
    });
    observer.observe(elm);
  });
}

function loadText(pagePath, divID, target) { // For html and yaml
  const theDivID = (divID.startsWith('#') || divID.startsWith('.')) ? divID : '#' + divID;
  waitForElm(theDivID).then((elm) => {
    const theDiv = document.getElementById(divID);
    //theDiv.load(pagePath, function( response, status, xhr ) {
    //  loadIntoDiv(pagePath,theDivID,response,callback);
    //});


    fetch(pagePath)
        .then(function(response) {
            // Check if the response is successful
            if (response.ok) {
                return response.text();
            } else {
                throw new Error('Network response was not ok');
            }
        })
        .then(function(data) {
            // Insert the content into the div
            theDiv.innerHTML = data;

            // loadIntoDiv(pagePath,theDivID,response,callback);

            // Execute the callback function
            //callback(data, 'success', null);
        })
        .catch(function(error) {
            // Handle any errors
            callback(null, 'error', error);
        });



  });
}


function forkEditLink(pageURL) {
    // Base URL to be appended
    const baseUrl = "https://holocron.so/github/pr/";

    // Object for GitHub account based on URL
    const githubAccounts = {"locations.georgia.org": "georgiadata", "locations.pages.dev": "georgiadata"};
    const domain = (new URL(window.location.href)).hostname;
    const repo = githubAccounts[domain] || "modelearth";

    // Object for non-main branches
    const nonMainBranches = {"community": "master"};

    // Extract the path after the domain
    const url = new URL(pageURL);
    const path = url.pathname;

    // Identify the repository name dynamically
    const pathSegments = path.split('/');
    
    // Assuming the first segment is always empty because path starts with '/'
    // and the second segment is the repository name
    const repoName = pathSegments[1];

    // Determine the branch
    const branch = nonMainBranches[repoName] || "main";

    // The part to be inserted
    const insertPart = `${branch}/editor/`;

    // Construct the final URL by inserting 'branch/editor/' after the repo name
    const newPath = `/${repoName}/${insertPart}${pathSegments.slice(2).join('/')}`;

    // Construct the final URL
    const finalUrl = baseUrl + repo + newPath;

    return finalUrl;
}

// Get the URL of the current page
const currentPageURL = window.location.href;
//const newURL = forkEditLink(currentPageURL);
//alert(newURL);

function escapeUnderscoresOutsideCodeBlocks(markdown) {
  // Split the markdown into lines for processing
  const lines = markdown.split('\n');
  const processedLines = [];
  
  let inCodeFence = false;
  let codeBlockType = null;
  
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    
    // Check for code fences (```bash, ```javascript, etc.)
    if (line.trim().startsWith('```')) {
      inCodeFence = !inCodeFence;
      if (inCodeFence) {
        codeBlockType = line.trim().substring(3);
      } else {
        codeBlockType = null;
      }
      processedLines.push(line);
      continue;
    }
    
    // Check for tab-indented code blocks (4 spaces or tab at start)
    const isTabIndented = line.match(/^(\t|    )/);
    
    // If we're in a code block or this line is tab-indented, don't process underscores
    if (inCodeFence || isTabIndented) {
      processedLines.push(line);
      continue;
    }
    
    // Process inline code spans (`code`) by temporarily replacing them
    // Match pairs of backticks with content between them (including empty)
    const inlineCodeRegex = /`[^`]*`/g;
    const inlineCodeBlocks = [];
    let tempLine = line.replace(inlineCodeRegex, (match) => {
      const placeholder = `XYZINLINECODEXYZ${inlineCodeBlocks.length}XYZENDXYZ`;
      inlineCodeBlocks.push(match);
      return placeholder;
    });
    
    // Process HTML elements by temporarily replacing them
    // Match HTML tags with attributes that might contain underscores
    const htmlElementRegex = /<(a|img|pre|code|script|style|link|meta)[^>]*>.*?<\/\1>|<(a|img|pre|code|script|style|link|meta|br|hr|input)[^>]*\/?>/gi;
    const htmlElements = [];
    tempLine = tempLine.replace(htmlElementRegex, (match) => {
      const placeholder = `XYZHTMLELEMENTXYZ${htmlElements.length}XYZENDXYZ`;
      htmlElements.push(match);
      return placeholder;
    });
    
    // Also handle HTML attributes specifically (href, src, etc.) that might span lines or be standalone
    const attributeRegex = /\b(href|src|action|data-[a-z-]+|class|id|style|alt|title)\s*=\s*(['"]?)([^'">\s]*)\2/gi;
    const attributes = [];
    tempLine = tempLine.replace(attributeRegex, (match) => {
      const placeholder = `XYZATTRIBUTEXYZ${attributes.length}XYZENDXYZ`;
      attributes.push(match);
      return placeholder;
    });
    
    // Now escape underscores in the remaining text (not already escaped)
    tempLine = tempLine.replace(/(?<!\\)_/g, '\\_');
    
    // Restore attributes
    attributes.forEach((attribute, index) => {
      const placeholder = `XYZATTRIBUTEXYZ${index}XYZENDXYZ`;
      tempLine = tempLine.split(placeholder).join(attribute);
    });
    
    // Restore HTML elements
    htmlElements.forEach((htmlElement, index) => {
      const placeholder = `XYZHTMLELEMENTXYZ${index}XYZENDXYZ`;
      tempLine = tempLine.split(placeholder).join(htmlElement);
    });
    
    // Restore inline code blocks
    inlineCodeBlocks.forEach((codeBlock, index) => {
      const placeholder = `XYZINLINECODEXYZ${index}XYZENDXYZ`;
      tempLine = tempLine.split(placeholder).join(codeBlock);
    });
    
    processedLines.push(tempLine);
  }
  
  return processedLines.join('\n');
}

function formatBuckets(htmlText) {
  // Create a temporary div to work with the HTML
  var tempDiv = document.createElement('div');
  tempDiv.innerHTML = htmlText;
  
  // Convert to array of child nodes for easier processing
  var nodes = Array.from(tempDiv.childNodes);
  
  // Clear the temp div to rebuild it
  tempDiv.innerHTML = '';
  
  var currentBucket = null;
  var currentBucketContent = null;
  
  // Process each node sequentially
  nodes.forEach(function(node) {
    if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toLowerCase() === 'h2') {
      // Close previous bucket if it exists
      if (currentBucket && currentBucketContent) {
        currentBucket.appendChild(currentBucketContent);
        tempDiv.appendChild(currentBucket);
      }
      
      // Start new bucket
      currentBucket = document.createElement('div');
      currentBucket.className = 'bucket';
      
      // Add h2 to the bucket
      currentBucket.appendChild(node);
      
      // Create new bucketcontent div
      currentBucketContent = document.createElement('div');
      currentBucketContent.className = 'bucketcontent';
    } else if (currentBucket && currentBucketContent) {
      // Add content to current bucket
      if (node.nodeType === Node.ELEMENT_NODE || 
          (node.nodeType === Node.TEXT_NODE && node.textContent.trim())) {
        currentBucketContent.appendChild(node);
      }
    } else {
      // Content before first h2 - add directly to tempDiv
      if (node.nodeType === Node.ELEMENT_NODE || 
          (node.nodeType === Node.TEXT_NODE && node.textContent.trim())) {
        tempDiv.appendChild(node);
      }
    }
  });
  
  // Close final bucket if it exists
  if (currentBucket && currentBucketContent) {
    currentBucket.appendChild(currentBucketContent);
    tempDiv.appendChild(currentBucket);
  }
  
  // Return the processed HTML
  return tempDiv.innerHTML;
}

function addBrInSpans(html) {
  // Remove <p> wrappers around standalone <span> elements at the top level.
  // Because showdown wraps inline tags like <span> in <p>, unlike block tags like <div>.
  html = html.replace(/<p>(\s*<span\b[^>]*>(?:(?!<\/span>)[\s\S])*<\/span>\s*)<\/p>/gi, '$1');

  // simpleLineBreaks doesn't apply inside HTML elements, so add <br> for single newlines within <span> tags
  return html.replace(/<span(\b[^>]*)>([\s\S]*?)<\/span>/gi, function(match, attrs, content) {
    // Temporarily replace HTML comments to avoid affecting their contents
    var comments = [];
    content = content.replace(/<!--[\s\S]*?-->/g, function(comment) {
      comments.push(comment);
      return '\x00COMMENT' + (comments.length - 1) + '-->';
    });
    // Strip any <p> and </p> tags from span content.
    // <span> is inline and cannot contain block-level <p> elements. When a multiline HTML
    // comment interrupts a paragraph, showdown splits the span across paragraph boundaries,
    // inserting stray </p> and <p> tags. The browser's innerHTML parser then auto-closes
    // the span at the first block element, causing </span> to be lost.
    content = content.replace(/<\/?p\b[^>]*>/gi, '');
    // Add <br> for single newlines, but not after block/void elements or comment close.
    // Temporarily normalize all <br> variants to a placeholder so the lookbehind catches
    // them reliably regardless of form (<br>, <br/>, <br />), then restore afterward.
    // This also preserves intentional <br><br> pairs — the placeholder-to-placeholder
    // boundary still satisfies the lookbehind, so no extra <br> is inserted between them.
    content = content.replace(/<br\s*\/?>/gi, '\x00BR\x00');
    content = content.replace(/(?<=[^\n])(?<!<\/div>|<\/span>|<\/h1>|<\/h2>|<\/h3>|<\/h4>|<\/h5>|<\/h6>|\x00BR\x00|-->)\n(?=[^\n])/g, '<br>\n');
    content = content.replace(/\x00BR\x00/g, '<br>');
    // Restore HTML comments
    content = content.replace(/\x00COMMENT(\d+)-->/g, function(m, i) {
      return comments[parseInt(i)];
    });
    return '<span' + attrs + '>' + content + '</span>';
  });
}

// Markdown files that returned 404 earlier this session, so loadMarkdown skips requesting them again.
// The browser logs each failed request as an error itself, so skipping is the only way to avoid repeats.
var MISSING_MARKDOWN_KEY = 'loadMarkdownMissing';
function missingMarkdownUrl(pagePath) {
  try {
    return new URL(pagePath, location.href).href; // Relative paths differ by page, so compare full URLs
  } catch (e) {
    return pagePath;
  }
}
function getMissingMarkdown() {
  try {
    return JSON.parse(sessionStorage.getItem(MISSING_MARKDOWN_KEY)) || [];
  } catch (e) {
    return [];
  }
}
function rememberMissingMarkdown(pagePath) {
  const missing = getMissingMarkdown();
  const url = missingMarkdownUrl(pagePath);
  if (missing.indexOf(url) < 0) {
    missing.push(url);
    try {
      sessionStorage.setItem(MISSING_MARKDOWN_KEY, JSON.stringify(missing));
    } catch (e) {}
  }
}

// target may instead be an options object, e.g. {buttonText: 'Edit'}, which shows an "Edit"
// button (class "btn btn-med") in place of the edit menu's icon.
function loadMarkdown(pagePath, divID, target, attempts, callback) {
  // Include markdown="1" on div tags to process <div> content as markdown.
  if (typeof attempts === 'undefined') {
    attempts = 1;
    if (getMissingMarkdown().indexOf(missingMarkdownUrl(pagePath)) >= 0) {
      console.warn("loadMarkdown skipped " + pagePath + " (404 earlier this session)");
      return;
    }
  }
  // WAIT FOR SCRIPT THAT LOADS README.md Files
  loadScript(theroot + 'js/d3.v5.min.js', function(results) {
  //loadScript(theroot + 'js/jquery.min.js', function(results) {
  loadScript(theroot + 'js/showdown.min.js', function(results) {

  if (typeof customD3loaded !== 'undefined' && typeof showdownLoaded !== 'undefined') { // Ready
  } else if (attempts < 100) { // Wait and try again
    if (attempts % 20 === 0) { // Every 2 seconds (20 * 100ms)
      console.warn("loadMarkdown waiting for scripts (" + (attempts / 10) + "s): customD3loaded=" + (typeof customD3loaded !== 'undefined') + ", showdownLoaded=" + (typeof showdownLoaded !== 'undefined'));
    }
    setTimeout( function() {
      loadMarkdown(pagePath, divID, target, attempts+1, callback);
    }, 100 );
    return;
  } else {
    consoleLog("ERROR: loadMarkdown exceeded " + attempts + " attempts.");
    if (typeof customD3loaded === 'undefined') {
      consoleLog("REASON customD3loaded undefined");
    }
    if (typeof showdownLoaded === 'undefined') {
      consoleLog("REASON showdownLoaded undefined");
    }
    return;
  }

  //waitForElm(customD3loaded).then((elm) => {

    // getPageFolder:
    let pageFolder = pagePath;
    if (pageFolder.lastIndexOf('?') > 0) { // Incase slash reside in parameters
      pageFolder = pageFolder.substring(0, pageFolder.lastIndexOf('?'));
    }
    // If there is a period after the last slash, remove the filename.
    if (pageFolder.lastIndexOf('.') > pageFolder.lastIndexOf('/')) {
      pageFolder = pageFolder.substring(0, pageFolder.lastIndexOf('/')) + "/";
    }
    if (pageFolder == "/") {
      pageFolder = "";
    }

    if (pageFolder.indexOf('https://raw.githubusercontent.com/wiki') >= 0) {
      pageFolder = pageFolder.replace("https://raw.githubusercontent.com/wiki/","https://github.com/") + "/wiki/"; 
    }

    // Get the levels below root
    //let foldercount = (location.pathname.split('/').length - 1); // - (location.pathname[location.pathname.length - 1] == '/' ? 1 : 0) // Removed because ending with slash or filename does not effect levels. Increased -1 to -2.
    
    // Might not be used
    //alert(location.pathname)
    ////let foldercount = (location.pathname.split('/').length - 1);
    /*
    let foldercount = (pagePath.split('/').length - 1);
    foldercount = foldercount - 2;
    let climbcount = foldercount;
    if(location.host.indexOf('localhost') >= 0) {
      climbcount = foldercount - 0;
    }
    let climbpath = "";
    for (let i = 0; i < climbcount; i++) {
      climbpath += "../";
    }
    if(climbpath == "") {
      //climbpath == "./";
    }
    */
    markdownText(pagePath).then(function(data) {

      // An edit saved in this browser that this copy of the file doesn't have yet (_mdPendingText)
      // is shown instead, with a note under it.
      var pendingText = _mdPendingText(pagePath, data);
      if (pendingText !== null) data = pendingText;

      // Path is replaced further down page. Reactivate after adding menu.
      //let downloadReadme = "<div class='markdownEye' style='position:absolute;z-index:1px;cursor:pointer;font-size:28px;right:0px;top:0px;text-decoration:none;opacity:.7'><a href='" + pagePath + "' style='color:#555'>…</a></div>";
      //alert(pagePath)

      /////let linkEditFork = "https://holocron.so/github/pr/modelearth/data-commons/main/editor/docs/water/index.md";

      let pageURL = window.location.href;
      let linkEditFork = forkEditLink(pageURL) + pagePath;
      let editReadme = "<div class='editInFork' style='float:right;z-index:1;cursor:pointer;text-decoration:none;opacity:.7'><a href='" + linkEditFork + "'><i class='material-icons' style='font-size:16px;opacity:0.7;margin-top:-4px'>&#xE3C9;</i></a></div>";
      
      // TEMP - Holocron may have converted iFrame to broken HTML
      editReadme = "";

      // CUSTOM About YAML metadata converter: https://github.com/showdownjs/showdown/issues/260

      // Also try adding simpleLineBreaks http://demo.showdownjs.com/

      // Escape underscores outside of code blocks in the markdown data
      data = escapeUnderscoresOutsideCodeBlocks(data);

      // tasklists: "- [x]" and "- [ ]" items (GitHub task lists) show as checked and unchecked boxes.
      var converter = new showdown.Converter({tables:true, metadata:true, simpleLineBreaks: true, tasklists: true}),
      html = editReadme + converter.makeHtml(data);
      html = addBrInSpans(html);

      var metadata = converter.getMetadata(true); // returns a string with the raw metadata
      var metadataFormat = converter.getMetadataFormat(); // returns the format of the metadata

      // This returns YAML and JSON at top of README.md page.
      if (metadata) {
        //alert(metadata);

        /*
        // UNDER DEVELOPMENT
        // Planning to use one of these:
        // https://github.com/jeremyfa/yaml.js  (See: https://www.npmjs.com/package/yamljs)
        // https://github.com/nodeca/js-yaml

        obj = jsYaml.load(metadata, { schema: SEXY_SCHEMA });

        result.setOption('mode', 'javascript');
        result.setValue(inspect(obj, false, 10));

        convertToHtmlTable(obj);

        html = metadata + html;
        */
      }

      // Apply formatBuckets when on localhost
      //if (location.host.indexOf('localhost') >= 0) { // Might limit to specific pages instead
        html = formatBuckets(html);
      //}
      if (pendingText !== null) {
        html += '<div class="md-pending-note" style="margin-top:12px;font-size:13px;opacity:.7">Waiting for GitHub to refresh</div><br>';
      }

      // loadMarkdown(path, divID, {title:'...'}): the page sets the bar title, not the file, so the editor
      // doesn't change it. The div becomes the .bucket, with the title as its h2 bar above the file's content.
      var mdOptions = (target && typeof target === 'object') ? target : {};
      if (mdOptions.title) {
        var bar = document.createElement('h2');
        bar.className = 'md-keep'; // Stays in view while the file's editor is open below it
        bar.textContent = mdOptions.title;
        html = bar.outerHTML + '<div class="bucketcontent">' + html + '</div>';
      }

      // Appends rather than overwrites
      loadIntoDiv(pageFolder,divID,html, function() {
        // So the file can be shown again in place after an edit is saved (_mdRerender).
        document.getElementById(divID)._mdLoad = { pagePath: pagePath, target: target, callback: callback };
        if (mdOptions.title) document.getElementById(divID).classList.add('bucket');
        _attachMarkdownEditMenu(pagePath, divID, mdOptions);
        // Call the main callback after loadIntoDiv finishes
        if (typeof callback === 'function') {
          //alert("valid") // BUGBUG Not reaching
          setTimeout( function() {
            callback();
          }, 30 );
        }
      });

    }).catch(function(error) { // A missing file (404) otherwise surfaces as an uncaught error from d3
      console.warn("loadMarkdown could not load " + pagePath + " into " + divID + ": " + error.message);
      if (/^404\b/.test(error.message)) {
        rememberMissingMarkdown(pagePath);
      }
    });
  });
  });
  //});
}
// Edits saved from the Markdown editor, kept in this browser until the page's own copy of the file has
// them: localhost reads files from disk (updated by git pull), GitHub Pages rebuilds minutes after a
// commit, and raw.githubusercontent.com caches for a few minutes. Keyed by the file's URL, kept a week.
var MD_PENDING_KEY = 'mdPendingEdits';
var MD_PENDING_DAYS = 7;
function _mdPendingEdits() {
  try { return JSON.parse(localStorage.getItem(MD_PENDING_KEY)) || {}; } catch (e) { return {}; }
}
function _mdStorePendingEdits(edits) {
  try { localStorage.setItem(MD_PENDING_KEY, JSON.stringify(edits)); } catch (e) {}
}
function _mdPendingKey(pagePath) {
  return new URL(pagePath, location.href).href.split(/[?#]/)[0];
}
function _mdSameText(a, b) {
  return String(a).replace(/\r\n/g, '\n').trim() === String(b).replace(/\r\n/g, '\n').trim();
}
// The saved edit to show for pagePath, or null once this copy of the file (data) has it, or after a week.
function _mdPendingText(pagePath, data) {
  var edits = _mdPendingEdits();
  var key = _mdPendingKey(pagePath);
  var edit = edits[key];
  if (!edit) return null;
  if (_mdSameText(edit.text, data) || Date.now() - edit.saved > MD_PENDING_DAYS * 864e5) {
    delete edits[key];
    _mdStorePendingEdits(edits);
    return null;
  }
  return edit.text;
}
// After its editor closes: reads the file back from the GitHub API (current right away, unlike the page's
// copy), keeps it for pagePath, and shows it again in each div displaying pagePath. _mdPendingText drops it
// if the page's copy already matches, so closing without a change shows no note.
function recordMarkdownSave(pagePath, fullName, branch, path) {
  if (!window.ContentRepo) return Promise.resolve();
  return window.ContentRepo.readFile(fullName, path + '?ref=' + encodeURIComponent(branch), { cache: 'no-store' })
    .then(function(blob) { return blob.text(); })
    .then(function(text) {
      var edits = _mdPendingEdits();
      edits[_mdPendingKey(pagePath)] = { text: text, saved: Date.now() };
      _mdStorePendingEdits(edits);
      document.querySelectorAll('[id]').forEach(function(el) {
        if (el._mdLoad && _mdPendingKey(el._mdLoad.pagePath) === _mdPendingKey(pagePath)) _mdRerender(el);
      });
    })
    .catch(function(error) { console.warn('recordMarkdownSave: ' + error.message); });
}
window.recordMarkdownSave = recordMarkdownSave;
// Shows a loadMarkdown div's file again, keeping its Edit menu.
function _mdRerender(el) {
  var load = el._mdLoad;
  Array.prototype.slice.call(el.childNodes).forEach(function(node) {
    if (!(node.classList && (node.classList.contains('md-edit-menu') || node.classList.contains('md-edit-choice')))) node.remove();
  });
  loadMarkdown(load.pagePath, el.id, load.target, 1, load.callback);
}

// The text of a Markdown file. The signed-in visitor's own content repo (content-repo.js's copy of
// DesktopFolders/content) may be private, which raw.githubusercontent.com won't serve, so a raw URL
// in that repo is read through the GitHub API with their token. Only that repo gets the token.
function markdownText(pagePath) {
  var own = window.ContentRepo && ContentRepo.getToken() && ContentRepo.getFork();
  var raw = /^https:\/\/raw\.githubusercontent\.com\/([^\/]+\/[^\/]+)\/(?:refs\/heads\/)?([^\/]+)\/([^?#]+)/.exec(pagePath);
  if (own && raw && raw[1].toLowerCase() === own.toLowerCase()) {
    return ContentRepo.readFile(own, raw[3] + '?ref=' + encodeURIComponent(raw[2])).then(function(blob) { return blob.text(); });
  }
  return d3.text(pagePath);
}
function loadIntoDiv(pageFolder,divID,html,callback) {
  const theDivID = (divID.startsWith('#') || divID.startsWith('.')) ? divID : '#' + divID;
  waitForElm(theDivID).then((elm) => {
    const thediv = document.getElementById(divID);
    // Existing content with loose text (not inside a tag) is wrapped in a div,
    // so the inline editor's .md-editing rule can hide it with the Markdown.
    var hasLooseText = Array.prototype.some.call(thediv.childNodes, function(node) {
        return node.nodeType === Node.TEXT_NODE && node.textContent.trim();
    });
    if (hasLooseText) {
        var existing = document.createElement('div');
        existing.className = 'readmeDivExisting';
        while (thediv.firstChild) {
            existing.appendChild(thediv.firstChild);
        }
        thediv.appendChild(existing);
    }
    var newcontent = document.createElement('div');
    newcontent.innerHTML = html;
    while (newcontent.firstChild) {
        thediv.appendChild(newcontent.firstChild);
    }

    document.getElementById(divID).style.display = "flow-root";
    document.getElementById(divID).style.position = "relative"; // So upper right eye icon remains within div.
    // flow-root keeps the text beside an adjacent float. Avoid overflow:auto here: it cuts off content at the div edge and lets it slide sideways.

    //alert("climbpath works for deeper: " + climbpath);
    //alert("pageFolder shows path: " + pageFolder);
    //alert(pagePath);

    // To do: might apply to html parameter above rather than DOM.
    let element = document.getElementById(divID);

    // Get all the anchor (a) elements with 'href' attribute inside the element
    let links = element.querySelectorAll('a[href]');

    // Loop through the links and perform your desired actions


    /* DELETE
    for (var i = 0; i < links.length; i++) {
    // Replaced this JQuery version
    //$("#" + divID + " a[href]").each(function() {

      //if (pagePath.indexOf('../') >= 0) { // If .md file is not in the current directory
      //$("#" + divID + " a[href]").each(function() {
      if($(this).attr("href").toLowerCase().indexOf("http") < 0){ // Relative links only        
          //$(this).attr("href", climbpath + $(this).attr('href'));
          $(this).attr("href", pageFolder + $(this).attr('href'));
          //console.log("Showdown link update: " + pageFolder + " plus " + $(this).attr('href'));
      } 
      else if (!/^http/.test($(this).attr("href"))) { // Also not Relative link
          console.log("ALERT Adjust: " + $(this).attr('href'));
          $(this).attr("href", pageFolder + $(this).attr('href'));
          //console.log("Showdown link update2: " + pageFolder + " plus " + $(this).attr('href'));
      }
      else {
          //console.log("Showdown link update3 none: " + pageFolder + " plus " + $(this).attr('href'));
      }
    }
    */

    links.forEach(function(currentElement) {
      var href = currentElement.getAttribute("href");
      // Skip absolute URLs, root-relative paths, and in-page hash links
      if (/^http/i.test(href) || href.startsWith('/') || href.startsWith('#')) {
        return;
      }
      currentElement.setAttribute("href", pageFolder + href);
    });

    // Update relative image src attributes to be relative to the markdown file's folder
    let images = element.querySelectorAll('img[src]');
    images.forEach(function(currentElement) {
      var src = currentElement.getAttribute("src");
      if (/^http/i.test(src) || src.startsWith('/') || src.startsWith('data:')) {
        return;
      }
      currentElement.setAttribute("src", pageFolder + src);
    });


    if(callback) callback();
  });
}

/* Allows map to remove selected shapes when backing up. */
/*
document.addEventListener('localHashChangeEvent', function (elem) {
  console.log("localsite.js detects URL localHashChangeEvent");
  localHashChanged();
}, false);

function localHashChanged() {
  let hash = getHash();
  if (hash.geoview && !priorHash.geoview) {

  }
}
*/
function removeElement(divID) {
    // parentNode is used for IE.
    let element = document.getElementById(divID);
    if (element) {
      element.parentNode.removeChild(element);
    }
}

function useSet() {
    let uAcc = 0;
    if (Cookies.get('at_a')) {
        if (location.host.indexOf('localhost') >= 0) {
            uAcc = 8; // Local
        } else {
            uAcc = 5;
        }
    } // Others can reside here, Git recap
    else {
        uAcc = 0;
    }
    loadUse(uAcc); // Place style

    //alert("param.minuse: " + param.minuse + " uAcc: " + uAcc);
    if (param.minuse && param.minuse > uAcc) { // Todo: Detect multiple acccess levels.
        if (uAcc < 5) {
          Cookies.set('golog', window.location.href);
          if (param.minred) {
            //window.location = param.minred;
            window.location.replace(param.minred); // So backing up skips the redirecting page.
          } else {
            if (location.host.indexOf('localhost') >= 0) {
                alert("Redirect to explore 4")
            }
            window.location.replace("/explore");
          }
          return;
        }
    }
}
function loadUse(use) {
    var strUseCss = "<style>";
    if (use==0) {
      strUseCss += ".default{display:block !important}";
    } else {
      strUseCss += ".use-1{display:block !important}";
      if (use==8) {
        strUseCss += ".use-5{display:block !important}";
      }
      strUseCss += ".use-" + use + "{display:block !important}";
    }
    strUseCss += "<\/style>";
    document.head.insertAdjacentHTML("beforeend", strUseCss);
}


// Source: explore/js/embed.js

/*******************************************/

/*!
 * JavaScript Cookie v2.1.1
 * https://github.com/js-cookie/js-cookie
 *
 * Copyright 2006, 2015 Klaus Hartl & Fagner Brack
 * Released under the MIT license
 */
;(function (factory) {
    if (typeof define === 'function' && define.amd) {
        define(factory);
    } else if (typeof exports === 'object') {
        module.exports = factory();
    } else {
        var OldCookies = window.Cookies;
        var api = window.Cookies = factory();
        api.noConflict = function () {
            window.Cookies = OldCookies;
            return api;
        };
    }
}(function () {
    function extend () {
        var i = 0;
        var result = {};
        for (; i < arguments.length; i++) {
            var attributes = arguments[ i ];
            for (var key in attributes) {
                result[key] = attributes[key];
            }
        }
        return result;
    }

    function init (converter) {
        function api (key, value, attributes) {
            var result;
            if (typeof document === 'undefined') {
                return;
            }

            // Write

            if (arguments.length > 1) {
                attributes = extend({
                    path: '/'
                }, api.defaults, attributes);

                if (typeof attributes.expires === 'number') {
                    var expires = new Date();
                    expires.setMilliseconds(expires.getMilliseconds() + attributes.expires * 864e+5);
                    attributes.expires = expires;
                }

                try {
                    result = JSON.stringify(value);
                    if (/^[\{\[]/.test(result)) {
                        value = result;
                    }
                } catch (e) {}

                if (!converter.write) {
                    value = encodeURIComponent(String(value))
                        .replace(/%(23|24|26|2B|3A|3C|3E|3D|2F|3F|40|5B|5D|5E|60|7B|7D|7C)/g, decodeURIComponent);
                } else {
                    value = converter.write(value, key);
                }

                key = encodeURIComponent(String(key));
                key = key.replace(/%(23|24|26|2B|5E|60|7C)/g, decodeURIComponent);
                key = key.replace(/[\(\)]/g, escape);

                return (document.cookie = [
                    key, '=', value,
                    attributes.expires && '; expires=' + attributes.expires.toUTCString(), // use expires attribute, max-age is not supported by IE
                    attributes.path    && '; path=' + attributes.path,
                    attributes.domain  && '; domain=' + attributes.domain,
                    attributes.secure ? '; secure' : ''
                ].join(''));
            }

            // Read

            if (!key) {
                result = {};
            }

            // To prevent the for loop in the first place assign an empty array
            // in case there are no cookies at all. Also prevents odd result when
            // calling "get()"
            var cookies = document.cookie ? document.cookie.split('; ') : [];
            var rdecode = /(%[0-9A-Z]{2})+/g;
            var i = 0;

            for (; i < cookies.length; i++) {
                var parts = cookies[i].split('=');
                var name = parts[0].replace(rdecode, decodeURIComponent);
                var cookie = parts.slice(1).join('=');

                if (cookie.charAt(0) === '"') {
                    cookie = cookie.slice(1, -1);
                }

                try {
                    cookie = converter.read ?
                        converter.read(cookie, name) : converter(cookie, name) ||
                        cookie.replace(rdecode, decodeURIComponent);

                    if (this.json) {
                        try {
                            cookie = JSON.parse(cookie);
                        } catch (e) {}
                    }

                    if (key === name) {
                        result = cookie;
                        break;
                    }

                    if (!key) {
                        result[name] = cookie;
                    }
                } catch (e) {}
            }

            return result;
        }

        api.set = api;
        api.get = function (key) {
            return api(key);
        };
        api.getJSON = function () {
            return api.apply({
                json: true
            }, [].slice.call(arguments));
        };
        api.defaults = {};

        api.remove = function (key, attributes) {
            api(key, '', extend(attributes, {
                expires: -1
            }));
        };

        api.withConverter = init;

        return api;
    }

    return init(function () {});
}));
/* End jQuery Cookie Plugin */

// End: explore/js/embed.js

function defaultModelsiteOptions() {
    return [
        { value: "tools", label: "PartnerTools" },
        { value: "model.earth", label: "Model Earth", selected: true }
    ];
}

function parseYamlScalar(value) {
    if (value === undefined || value === null) {
        return "";
    }
    let parsed = String(value).trim();
    if (
        (parsed.startsWith('"') && parsed.endsWith('"')) ||
        (parsed.startsWith("'") && parsed.endsWith("'"))
    ) {
        parsed = parsed.slice(1, -1);
    }
    if (/^(true|false)$/i.test(parsed)) {
        return parsed.toLowerCase() === "true";
    }
    return parsed;
}

function parseModelsiteYaml(yamlText) {
    const options = [];
    const lines = yamlText.split(/\r?\n/);
    let current = null;

    function pushCurrent() {
        if (!current) {
            return;
        }
        if (!current.value || !current.label) {
            current = null;
            return;
        }
        options.push(current);
        current = null;
    }

    for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const trimmed = line.trim();

        if (!trimmed || trimmed.startsWith("#")) {
            continue;
        }
        if (trimmed === "modelsites:" || trimmed === "sites:") {
            continue;
        }

        const listStart = line.match(/^\s*-\s*(.*)$/);
        if (listStart) {
            pushCurrent();
            current = {};
            const inline = listStart[1].trim();
            if (inline) {
                const inlinePair = inline.match(/^([A-Za-z0-9_-]+)\s*:\s*(.+)$/);
                if (inlinePair) {
                    current[inlinePair[1]] = parseYamlScalar(inlinePair[2]);
                }
            }
            continue;
        }

        const pair = line.match(/^\s*([A-Za-z0-9_-]+)\s*:\s*(.+)\s*$/);
        if (pair && current) {
            current[pair[1]] = parseYamlScalar(pair[2]);
        }
    }
    pushCurrent();
    return options;
}

function renderModelsiteOptions(selectElm, options) {
    if (!selectElm) {
        return;
    }
    selectElm.innerHTML = "";
    for (let i = 0; i < options.length; i += 1) {
        const config = options[i];
        if (!config || !config.value || !config.label) {
            continue;
        }
        const optionElm = document.createElement("option");
        optionElm.value = String(config.value);
        optionElm.textContent = String(config.label);
        if (config.class) {
            optionElm.className = String(config.class);
        }
        if (config.style) {
            optionElm.style.cssText = String(config.style);
        }
        if (!isCurrentHostLocalhost() && config.class && String(config.class).split(/\s+/).includes("local")) {
            optionElm.style.display = "none";
        }
        if (config.selected === true || String(config.selected).toLowerCase() === "true") {
            optionElm.selected = true;
        }
        selectElm.appendChild(optionElm);
    }
}

async function loadModelsiteOptions() {
    if (typeof window.loadWebrootYaml === 'function') {
        const config = await window.loadWebrootYaml();
        // Sites with modelsite: false in config.yaml are left out of the #modelsite dropdown
        const ids = Object.keys(config.sites || {}).filter(function(id) {
            return String(config.sites[id].modelsite) !== 'false';
        });
        if (ids.length) {
            return ids.map(function(id) {
                var site = config.sites[id];
                return { value: id, label: site.title || id, selected: id === config.default, class: site.visibility || '' };
            });
        }
    }
    return defaultModelsiteOptions();
}

function setupModelsiteSelect() {
    waitForElm("#modelsite").then(async function(selectElm) {
        const options = await loadModelsiteOptions();
        renderModelsiteOptions(selectElm, options);

        let selectedValue = getModelsite();
        $("#pagesiteOnly").prop("checked", !!getPagesite());
        if (!selectedValue) {
            const selectedOption = options.find(function(option) {
                return option && (option.selected === true || String(option.selected).toLowerCase() === "true");
            });
            if (selectedOption && selectedOption.value) {
                selectedValue = String(selectedOption.value);
            }
        }
        if (!selectedValue && options.length) {
            selectedValue = String(options[0].value);
        }
        if (selectedValue) {
            const hasMatch = Array.from(selectElm.options).some(function(optionElm) {
                return optionElm.value === selectedValue;
            });
            if (!hasMatch) {
                // The modelsite cookie points to a site not listed in this webroot's
                // options (e.g. a cookie set while browsing a different webroot).
                // Add it so the dropdown reflects what's actually active instead of
                // silently falling back to the first listed option.
                const cookieOptionElm = document.createElement("option");
                cookieOptionElm.value = selectedValue;
                cookieOptionElm.textContent = labelFromModelsiteValue(selectedValue);
                selectElm.appendChild(cookieOptionElm);
            }
            selectElm.value = selectedValue;
        }
    });
}

function labelFromModelsiteValue(value) {
    return String(value)
        .split(/[.\-_]+/)
        .filter(Boolean)
        .map(function(word) {
            return word.charAt(0).toUpperCase() + word.slice(1);
        })
        .join(" ");
}

function isCurrentHostLocalhost() {
    return window.location
        && (window.location.hostname == 'localhost' || window.location.hostname == '127.0.0.1');
}
function getAccesslocalCookieValue() {
    if (typeof Cookies == 'undefined') {
        return "";
    }
    return Cookies.get('accesslocal') || "";
}
function getAccesslocalSetting() {
    const accesslocal = getAccesslocalCookieValue();
    if (accesslocal == "true" || accesslocal == "enabled") {
        return "enabled";
    }
    if (accesslocal == "false" || accesslocal == "block") {
        return "block";
    }
    if (accesslocal == "install") {
        return "install";
    }
    return "";
}
function syncAccesslocalControl() {
    const accesslocalElement = document.getElementById("accesslocal");
    if (accesslocalElement) {
        accesslocalElement.value = getAccesslocalSetting();
    }
}
function updateAccesslocalVisibility(devmode) {
    const accesslocalHolder = document.getElementById("accesslocalHolder");
    if (!accesslocalHolder) {
        return;
    }
    // We avoid showing the accesslocal menu when already on localhost.
    accesslocalHolder.style.display = (!isCurrentHostLocalhost() && devmode == "dev") ? "" : "none";
}
window.shouldAccessLocalhost = function() {
    const accesslocal = getAccesslocalSetting();
    if (accesslocal == "enabled") {
        return true;
    }
    if (accesslocal == "block") {
        return false;
    }
    return isCurrentHostLocalhost();
};
function setAccesslocal(accesslocal) {
    if (typeof Cookies != 'undefined') {
        if (accesslocal == "enabled") {
            Cookies.set('accesslocal', 'enabled');
        } else if (accesslocal == "block") {
            Cookies.set('accesslocal', 'block');
        } else {
            Cookies.remove('accesslocal');
        }
    }
    syncAccesslocalControl();
    document.dispatchEvent(new CustomEvent('accesslocalChanged', {
        detail: {
            value: accesslocal,
            setting: getAccesslocalSetting()
        }
    }));
    if (accesslocal == "install") {
        window.location = webrootPath("/team/setup");
    }
}

// Copied from setting.js initElements()
function initSitelook() {
    let sitesource;
    let sitelook;
    let stylelook;
    let devmode;
    let onlinemode;
    let globecenter;
    let modelsite;
    let gitrepo;

    if (typeof populateStylelookSelect === 'function') {
        populateStylelookSelect(document.getElementById("stylelook"), 'settings');
    }

    if(typeof Cookies != 'undefined') {
        if (Cookies.get('sitelook')) {
          $("#sitelook").val(Cookies.get('sitelook'));
          sitelook = Cookies.get('sitelook');
        }
        if (Cookies.get('stylelook')) {
            $("#stylelook").val(Cookies.get('stylelook'));
            stylelook = Cookies.get('stylelook');
        }
        if (Cookies.get('accesslocal')) {
            syncAccesslocalControl();
        }
        if (Cookies.get('sitesource')) {
            $("#sitesource").val(Cookies.get('sitesource'));
            sitesource = Cookies.get('sitesource');
        }
        if (Cookies.get('sitebasemap')) {
            $(".sitebasemap").val(Cookies.get('sitebasemap'));
        }
        if (Cookies.get('devmode')) {
            $("#devmode").val(Cookies.get('devmode'));
            devmode = Cookies.get('devmode');
        }
        if (Cookies.get('onlinemode')) {
            $("#onlinemode").val(Cookies.get('onlinemode'));
            onlinemode = Cookies.get('onlinemode');
        }
        if (Cookies.get('globecenter')) {
            $("#globecenter").val(Cookies.get('globecenter'));
            globecenter = Cookies.get('globecenter');
        }
        if (Cookies.get('modelsite')) {
            $("#modelsite").val(Cookies.get('modelsite'));
            modelsite = Cookies.get('modelsite');
        }
        if (Cookies.get('gitrepo')) {
            $("#gitrepo").val(Cookies.get('gitrepo'));
            gitrepo = Cookies.get('gitrepo');
        }
        if (Cookies.get('desktopPort')) {
            $("#desktopPort").val(Cookies.get('desktopPort'));
        }
    }
    setDesktopPort();
    if (param["sitelook"]) { // From URL
        sitelook = param["sitelook"];
    }
    if (param["style"] !== undefined) { // From URL
        stylelook = param["style"];
        $("#stylelook").val(stylelook || "base");
        if (typeof Cookies != 'undefined') {
            Cookies.set('stylelook', stylelook || "base");
        }
    }
    if (param["modelsite"]) { // From page param - set cookie so navigation to other pages uses same modelsite
        modelsite = param["modelsite"];
        $("#modelsite").val(modelsite);
        if (typeof Cookies != 'undefined') {
            Cookies.set('modelsite', modelsite);
        }
    }
    if (getPagesite()) { // Page-only site, without changing the cookie other pages use
        modelsite = getPagesite();
        $("#modelsite").val(modelsite);
    }
    syncAccesslocalControl();
    setSitelook(sitelook);
    setHeaderLayout(getHeaderLayout());
    setStylelook(stylelook);
    setDevmode(devmode);
    setModelsite(modelsite);
    setGitrepo(modelsite);
    setOnlinemode(onlinemode);
    setGlobecenter(globecenter);
    setupModelsiteSelect();
    if (localStorage.email) {
      $("#input123").val(localStorage.email);
      $(".uIn").hide();$(".uOut").show();
    } else {
      $(".uOut").hide();$(".uIn").show();
    }
}

// Update automatically whenever mode change occurs on user computer
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyColorSchemeClass);
function applyColorSchemeClass() {
    let siteLook = Cookies.get('sitelook');
    if (!siteLook) {
        siteLook = "default";
    }
    setSitelook(siteLook);
}

// Run when body tag is available, but don't wait for entire DOM
function waitForBody(callback) {
    if (document.body) {
        callback();
    } else {
        setTimeout(() => waitForBody(callback), 10);
    }
}
waitForBody(applyColorSchemeClass);


function setSitemode(sitemode) {
  // Not copied over from settings.js
}
const localStylelookThemes = ['notion', 'claude', 'openai', 'xai', 'georgia', 'maestro'];
const cvStylelookThemes = [
  'creative-studio',
  'data-driven',
  'elegant',
  'executive-slate',
  'kendall',
  'macchiato',
  'minimalist',
  'modern-classic',
  'onepage',
  'professional',
  'pumpkin',
  'striking'
];
// The styles listed in Settings (#stylelook), on css/themes (#typographySelect) and in the family tree's settings.
window.localsiteStylelookMenu = [
    { type: "option", settingsValue: "base", settingsLabel: "Base", typographyValue: "base", typographyLabel: "Base Style" },
    { type: "option", settingsValue: "notion", settingsLabel: "Notion", typographyValue: "notion", typographyLabel: "Notion Style" },
    { type: "option", settingsValue: "claude", settingsLabel: "Claude", typographyValue: "claude", typographyLabel: "Claude Style" },
    { type: "option", settingsValue: "xai", settingsLabel: "SpaceXSI", typographyValue: "xai", typographyLabel: "SpaceXSI Style" },
    { type: "option", settingsValue: "openai", settingsLabel: "OpenAI", typographyValue: "openai", typographyLabel: "OpenAI Style" },
    { type: "option", settingsValue: "georgia", settingsLabel: "Georgia", typographyValue: "georgia", typographyLabel: "Georgia Style" },
    { type: "option", settingsValue: "maestro", settingsLabel: "Maestro", typographyValue: "maestro", typographyLabel: "Maestro Style" },
    { type: "divider", settingsLabel: "── CV Themes ──", typographyLabel: "──────── CV Themes ────────" },
    { type: "option", settingsValue: "elegant", settingsLabel: "Elegant", typographyValue: "elegant", typographyLabel: "Surfer Style" },
    { type: "option", settingsValue: "macchiato", settingsLabel: "Macchiato", typographyValue: "macchiato", typographyLabel: "Macchiato Style" }
];
function normalizeSharedStylelookValue(value, fallbackValue) {
    return value || fallbackValue;
}
window.populateStylelookSelect = function(selectElement, mode) {
    if (!selectElement || !window.localsiteStylelookMenu) {
        return;
    }

    const isTypography = mode == "typography";
    const selectedValue = isTypography
        ? normalizeSharedStylelookValue(selectElement.value, "")
        : normalizeSharedStylelookValue(selectElement.value, "base");

    selectElement.innerHTML = "";

    window.localsiteStylelookMenu.forEach(function(item) {
        const value = isTypography ? item.typographyValue : item.settingsValue;
        const label = isTypography ? item.typographyLabel : item.settingsLabel;

        if (item.type == "divider") {
            if (!label) {
                return;
            }
            const option = document.createElement("option");
            option.disabled = true;
            option.textContent = label;
            selectElement.appendChild(option);
            return;
        }

        if (value === null || label === null) {
            return;
        }

        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        selectElement.appendChild(option);
    });

    selectElement.value = selectedValue;
    if (selectElement.value !== selectedValue) {
        const fallbackValue = isTypography ? "georgia" : "base";
        selectElement.value = fallbackValue;
    }
};
function normalizeStylelookValue(styleLook) {
    return styleLook;
}
function getStylelookThemeUrl(styleLook) {
    styleLook = normalizeStylelookValue(styleLook);
    if (!styleLook || styleLook == "base") {
      return "";
    }
    if (localStylelookThemes.includes(styleLook)) {
      return local_app.localsite_root() + 'css/themes/' + encodeURIComponent(styleLook) + '.css';
    }
    if (cvStylelookThemes.includes(styleLook)) {
      const cvThemeRoot = (location.host.indexOf('localhost') >= 0 || location.host.indexOf('127.0.0.1') >= 0)
        ? local_app.web_root()
        : 'https://model.earth';
      return cvThemeRoot + '/cv/common/themes/' + encodeURIComponent(styleLook) + '/style.css';
    }
    return "";
}
function pageHasStylesheet(url) {
    if (!url) {
      return false;
    }
    let targetUrl;
    try {
      targetUrl = new URL(url, window.location.href).href;
    } catch (err) {
      return false;
    }
    return Array.from(document.querySelectorAll('link[rel="stylesheet"]')).some(function(link) {
      if (link.id == "stylelookThemeStylesheet") {
        return false;
      }
      try {
        return link.href && new URL(link.href, window.location.href).href == targetUrl;
      } catch (err) {
        return false;
      }
    });
}
function setStylelook(styleLook) {
    if (!document.body) {
      return;
    }
    styleLook = normalizeStylelookValue(styleLook);
    if (styleLook == "base") {
      styleLook = "";
    }
    if (!styleLook) {
      styleLook = "";
    }

    const stylelookElement = document.getElementById("stylelook");
    if (stylelookElement) {
        stylelookElement.value = styleLook || "base";
        if (stylelookElement.value !== (styleLook || "base")) {
            stylelookElement.value = "base";
        }
    }

    document.body.classList.remove(...localStylelookThemes, 'cv-theme');

    let themeUrl = getStylelookThemeUrl(styleLook);
    if (localStylelookThemes.includes(styleLook)) {
      document.body.classList.add(styleLook);
    } else if (cvStylelookThemes.includes(styleLook)) {
      document.body.classList.add('cv-theme');
    }

    let themeLink = document.getElementById("stylelookThemeStylesheet");
    if (!themeUrl || pageHasStylesheet(themeUrl)) {
      if (themeLink) {
        themeLink.parentNode.removeChild(themeLink);
      }
      return;
    }

    if (!themeLink) {
      themeLink = document.createElement('link');
      themeLink.id = "stylelookThemeStylesheet";
      themeLink.rel = 'stylesheet';
      themeLink.type = 'text/css';
      themeLink.media = 'all';
      document.getElementsByTagName('head')[0].appendChild(themeLink);
    }
    themeLink.href = themeUrl;
}
function setSitelook(siteLook) {
    //let root = "/explore/"; // TEMP
    //let root = "/localsite/";
    if (!siteLook) {
      siteLook = "default"
    }
    consoleLog("setSiteLook: " + siteLook);
    
    // Set sitelook select value
    const sitelookElement = document.getElementById("sitelook");
    if (sitelookElement) {
        sitelookElement.value = siteLook;
    }

    // Force the brower to reload by changing version number. Avoid on localhost for in-browser editing. If else.
    //var forceReload = (location.host.indexOf('localhost') >= 0 ? "" : "?v=3");
    
    if (siteLook == "computer") {
      if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        siteLook = "dark"
      }
    } else if (siteLook == "default") {
      // Dark until the visitor picks Light or Computer in Settings or with the dark mode toggle.
      // defaultlook=light (a page or localsite.js param) starts a page light instead.
      siteLook = (typeof param !== 'undefined' && param.defaultlook == "light") ? "light" : "dark";
    }
    if (siteLook == "dark") {
        // Set sitebasemap value and trigger change event
        const sitebasemapElements = document.querySelectorAll('.sitebasemap');
        sitebasemapElements.forEach(element => {
            element.value = "dark";
            element.dispatchEvent(new Event('change'));
        });
        
        //toggleVideo("show","nochange");
        document.body.classList.add("dark");
        //removeElement('/localsite/css/light.css');
        ////includeCSS3(theroot + 'css/bootstrap.darkly.min.css');
  
        // Move search text elements
        const searchTextHolder = document.querySelector('.searchTextHolder');
        const searchTextMove = document.querySelector('.searchTextMove');
        if (searchTextHolder && searchTextMove) {
            searchTextHolder.appendChild(searchTextMove);
        }
    } else { // Light
        document.body.classList.remove("dark");
        ////removeElement(theroot + 'css/bootstrap.darkly.min.css');
        //const sitebasemapElements = document.querySelectorAll('.sitebasemap');
        //sitebasemapElements.forEach(element => {
        //    element.value = "positron_light_nolabels";
        //    element.dispatchEvent(new Event('change'));
        //});
    }
    // Lets maps follow light/dark changes, e.g. map.js swaps Grayscale and Dark Mode
    document.dispatchEvent(new CustomEvent('sitelookchange', {detail: {dark: document.body.classList.contains("dark")}}));
}

// DARK MODE TOGGLE - any element with class darkModeToggle holding a material-icons icon, used by
// #goatIcons (info/template-main.html), /cv #cvDarkToggleBtn, the css/themes .typography-dark-toggle,
// team/js/print-download.js and team/projects/edit.html. A click switches the sitelook cookie between
// dark and light. Every toggle's icon follows each sitelook change, including from the #sitelook select
// and the computer's color scheme. Pages that add a toggle after load call updateDarkModeToggles().
function updateDarkModeToggles() {
    if (!document.body) return;
    const isDark = document.body.classList.contains("dark");
    document.querySelectorAll('.darkModeToggle').forEach(btn => {
        btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
        const icon = btn.querySelector('.material-icons');
        if (icon) icon.textContent = isDark ? 'dark_mode' : 'light_mode';
    });
}
function toggleDarkMode() {
    // "light" rather than "default", since default is dark
    const newLook = document.body.classList.contains("dark") ? "light" : "dark";
    if (typeof Cookies != 'undefined') {
        Cookies.set('sitelook', newLook);
    }
    setSitelook(newLook);
}
document.addEventListener('sitelookchange', updateDarkModeToggles);
// Capture phase, so toggles inside widgets that stop a click's propagation still respond
document.addEventListener('click', function(event) {
    const btn = event.target.closest && event.target.closest('.darkModeToggle');
    if (!btn) return;
    toggleDarkMode();
    // The #goatIcons toggle also closes the Sections side tab
    if (btn.closest('#goatIcons') && typeof getHash === 'function' && getHash().sidetab === 'sections') {
        goHash({'sidetab':''});
    }
}, true);
waitForElm('#goatIcons .darkModeToggle').then(updateDarkModeToggles); // once the template's icons are in the page
// DESKTOP link at the top of the side navigation (#cloneLeft and #cloneRight), on localhost only.
// navigation.js calls addDesktopLinks() after cloning the header's #sidecolumnContent, so the link also
// appears when a page's own param.headerFile has no Desktop link.
// It links to the Desktop Port saved in Settings. With no port saved, it links to localhost:8880
// when that site responds. The result is remembered for an hour (localStorage desktopPortCheck), so pages don't
// re-check it each time. Choosing Dev in Settings clears it and checks again, for a Desktop site started since.
// On http://[shortcut].localhost/ pages with no port saved, it links to http://localhost/, the list of local sites
// from the proxy that serves them (desktop/localhost.mjs).
var DEFAULT_DESKTOP_PORT = "8880";
var DESKTOP_CHECK_STORAGE_KEY = 'desktopPortCheck';
var DESKTOP_CHECK_MAX_AGE = 60 * 60 * 1000; // 1 hour
var _desktopDefaultCheck = null; // The check of the default port for this page
function getCachedDesktopCheck() {
  try {
    var cached = JSON.parse(localStorage.getItem(DESKTOP_CHECK_STORAGE_KEY) || 'null');
    if (cached && typeof cached.found === 'boolean' && Date.now() - cached.time < DESKTOP_CHECK_MAX_AGE) return cached.found;
  } catch (e) { /* ignore */ }
  return null;
}
// Forgets the remembered result and checks the default port again, updating the Desktop links
function recheckDesktopPort() {
  try { localStorage.removeItem(DESKTOP_CHECK_STORAGE_KEY); } catch (e) { /* ignore */ }
  _desktopDefaultCheck = null;
  setDesktopPort();
}
function isDesktopPort(port) {
  return /^\d{4}$/.test(port || "");
}
function isLocalhostPage() {
  return location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname.endsWith('.localhost');
}
function savedDesktopPort() {
  return (typeof Cookies != 'undefined' && Cookies.get('desktopPort')) || "";
}
function addDesktopLinks() {
  ['cloneLeft', 'cloneRight'].forEach(function(id) {
    const nav = document.getElementById(id);
    if (!nav || nav.querySelector('.desktopPortLink')) return;
    nav.insertAdjacentHTML('afterbegin', '<div class="desktopPortLink toggle-container" style="display:none"><b><a href="#">DESKTOP</a></b></div>');
  });
  setDesktopPort();
}
// With no argument, uses the saved desktopPort cookie. An empty or partial port falls back to the default port.
function setDesktopPort(port) {
  if (port === undefined) port = savedDesktopPort();
  function showLinks(showPort) {
    document.querySelectorAll('.desktopPortLink').forEach(function(link) {
      const a = link.querySelector('a');
      if (showPort && a) a.href = 'http://localhost:' + showPort + '/';
      link.style.display = showPort ? 'block' : 'none';
    });
  }
  if (!isLocalhostPage()) { showLinks(""); return; }
  if (isDesktopPort(port)) { showLinks(port); return; } // A saved port is used without checking it
  if (location.hostname.endsWith('.localhost') && !location.port) { showLinks("80"); return; } // http://localhost/
  showLinks("");
  if (location.port === DEFAULT_DESKTOP_PORT) { showLinks(DEFAULT_DESKTOP_PORT); return; } // This page is on it
  if (!_desktopDefaultCheck) {
    var cachedFound = getCachedDesktopCheck();
    if (cachedFound !== null) {
      _desktopDefaultCheck = Promise.resolve(cachedFound);
    } else {
      // no-cors: any response from the server counts. Fails only when nothing is listening on the port.
      _desktopDefaultCheck = fetch('http://localhost:' + DEFAULT_DESKTOP_PORT + '/', { mode: 'no-cors', cache: 'no-store' })
        .then(function() { return true; })
        .catch(function() { return false; })
        .then(function(found) {
          try { localStorage.setItem(DESKTOP_CHECK_STORAGE_KEY, JSON.stringify({ found: found, time: Date.now() })); } catch (e) { /* ignore */ }
          return found;
        });
    }
  }
  _desktopDefaultCheck.then(function(found) {
    if (found && !isDesktopPort(savedDesktopPort())) showLinks(DEFAULT_DESKTOP_PORT);
  });
}
function setDevmode(devmode) {
  const devCssUrl = theroot + 'css/dev.css';
  if (devmode == "dev") {
    //includeCSS3(local_app.localsite_root() + 'css/dev.css');
    includeCSS3(devCssUrl);
  } else {
    removeElement(getUrlID3(devCssUrl, theroot));
  }
  updateAccesslocalVisibility(devmode);
}
function setOnlinemode(onlinemode) {
  if (onlinemode == "true") {
    onlineApp = true;
    $("#log_display").hide();
  } else if (onlinemode == "false")  {
    onlineApp = false;
    if (Cookies.get('showlog') != "0") {
      $("#log_display").show();
    }
  }
}
// Map Center choices in Settings (#globecenter), with the nullschool orthographic zoom for each.
// North America is the default when nothing is chosen.
var globeCenters = {
  northamerica: {lat: 42, lon: -100, zoom: 700},
  southamerica: {lat: -18, lon: -60, zoom: 700},
  africa:       {lat: 3, lon: 20, zoom: 700},
  asia:         {lat: 38, lon: 95, zoom: 600},
  australia:    {lat: -26, lon: 134, zoom: 900},
  europe:       {lat: 52, lon: 15, zoom: 1000},
  atlantic:     {lat: 0, lon: -25, zoom: 800},
  pacific:      {lat: 0, lon: -160, zoom: 300},
  indian:       {lat: 0, lon: 80, zoom: 600},
  arctic:       {lat: 90, lon: 0, zoom: 800},
  antarctic:    {lat: -90, lon: 0, zoom: 800}
};
var globeCenterDefault = 'northamerica';
// The starting lon,lat,zoom for the Earth map when the hash has none.
// My Location uses the saved location at locationZoom. Otherwise the chosen Map Center is used, or North America.
function getDefaultGlobeLatLonZoom(locationZoom) {
  var chosen = (typeof Cookies != 'undefined' && Cookies.get('globecenter')) || '';
  if (chosen == 'me' && localStorage.latitude && localStorage.longitude) {
    return localStorage.longitude + ',' + localStorage.latitude + ',' + locationZoom;
  }
  var center = globeCenters[chosen] || globeCenters[globeCenterDefault];
  return center.lon + ',' + center.lat + ',' + center.zoom;
}
// The 2-char state (US) or country in the hash that the Earth map centers on, as "state:GA" or "country:CN".
function getEarthRegion(hash) {
  var state = ((hash && hash.state) || '').split(',')[0].toUpperCase();
  var country = ((hash && hash.country) || '').split(',')[0].toUpperCase();
  if (/^[A-Z]{2}$/.test(state) && (!country || country == 'US')) return 'state:' + state;
  if (/^[A-Z]{2}$/.test(country)) return 'country:' + country;
  return '';
}
// The nullschool orthographic scale that fits a place of this area (square km) in the map.
function earthScaleFromKm2(km2) {
  if (!(km2 > 0)) return 1000;
  return Math.round(Math.min(20000, Math.max(500, 1500000 / Math.sqrt(km2))));
}
// The "lon,lat,scale" for a region from getEarthRegion(), or "" when it isn't found.
// States use the lat, lon and km (area) attributes of the #state_select options (map/filter.html) or the
// .selected_state checkboxes (info/template-main.html). Countries use lookupSelectedLocationLatLon() (navigation.js),
// with the name and SqMiles from countries-full.csv.
var earthRegionCenters = {};
function getEarthRegionCenter(region) {
  if (earthRegionCenters[region]) return earthRegionCenters[region];
  var code = region.split(':')[1];
  function centerFrom(lat, lon, km2) {
    lat = parseFloat(lat);
    lon = parseFloat(lon);
    return (Number.isFinite(lat) && Number.isFinite(lon)) ? lon.toFixed(2) + ',' + lat.toFixed(2) + ',' + earthScaleFromKm2(parseFloat(km2)) : '';
  }
  var found;
  if (region.indexOf('state:') == 0) {
    found = waitForElm('#state_select option[value="' + code + '"], input.selected_state[id="' + code + '"]').then(function(elm) {
      return centerFrom(elm.getAttribute('lat'), elm.getAttribute('lon'), elm.getAttribute('km'));
    });
  } else {
    found = fetch(localsitePath('info/data/map-filters/countries-full.csv'))
      .then(function(r) { return r.text(); })
      .then(function(csv) {
        var row = (csv.match(new RegExp('^' + code + ',.*$', 'm')) || [''])[0].split(','); // Country,CountryName,Population,CO2,SqMiles
        var name = row[1];
        if (!name) {
          try { name = new Intl.DisplayNames(['en'], {type: 'region'}).of(code); } catch (e) {}
        }
        if (!name) return '';
        return new Promise(function(resolve) {
          waitForVariable('lookupSelectedLocationLatLon', function() { resolve(); });
        }).then(function() {
          return lookupSelectedLocationLatLon({title: name, resultType: 'administrativeArea', address: {countryName: name}});
        }).then(function(coords) {
          return coords ? centerFrom(coords.lat, coords.lon, parseFloat(row[4]) * 2.59) : '';
        });
      });
  }
  earthRegionCenters[region] = found.catch(function(err) {
    console.log('Earth map center for ' + region + ' not found: ' + err);
    delete earthRegionCenters[region];
    return '';
  });
  return earthRegionCenters[region];
}
// Centers the #earth hash on the state or country in the hash before the Earth map shows. Resolves true when moved.
// Runs when the hash has no #earth yet, or when the state or country differs from the one last centered on.
// An #earth that arrives with its own center (a shared link, or the voice agent) is kept. force skips those checks.
var earthCenteredRegion = null;
var earthCentering = null;
function centerEarthOnHashRegion(force) {
  var hash = getHash();
  var region = getEarthRegion(hash);
  if (!region) return Promise.resolve(false);
  var earthBefore = hash.earth || hash[''];
  if (earthCenteredRegion === null && earthBefore) earthCenteredRegion = region;
  if (earthCentering && earthCentering.region == region) return earthCentering.promise;
  if (!force && earthBefore && region == earthCenteredRegion) return Promise.resolve(false);
  earthCenteredRegion = region;
  var timeout = new Promise(function(resolve) { setTimeout(function() { resolve(''); }, 3000); });
  var centering = Promise.race([getEarthRegionCenter(region), timeout]).then(function(orthographic) {
    if (earthCentering && earthCentering.promise === centering) earthCentering = null;
    var latest = getHash();
    if (!orthographic || getEarthRegion(latest) != region) return false;
    var earthHash = latest.earth || latest[''] || ('current/wind/surface/level/overlay=temp/orthographic=' + orthographic);
    if (earthHash.indexOf('orthographic=') < 0) return false; // Another projection was chosen in the earth filters
    earthHash = earthHash.replace(/orthographic=[^\/\s&#]+/, 'orthographic=' + orthographic);
    updateHash({'earth': earthHash});
    return true;
  });
  earthCentering = {region: region, promise: centering};
  return centering;
}
function setGlobecenter(globecenter, promptForCurrentPosition) {
  // Invoked when page loads, and when user changes "Map Center" setting.
  if (globecenter == "me") {
    if (promptForCurrentPosition) { // False when page is loading.
      getGeolocation(); // Updates localStorage.latitude if user grants location permission.
    }
    $("#globeLatitude").val(localStorage.latitude);
    $("#globeLongitude").val(localStorage.longitude);
  } else { // Get lat and lon from globeCenters
    var center = globeCenters[$("#globecenter").val()] || globeCenters[globeCenterDefault];
    $("#globeLatitude").val(center.lat);
    $("#globeLongitude").val(center.lon);
    // We avoid setting localStorage.latitude to center of oceans since these are used by SeeClickFix
  }
  //alert("Lat: " + $("#globeLongitude").val());

  // Limit to when nullschool already visible and no incoming hash earth value.
  if ($('#mainEarthDisplay').is(':visible')) {
    if ($("#globeLatitude").val() && $("#globeLongitude").val()) {
        var _hashCheck = (typeof getHash === 'function') ? getHash() : {};
        if (!_hashCheck.earth && !_hashCheck['']) {
          showGlobalMap(`https://earth.nullschool.net/#current/wind/surface/level/orthographic=${getGlobeCenterLatLonZoom()}`);
        }
    }
  }
}
function getGlobeCenterLatLonZoom(currentZoom) {
  let globeZoom = currentZoom || "800"; // "1037";
  if ($("#globecenter").val() != "me") {
    globeZoom = (globeCenters[$("#globecenter").val()] || globeCenters[globeCenterDefault]).zoom;
  }
  return $("#globeLongitude").val() + "," + $("#globeLatitude").val() + "," + globeZoom;
}
// When the Map Center, Latitude or Longitude setting changes, the open Earth map moves to the new center,
// keeping its time and layers. An #earth= page hash is updated too, since setGlobecenter() leaves it as it is on page load.
// My Location keeps the map's current zoom.
function showGlobeCenter() {
  earthClickCenter = null; // The chosen center replaces the place estimated from a click on the globe
  if (!$('#mainEarthDisplay').is(':visible')) return;
  if (!$("#globeLatitude").val() || !$("#globeLongitude").val()) return;
  var earthHash = getEarthFiltersHash();
  if (!earthHash || earthHash.indexOf('orthographic=') < 0) { // No map yet, or another projection was chosen in the earth filters
    var _hashCheck = (typeof getHash === 'function') ? getHash() : {};
    if (!_hashCheck.earth && !_hashCheck['']) {
      showGlobalMap(`https://earth.nullschool.net/#current/wind/surface/level/orthographic=${getGlobeCenterLatLonZoom()}`);
    }
    return;
  }
  var currentZoom = (earthHash.match(/orthographic=[^,\/]*,[^,\/]*,([\d.]+)/) || [])[1];
  earthHash = earthHash.replace(/orthographic=[^\/\s&#]+/, 'orthographic=' + getGlobeCenterLatLonZoom(currentZoom));
  loadIframe("mainframe", getEarthIframeBaseUrl() + '#' + earthHash);
  var hash = (typeof getHash === 'function') ? getHash() : {};
  if (hash.earth && typeof goHash === 'function') goHash({'earth': earthHash});
}
function getGeolocation() {
    if (navigator.geolocation) {
        // Prompts user for permission to provide their current location.
        navigator.geolocation.getCurrentPosition(geoSuccess, geoError);
    } else {
        consoleLog('Geolocation is not supported by this browser.');
    }
}
function geoError(err) {
    consoleLog(`Failed to locate. Error: ${err.message}`);
}
function geoSuccess(pos) {
    localStorage.latitude = pos.coords.latitude.toFixed(3);
    localStorage.longitude = pos.coords.longitude.toFixed(3);
    $("#globeLatitude").val(localStorage.latitude);
    $("#globeLongitude").val(localStorage.longitude);
    if ($("#globecenter").val() == "me") showGlobeCenter(); // The location arrives after the Map Center change
}

// Page-only model site. A page can set param.pagesite, and Settings > Model Site saves a choice for
// one page when "Apply to page only" is checked. Either applies to this page without changing the
// modelsite cookie that other pages use. A saved value of "cookie" turns off the page's param.pagesite.
function pagesiteKey() {
  return 'pagesite:' + location.pathname;
}
function getSavedPagesite() {
  try { return localStorage.getItem(pagesiteKey()) || ''; } catch (e) { return ''; }
}
// A site in the URL hash (#site=maestro) applies to this page only, without changing the modelsite cookie, when
// support/site/config.yaml lists it. Until config.yaml loads it's taken as listed. After that, one it doesn't list is
// ignored (window.WEBROOT_SITES, set by loadWebrootYaml), so the page returns to its usual site.
function getHashsite() {
  const site = (typeof getHash === 'function' && getHash().site) ? String(getHash().site) : '';
  if (!site) return '';
  if (window.WEBROOT_SITES && !window.WEBROOT_SITES[site]) return '';
  return site;
}
function getPagesite() {
  const hashsite = getHashsite();
  if (hashsite) return hashsite;
  const saved = getSavedPagesite();
  if (saved === 'cookie') return '';
  if (saved) return saved;
  return (typeof param !== 'undefined' && param.pagesite) ? String(param.pagesite) : '';
}
function savePagesite(value) { // value: a site id, or '' to stop applying a site to this page only
  try {
    if (value) {
      localStorage.setItem(pagesiteKey(), value);
    } else if (typeof param !== 'undefined' && param.pagesite) {
      localStorage.setItem(pagesiteKey(), 'cookie');
    } else {
      localStorage.removeItem(pagesiteKey());
    }
  } catch (e) {}
}
// The model site in effect on this page: the page-only site (the hash's site, else param.pagesite or a saved choice),
// else the modelsite cookie.
function getModelsite() {
  return getPagesite() || ((typeof Cookies !== 'undefined' && Cookies.get('modelsite')) || '');
}

// A #site= change on an open page switches the site (modelsiteChanged), and so does removing it
var priorHashsite = (typeof getHash === 'function' && getHash().site) || '';
document.addEventListener('hashChangeEvent', function() {
  const hashSite = getHash().site || '';
  if (hashSite === priorHashsite) return;
  priorHashsite = hashSite;
  setModelsite(getModelsite());
});

function setModelsite(modelsite) {
  const nextModelsite = (typeof modelsite === 'string' && modelsite) ? modelsite : "";
  const priorModelsite = (typeof window !== 'undefined' && typeof window.modelsiteUniversal === 'string')
    ? window.modelsiteUniversal
    : modelsiteUniversal;

  modelsiteUniversal = nextModelsite;
  if (typeof window !== 'undefined') {
    window.modelsiteUniversal = nextModelsite;
  }

  if (typeof document !== 'undefined' && priorModelsite !== nextModelsite) {
    document.dispatchEvent(new CustomEvent('modelsiteChanged', {
      detail: { modelsite: nextModelsite }
    }));
  }

  return nextModelsite;
}
function setGitrepo(gitrepo) {
  if (gitrepo != "") {
    console.log("setGitrepo() is not currently used.");
    // Avoid calling refresh here since runs when page loads.
  }
}

function safeStringify(obj, replacer = null, spaces = 2) {
    const seen = new WeakSet();
    return JSON.stringify(obj, function(key, value) {
        if (typeof value === 'object' && value !== null) {
            if (seen.has(value)) {
                return '[Circular]';
            }
            seen.add(value);
        }
        if (replacer && typeof replacer === 'function') {
            return replacer.call(this, key, value);
        }
        return value;
    }, spaces);
}

// Convert json to html
var selected_array=[];
var omit_array=[];
var fetchedPreviewCount = 0;

function formatRow(key,value,level,item) {
  // item parameter in use by Community-Forecasting pages comunity/zip/leaflet
  level = level + 1;
  var addHtml = "";
  if (level==1 && value && value.length >= 20) {
    const rowmax = 10;
    addHtml += value.length + " rows, showing " + rowmax;
    value = value.slice(0, rowmax);
  }
  //consoleLog("level " + level + " formatRow: " + key + " " + value);
  
  if (key == 'color') { // JQuery uses .colorHolder to set the bar color for class level1 immediately above this div in Community-Forecasting.
    addHtml += "<div class='colorHolder' currentlevel='" + level + "' currentitem='" + item + "' color='" + value + "'></div>"
  }

  // Reactivate after investigating
  if (level==1 && selected_array.length > 0 && !selected_array.includes(key) )  {
    //return addHtml + "</div>";
  }
  if (level==1 && omit_array.length > 0 && omit_array.includes(key) )  {
    //return addHtml + "</div>";
  }

  //if (level==1) { // Span rightcell
  //  level=2;
  //  addHtml += "<div class='hidden titlecell level1' style='width:100%'>" + key + "</div><div style='clear:both' class='hidden level" + level + "'>"
  //} else {
  if (level==1 || level==2) {
    if(key) { // Avoids large left margin for Nasa level1
      //if(value && value.length > 0) { // Hides blank for nutrition
      if(value) { // Hides blank for nutrition
        // level" + level + " 
        addHtml += "<div class='keyonly barTitle titlecell celltop'><b>" + key + "</b></div>";
      }
    }
  } else {
    if(key) { // Level 0 won't have a key
      var indentIcon = ""
      if (typeof value != "string" && typeof value != "number") {
        for (var i = 4; i <= level; i++) {
            //indentIcon = indentIcon + "-";
        }
      }
      //addHtml += "<div style='clear:both'></div>";
      addHtml += "<span class='hidden titlecell celltop level" + level + "' style='float:left'>" + indentIcon + " " + key + "</span>";
    }
  }

  if (isObject(value)) {

      var insertStyle = "";
      if (Object.keys(value).length == 1) { // Could we use this to avoid return in GDC hierarchy?
        
        // Did not seem to have an effect here
        //addHtml += "<div style='clear:both'></div>";
      } else {
        if (level >= 4) {
          //insertStyle += "border:1px solid #ccc;";
        }
      }
      var barTitle = "";
      var validTitles = "title,name,summary,facetId,code,type,link_type"; // link_type is for civictechlinks
      // Convert the validTitles string into an array
      var validTitlesArray = validTitles.split(',');

      // Check if a title key exists in the value object
      for (var i = 0; i < validTitlesArray.length; i++) {
          var keyName = validTitlesArray[i];
          if (value.hasOwnProperty(keyName)) {
              barTitle = value[keyName];
              delete value[keyName];
              break;
          }
      }
      if (barTitle && Object.keys(value).length >= 8) {
        barTitle = barTitle + " (" + Object.keys(value).length + " rows)";
        insertStyle += "padding-top:0px;";
      }
      if (barTitle) {
        addHtml += "<div class='floating-object celltop rowlevel" + level + " objectcell objectcell-lines' style='" + insertStyle + "'>"; // Around rows
        addHtml += "<div keyname='" + keyName + "' class='child-count-" + Object.keys(value).length + "'>" + barTitle + "</div>\n";
      } else {
        addHtml += "<!--Child count " + Object.keys(value).length + "-->";
        addHtml += "<div class='floating-object celltop rowlevel" + level + " objectcell' style='" + insertStyle + "'>"; // Around rows
      
      }
      for (c in value) {
        //consoleLog("isObject: " + key + " " + value);
        
        //if (json.data[a].constructor === Array && selected_array.includes(a) )  {
        if (isObject(value[c])) {
          // Entaglement is removed by parsing back to an object after Stringifing to a string
          addHtml += formatRow(c,JSON.parse(safeStringify(value[c])),level);
        } else if (value[c] == "") {
          // Key without a value. In some circumstance we show these.
          if (c == "index") { // We insert "0" for first record in USEEIO Impact Flow which has index=0
            addHtml += formatRow(c,"0",level);
          }
        } else {
          addHtml += formatRow(c,value[c],level);
        }
        addHtml += "<div class='objectcell-line' style='clear:both'></div>";
      }
      addHtml += "</div>";

  } else if (isArray(value)) {

    consoleLog("formatRow Array value length: " + value.length);

    //consoleLog("isArray: " + key + " " + value + " " + value.length);

    if (value.length > 0) {
      // Surrounding All
      // Level 1 - An array of objects
      addHtml += "<div class='celltop' style='overflow:auto; bottom:10px; padding-top:10px'>";
      value.forEach(item => { // For each row in array
        //consoleLog(value[c],b,c); //c is 0,1,2 index
        
        //addHtml += formatRow(c,value[c],level);

        //consoleLog("Array's object row");
        //consoleLog(item);
        addHtml += formatRow("",item,level);

        // REMOVED HERE.
      });   
      addHtml += "</div>"; // End surrounding
        
    } else { // Array value is a string

      consoleLog("Array of 0: " + key + " " + value);
      //addHtml += formatRow(c,value[c],level);
      addHtml += "<div class='level" + level + "'>" + value + "&nbsp;</div>\n";

    }
  } else if (key == "hdurl" || key == "image_full") { // hdurl from NASA, image_full SeeClickFix
      addHtml += "<a href='" + value + "'><img class='valueimg' loading='lazy' src='" + value + "'></a>"
  } else if (key == "url" || key == "link") { // url from NASA, link from RSS
      addHtml += "<a href='" + value + "'>" + value + "</a>"
  } else if (key.indexOf("Uri")>=0 && value) {
      uriLink = (value.indexOf("http")==0) ? value : "https://" + value; // Brittle
      addHtml += "<a href='" + uriLink + "'>" + value + "</a>"
  } else if (key == "logo") {
      addHtml += "<img src='" + value + "' class='rightlogo'><br>"
  } else if (key.toLowerCase().includes("timestamp")) {
      addHtml += "<div class='level" + level + "'>" +  new Date(value) + "</div>\n";
  } else {
      consoleLog("Last: " + key + " " + value);
      addHtml += "<div class='valueonly celltop'>";
      if (key == "description") {
        // || key == "website" // Most of these in feed=epd lack images, and there are 5 per listing (50 total with 10 rows)
        let urlPattern = /http[s]?:\/\/(?:[a-zA-Z]|[0-9]|[$-_@.&+]|[!*\\(\\),]|(?:%[0-9a-fA-F][0-9a-fA-F]))+/;
        let match = value.match(urlPattern);
        let postText = value;
        if (match) {
          postText = value.replace(match[0], '');
        } 
        addHtml += postText;
        if (match) {
          fetchedPreviewCount++;
          let divID = "fetchedPreview-" + Date.now() + "-" + fetchedPreviewCount;
          addHtml += "<div id='" + divID + "' style='max-width:500px'><a href='" + match[0] + "'>" + match[0] + "</a></div>\n"; // If content is not fetched, the first URL found is shown.
          getSitePreview(match[0], divID);
        }
      } else {
        addHtml += value;
      }
      addHtml += "</div>\n"; // close div containing value
  }
  //addHtml += "</div>\n";

  // Avoid, place on .objectcell instead
  //addHtml += "<div style='margin-top:5px;border-bottom:#ccc solid 1px;'></div>" // Last one hidden by css in base.css
  return addHtml;
}
isObject = function(a) {
    return (!!a) && (a.constructor === Object);
};
function isArray(obj){
  //return !!obj && obj.constructor === Array;
  //return Array.isArray(obj);
  //if (obj.toString.indexOf("[") != 0) {
  if (typeof obj == "string") {
    //return false; // no effect
  }
  //return $.isArray(obj);
  return Array.isArray(obj);
}
Object.size = function(obj) {
    return Object.keys(obj).length;
}
function inIframe() {
    try {
        return window.self !== window.top;
    } catch (e) {
        return true;
    }
}

addEventListener("load", function(){
  var getParentAnchor = function (element) {
    while (element !== null && element.tagName !== undefined) {
      if (element.tagName.toUpperCase() === "A") {
        return element;
      }
      element = element.parentNode;
    }
    return null;
  };
  document.querySelector("body").addEventListener('click', function(e) {
    document.querySelectorAll(".hideOnBodyClick").forEach(function(el) {
      el.style.display = "none";
    });
    var anchor = getParentAnchor(e.target);
    if(anchor !== null) {
      //$('#log_display').hide();
      if (document.getElementById("log_display")) {
        if (document.getElementById("log_display").length >= 0) {
          document.getElementById("log_display").style.display = 'none';
        }
      }
    }
  }, false);
});

function objectsMatch(object1, object2) {
    // Function to filter out keys with null or blank values and sort the keys
    function filterAndSortKeys(obj) {
        const filtered = Object.fromEntries(Object.entries(obj).filter(([k, v]) => v !== null && v !== ''));
        return Object.fromEntries(Object.entries(filtered).sort());
    }

    // Filter the keys in both objects
    const filteredObject1 = filterAndSortKeys(object1);
    const filteredObject2 = filterAndSortKeys(object2);

    if (JSON.stringify(filteredObject1) === JSON.stringify(filteredObject2)) {
      //alert("objects Match\r\r" + JSON.stringify(filteredObject1) + "\r\robject2:\r\r" + JSON.stringify(filteredObject2));
    } else {
      //alert("Objects Don't Match\r\r" + JSON.stringify(filteredObject1) + "\r\robject2:\r\r" + JSON.stringify(filteredObject2));
    }
    
    // Compare the filtered objects
    return JSON.stringify(filteredObject1) === JSON.stringify(filteredObject2);
}

// USES CORS PROXY
function getSitePreview(url, divID) {
    let proxyUrl = 'https://cors-anywhere.herokuapp.com/' + url; // Replace with your CORS proxy URL
    $.ajax({
        url: proxyUrl,
        type: 'GET',
        dataType: 'html',
        success: function(data) {
            var doc = new DOMParser().parseFromString(data, 'text/html');
            var titleElement = doc.querySelector('title');
            var title = titleElement ? titleElement.textContent : 'No title found';
            
            var imageElement = doc.querySelector('meta[property="og:image"]');
            var image = imageElement ? imageElement.getAttribute('content') : '';

            var descriptionElement = doc.querySelector('meta[name="description"]');
            var description = descriptionElement ? descriptionElement.getAttribute('content') : '<a href="' + url + '"">' + url + '</a>'; // URL can be added here

            var html = '<div>';
            html += '<h3>' + title + '</h3>';
            html += '<p>' + description + '</p>';
            if (image) {
                html += '<img src="' + image + '" style="width:100%">';
            }
            html += '</div>';
            
            $('#' + divID).html(html);
        },
        error: function(xhr, status, error) {
            console.error('Error fetching link preview:', error);
        }
    });
}
function isValidJSON(str) {
    try {
        JSON.parse(str);
        return true;
    } catch (e) {
        return false;
    }
}

function formatCell(input, format) {
    // If format is none or blank, return input as it is.
    if (format === 'none' || format === '' || input === '') {
        return input;
    }
    
    // Store original input for fallback
    const originalInput = input;
    
    // Convert input to a number to prevent toFixed errors
    input = parseFloat(input);
    
    // If input is not a valid number, return original input
    if (isNaN(input)) {
        return originalInput;
    }
    
    if (Math.abs(input) < 1e-10 && input !== 0) {
        //console.log('formatCell received very small value:', input, 'type:', typeof input);
    }

    // Format as scientific notation
    if (format === 'scientific') {
        let scientificValue = input.toExponential(1);
        let parts = scientificValue.split('e');
        let base = parts[0];
        let exponent = parseInt(parts[1]);
        
        // Don't show power notation for exponent of 0
        if (exponent === 0) {
            return base;
        }
        
        // Format with HTML superscript
        return `${base}&times;10<sup>${exponent}</sup>`;
    }

    // Format as full number with all decimal places
    if (format === 'full') {
        if (Math.abs(input) < 1e-6) {
            return input.toFixed(20).replace(/0+$/, '').replace(/\.$/, '');
        } else {
            return input.toString();
        }
    }

    // Format as easy - explicit check to ensure this path is taken
    if (format === 'easy') {
        // Use the same logic as the default format but ensure it's explicitly called
        // (This will fall through to the default format logic below)
    }

    // Handle positive values
    if (input >= 1e12) {
        return (input / 1e12).toFixed(3) + ' Trillion';
    } else if (input >= 1e9) {
        return (input / 1e9).toFixed(1) + ' Billion';
    } else if (input >= 1e6) {
        return (input / 1e6).toFixed(1) + ' Million';
    } else if (input >= 1000) {
        return (input / 1000).toFixed(1) + ' K';
    } else if (input >= 1) {
        // Round to 3 decimals, removing trailing zeros (3.12345 → 3.123)
        return input.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
    } else if (input > 0) {
        // Small positive values - for very small numbers, use named suffixes
        if (input <= 1e-33) { // decillionth or less
            return (input / 1e-33).toFixed(3) + ' Decillionth';
        } else if (input <= 1e-30) { // nonillionth or less
            return (input / 1e-30).toFixed(3) + ' Nonillionth';
        } else if (input <= 1e-27) { // octillionth or less
            return (input / 1e-27).toFixed(3) + ' Octillionth';
        } else if (input <= 1e-24) { // septillionth or less
            return (input / 1e-24).toFixed(3) + ' Septillionth';
        } else if (input <= 1e-21) { // sextillionth or less
            return (input / 1e-21).toFixed(3) + ' Sextillionth';
        } else if (input <= 1e-18) { // quintillionth or less
            return (input / 1e-18).toFixed(3) + ' Quintillionth';
        } else if (input <= 1e-15) { // quadrillionth or less
            return (input / 1e-15).toFixed(3) + ' Quadrillionth';
        } else if (input <= 1e-12) { // trillionth or less
            return (input / 1e-12).toFixed(3) + ' Trillionth';
        } else if (input <= 1e-9) { // billionth or less
            return (input / 1e-9).toFixed(3) + ' Billionth';
        } else if (input <= 1e-6) { // millionth or less
            return (input / 1e-6).toFixed(3) + ' Millionth';
        }
        // Below 1: 3 significant digits, removing trailing zeros (0.0023456 → 0.00234, 0.00000345678 → 0.00000346)
        const decimals = Math.min(2 - Math.floor(Math.log10(input)), 20);
        let formatted = input.toFixed(decimals).replace(/0+$/, '').replace(/\.$/, '');
        return formatted === '' ? '0' : formatted;
    } else if (input === 0) {
        return '0';
    }
    // Handle negative values
    else if (input <= -1e12) {
        return (input / 1e12).toFixed(3) + ' Trillion';
    } else if (input <= -1e9) {
        return (input / 1e9).toFixed(1) + ' Billion';
    } else if (input <= -1e6) {
        return (input / 1e6).toFixed(1) + ' Million';
    } else if (input <= -1000) {
        return (input / 1e3).toFixed(1) + ' K';
    } else if (input <= -1) {
        // Round to 3 decimals, removing trailing zeros (-3.12345 → -3.123)
        return input.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
    } else if (input < 0) {
        // Small negative values: format the positive amount, then add the minus sign
        const formatted = formatCell(-input, 'easy');
        return formatted === '0' ? '0' : '-' + formatted;
    } else {
        // Fallback for any edge cases
        return input.toExponential(1);
    }
}

// Test cases
//console.log(formatCell(42262000000, 'easy')); // Output: "42.3 Billion"
//console.log(formatCell(9500000, 'easy'));     // Output: "9.5 Million"
//console.log(formatCell(50000, 'easy'));       // Output: "50.0 K"
//console.log(formatCell(99.99, 'easy') + " - BUG, let's avoid adding .0 when rounding");        // Output: "100.0" - 
//console.log(formatCell(0.0005, 'easy'));      // Output: "5.0e-4"
// console.log(formatCell(45000000, 'scientific')); // Output: "4.5e+7"

// AnythingLLM left side navigation header adjustment
// Monitors header visibility and adjusts top positioning while keeping content within flexMain
function adjustAnythingLLMNavigation() {
  if (!document.getElementById('root') || !document.getElementById('root').classList.contains('h-screen')) {
    return; // Only apply to AnythingLLM instances
  }
  
  const root = document.getElementById('root');
  const headerbar = document.getElementById('headerbar');
  const localHeader = document.getElementById('local-header');
  
  function updateHeaderState() {
    const isHeaderbarVisible = headerbar && !headerbar.classList.contains('headerbarhide') && headerbar.style.display !== 'none';
    const isLocalHeaderVisible = localHeader && localHeader.style.display !== 'none';
    const hasDoubleHeader = isHeaderbarVisible && isLocalHeaderVisible;
    
    // Add body class for CSS targeting
    if (hasDoubleHeader) {
      document.body.classList.add('double-header');
    } else {
      document.body.classList.remove('double-header');
    }
    
    // Apply top offset to the entire sidebar container, not just the inner parts
    const sidebarContainer = root.querySelector('div[style*="width: 292px"], div[style*="width:292px"]'); // AnythingLLM sidebar outer container
    
    if (sidebarContainer) {
      // Ensure the sidebar container has proper positioning
      sidebarContainer.style.position = 'relative';
      sidebarContainer.style.zIndex = '10';
      
      if (hasDoubleHeader) {
        // Double header: offset entire sidebar by ~140px on desktop, ~128px on mobile  
        const offset = window.innerWidth <= 600 ? '128px' : '140px';
        sidebarContainer.style.paddingTop = offset;
      } else {
        // Single header: offset entire sidebar by ~80px on desktop, ~64px on mobile
        const offset = window.innerWidth <= 600 ? '64px' : '80px';
        sidebarContainer.style.paddingTop = offset;
      }
    }
    
    // Reset any padding from root to keep main content in normal position
    root.style.paddingTop = '';
    root.style.marginTop = '';
  }
  
  // Initial check
  updateHeaderState();
  
  // Monitor header changes
  if (headerbar) {
    const observer = new MutationObserver(updateHeaderState);
    observer.observe(headerbar, { 
      attributes: true, 
      attributeFilter: ['class', 'style'] 
    });
  }
  
  // Monitor scroll events that might affect header visibility
  window.addEventListener('scroll', updateHeaderState);
  
  // Monitor window resize for responsive offset adjustments
  window.addEventListener('resize', updateHeaderState);
}

// Initialize AnythingLLM navigation adjustments when DOM is ready
// Saving incase anyone wants to include AnythingLLM in webroot
//document.addEventListener('DOMContentLoaded', adjustAnythingLLMNavigation);

// ── Auth Modal Integration ──────────────────────────────────────────────
// localsite is the universal include on every site, so showAuthModal() is the
// shared dispatcher. It contains NO auth UI or logic itself — it looks up WHERE
// the auth modal lives (the auth repo: the local submodule on localhost, CloudRoot's
// cloud.model.earth elsewhere, configurable in support/site/config.yaml) and loads it. The team repo and every other site reach
// auth by calling this function.
var _authConfigCache = null;

// Minimal extractor for the flat keys under the top-level "auth:" block in
// support/site/config.yaml. Avoids pulling in a full YAML parser for a few keys.
function parseAuthYaml(text, isLocal) {
  var lines = text.split(/\r?\n/);
  var inBlock = false, kv = {};
  for (var i = 0; i < lines.length; i++) {
    var line = lines[i];
    if (/^auth:\s*$/.test(line)) { inBlock = true; continue; }
    if (inBlock) {
      if (/^\S/.test(line)) break; // next top-level key or comment ends the block
      var mm = line.match(/^\s+([A-Za-z0-9_]+):\s*["']?([^"'#\n]*?)["']?\s*(?:#.*)?$/);
      if (mm) kv[mm[1]] = mm[2].trim();
    }
  }
  var env = isLocal ? 'development' : 'production';
  var out = {};
  if (kv.enabled === 'false') out.enabled = false;
  // Root-relative ones are on the site localsite.js came from (localsiteSiteUrl), which is this page's site unless
  // the page loads localsite from another site.
  if (kv['modal_url_' + env]) out.modal_url = localsiteSiteUrl(kv['modal_url_' + env]);
  if (kv['plugin_url_' + env]) out.plugin_url = localsiteSiteUrl(kv['plugin_url_' + env]);
  var api = kv['api_url_' + env] && localsiteSiteUrl(kv['api_url_' + env]);
  if (api) out.api_url = (api.charAt(0) === '/') ? (location.origin + api) : api;
  return out;
}

function resolveAuthConfig(callback) {
  if (_authConfigCache) { callback(_authConfigCache); return; }
  if (window.webrootAuth) { _authConfigCache = window.webrootAuth; callback(_authConfigCache); return; }

  var webRoot = (typeof local_app !== 'undefined' && local_app.web_root) ? local_app.web_root() : '';
  var isLocal = ['localhost', '127.0.0.1', '::1'].indexOf(location.hostname) !== -1;

  // Built-in fallback, from the auth repo. On localhost, the widget comes from the webroot's
  // own auth submodule and the API from /api on this origin, a local server using the local
  // .env, so localhost never calls cloud.model.earth. Elsewhere, both come from the CloudRoot
  // Worker at cloud.model.earth, whose ALLOWED_ORIGINS must include the page's origin.
  // Override either via support/site/config.yaml's auth: block or window.webrootAuth.
  var AUTH_HOST = 'https://cloud.model.earth';
  var defaults = isLocal ? {
    enabled: true,
    modal_url: webRoot + '/auth/public/js/auth-modal.js',
    plugin_url: webRoot + '/auth/public/js/auth-plugin.js',
    api_url: location.origin + webRoot + '/api'
  } : {
    enabled: true,
    modal_url: AUTH_HOST + '/auth/js/auth-modal.js',
    plugin_url: AUTH_HOST + '/auth/js/auth-plugin.js',
    api_url: AUTH_HOST + '/api'
  };

  function applyYamlText(text) {
    var cfg = parseAuthYaml(text, isLocal);
    _authConfigCache = {
      enabled: cfg.enabled !== false,
      modal_url: cfg.modal_url || defaults.modal_url,
      plugin_url: cfg.plugin_url || defaults.plugin_url,
      api_url: cfg.api_url || defaults.api_url
    };
    callback(_authConfigCache);
  }

  // Read the auth: block from the site config loadWebrootYaml() loaded
  // (support/site/config.yaml), reusing the same fetch (memoized there)
  // that branding/site config already goes through.
  if (typeof window.loadWebrootYaml === 'function') {
    window.loadWebrootYaml().then(function (result) {
      if (result && result.text) { applyYamlText(result.text); }
      else { _authConfigCache = defaults; callback(_authConfigCache); }
    }).catch(function () { _authConfigCache = defaults; callback(_authConfigCache); });
    return;
  }

  // Fallback for the rare page that doesn't have loadWebrootYaml available.
  fetch(webRoot + '/support/site/config.yaml', { cache: 'no-store' })
    .then(function (r) { return r.ok ? r.text() : Promise.reject(); })
    .then(applyYamlText)
    .catch(function () { _authConfigCache = defaults; callback(_authConfigCache); });
}

// Loads the auth repo's in-page auth UI (auth-plugin.js), which injects a
// sign-in button + session state into #accountPanelInserts and opens the
// 6-provider modal on click. Called when template-main.html (which holds that
// mount) is inserted, so the launcher only appears where the account panel
// exists — not as a floating button on header-less pages.
var _authPluginRequested = false;
function initAuthPlugin() {
  if (_authPluginRequested) return;
  _authPluginRequested = true;
  resolveAuthConfig(function (cfg) {
    if (cfg.enabled === false || !cfg.plugin_url) { return; }
    // Pre-set the API base so the plugin uses the configured value.
    if (cfg.api_url) { window.AUTH_API_URL = cfg.api_url; }
    warnCrossSiteSession(cfg.api_url);
    loadScript(cfg.plugin_url);
  });
}

// Sign-in still uses the API's session cookie when the API is on another site (as for The Veil's Vercel sites, which
// load localsite from neighborhood.org), but says in the console why sign-in may not stay signed in there.
function warnCrossSiteSession(apiUrl) {
  var apiHost;
  try { apiHost = new URL(apiUrl, location.href).hostname; } catch (e) { return; }
  var site = function (host) { return host.split('.').slice(-2).join('.'); }; // e.g. cloud.model.earth -> model.earth
  if (site(apiHost) === site(location.hostname)) return;
  console.warn('Sign-in: the session cookie is set by ' + apiHost + ', a different site from ' + location.hostname + ', and browsers often block cross-site (third-party) cookies, so sign-in may not stay signed in on this page.');
}

// Adds a site's own sign-in button to the account panel when support/site/config.yaml names one at the top level,
// e.g. accountButton: "Outlook". Each name maps to the script that draws its button.
var ACCOUNT_BUTTON_SCRIPTS = {
  Outlook: '/display/team/outlook-button.js' // Microsoft sign-in (display repo)
};
function initAccountButton() {
  if (typeof window.loadWebrootYaml !== 'function') { return; }
  window.loadWebrootYaml().then(function (result) {
    var m = result && result.text && result.text.match(/^accountButton:\s*["']?([^"'#\r\n]*?)["']?\s*(?:#.*)?$/m);
    var script = m && ACCOUNT_BUTTON_SCRIPTS[m[1].trim()];
    if (!script) { return; }
    var webRoot = (typeof local_app !== 'undefined' && local_app.web_root) ? local_app.web_root() : '';
    loadScript(webRoot + script);
  });
}

// Adds the voice widget (engine/js/voice-chat.js) to pages with #fullscreen when support/site/config.yaml names its
// script at the top level, e.g. fullscreenVoice: /engine/js/voice-chat.js. Its canvas and floating words fill
// #fullscreen, and its controls sit in its lower right, 12px up, scrolling with it (project/goals moves its photo
// credit up above them). The play button (#earthPlayPauseButton) moves into them, where it also pauses
// Claude's voice and motion while Claude replies. Claude's floating words also show over the Earth map, which stays
// in view beneath them (data-words-stay, placeEarthDisplay()). With data-voice="local" on #fullscreen (engine/index.html),
// only on localhost, with view=local, in dev mode or on a site with a backend for Claude's replies (agentsLocal()).
function initFullscreenVoice() {
  if (typeof window.loadWebrootYaml !== 'function') { return; }
  window.loadWebrootYaml().then(function (result) {
    var m = result && result.text && result.text.match(/^fullscreenVoice:\s*["']?([^"'#\r\n]*?)["']?\s*(?:#.*)?$/m);
    var src = m && m[1].trim();
    if (!src) { return; }
    waitForElm('#fullscreen').then(function () {
      var fullscreen = document.getElementById('fullscreen');
      if (window.VoiceChat || document.querySelector('script[src*="voice-chat"]')) { return; } // The page loads it itself
      if (fullscreen.getAttribute('data-voice') === 'local' && !agentsLocal()) { return; }
      var script = document.createElement('script');
      script.src = webrootPath(src);
      var names = voiceAgentNames(result);
      if (names) { script.dataset.agentName = names; }
      voiceNamedBySite = true;
      script.dataset.target = '#fullscreen';
      script.dataset.uiBottom = '12';
      script.dataset.playButton = '#earthPlayPauseButton';
      document.head.appendChild(script);
    });
  });
}

// The voice widget's names for the current site: agent_name in its support/site/config.yaml entry, a comma-separated list
// whose first is the name shown, such as "Little Bird, Sparrow" for maestro (engine/js/voice-chat.js, data-agent-name).
// Empty for the widget's default, Claude.
function voiceAgentNames(config) {
  var sites = (config && config.sites) || {};
  var id = typeof getModelsite === 'function' ? getModelsite() : '';
  var site = sites[id] || sites[config && config.default] || {};
  return site.agent_name ? String(site.agent_name).trim() : '';
}
// When the site changes (the #modelsite menu, or support/site/config.yaml settling it), the widget takes its names, if
// initFullscreenVoice() added it. A page that loads the widget itself keeps the name it gives it.
var voiceNamedBySite = false;
document.addEventListener('modelsiteChanged', function () {
  if (!voiceNamedBySite || !window.VoiceChat || typeof window.VoiceChat.setNames !== 'function' || typeof window.loadWebrootYaml !== 'function') { return; }
  window.loadWebrootYaml().then(function (config) { window.VoiceChat.setNames(voiceAgentNames(config)); });
});

// Play mode: while a voice conversation is under way (from "Ok Claude" or a typed question until "Thanks", a quiet spell or
// the voice being turned off), <html> carries .playMode, and elements with .hideInPlayMode step aside for Claude's
// floating words (base.css). Heard in the capture phase, since voice-chat.js's events don't bubble up from #fullscreen.
document.addEventListener('voice-chat:state', function (e) {
  var state = e.detail && e.detail.state;
  document.documentElement.classList.toggle('playMode', state === 'listening' || state === 'thinking' || state === 'speaking');
}, true);

// Page tools: what an agent can change on the page, mostly through the hash (goHash()). The voice widget
// (engine/js/voice-chat.js) lists them to Claude with each question and runs the ones its reply picks. Each tool is an
// MCP tool (name, description, inputSchema as JSON Schema) plus execute(input), the shape WebMCP's
// document.modelContext.registerTool() takes, so a browser's own agent can use them too where WebMCP is on.
// execute returns a short sentence saying what changed, or throws with what was wrong.
window.pageTools = window.pageTools || [];
function registerPageTool(tool) {
  window.pageTools = window.pageTools.filter(function (t) { return t.name !== tool.name; }).concat(tool);
  var context = document.modelContext || navigator.modelContext;
  if (context && typeof context.registerTool === 'function') {
    try { context.registerTool(tool); } catch (e) { consoleLog('registerTool ' + tool.name + ': ' + e.message); }
  }
}
window.registerPageTool = registerPageTool;

// The Earth map's tools are on every page, since any page can show the map. Their options come from earth-filters.js,
// loaded once the voice widget is first used. window.pageToolsLoading lets the widget wait for them before asking.
function loadEarthTools() {
  if (window.pageToolsLoading) return window.pageToolsLoading;
  window.pageToolsLoading = new Promise(function (resolve) {
    loadScript(theroot + 'js/earth-filters.js', function () {
      waitForVariable('EarthFilters', function () { registerEarthTools(); resolve(); });
    });
  });
  return window.pageToolsLoading;
}
document.addEventListener('voice-chat:state', loadEarthTools, true);

function registerEarthTools() {
  var EF = window.EarthFilters, o = EF && EF.options;
  if (!o) return;
  var names = function (list) { return list.map(function (x) { return x.name; }); };
  var plain = function (text) { return String(text).replace(/<\/?sub>/g, ''); };
  var allOverlays = [];
  var overlayLines = Object.keys(o.overlays).map(function (mode) {
    return mode + ': ' + o.overlays[mode].map(function (x) {
      if (allOverlays.indexOf(x.name) < 0) allOverlays.push(x.name);
      return x.name + ' (' + plain(x.title) + ')';
    }).join(', ');
  });
  var modeOf = function (overlay) {
    return Object.keys(o.overlays).find(function (mode) { return names(o.overlays[mode]).indexOf(overlay) >= 0; });
  };
  var check = function (field, value, list) {
    if (value !== undefined && list.indexOf(value) < 0) throw new Error('Unknown ' + field + ' "' + value + '". Use one of: ' + list.join(', '));
  };
  var POINT_RE = /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/;
  var CENTER_RE = /^-?\d+(\.\d+)?,-?\d+(\.\d+)?(,\d+(\.\d+)?)?$/;
  var STEP_MS = 3 * 3600000;

  registerPageTool({
    name: 'show_earth',
    description: 'Shows the Earth map (earth.nullschool.net) on this page, with current, forecast or past wind, weather, ocean, '
      + 'air quality and space data, by setting the page hash (#geoview=earth&earth=...). Use it when the person asks about '
      + 'wind, temperature, rain, humidity, storms, ocean currents, waves, sea temperature, air quality, smoke, dust, gases or '
      + 'the aurora, or asks to see the globe or the map somewhere. Fields left out keep what the map shows now. The map shows '
      + 'the data, but you can\'t read values from it, so say what is now on screen rather than giving readings.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: {type: 'string', enum: names(o.modes), description: 'air (wind, temperature, rain, humidity), ocean, chem (gases), particulates (PM2.5, dust, smoke), space (aurora) or bio (coral bleaching).'},
        overlay: {type: 'string', enum: allOverlays, description: 'The data the map colors in. Each mode has its own, and the mode follows the overlay. ' + overlayLines.join('; ') + '.'},
        animation: {type: 'string', enum: names(o.animations), description: 'The flow animated over it: wind (air and the other modes), or currents or primary_waves (ocean).'},
        height: {type: 'string', enum: names(o.heights), description: 'Height for wind and air data: surface, or a pressure level. 850hPa is about 1.5 km up, 500hPa about 5.5 km, 250hPa the jet stream.'},
        time: {type: 'string', description: 'current, or a UTC time such as 2026-11-26T12:00Z for a forecast (up to 5 days ahead) or a past date (from 2013). Rounded to 3 hours.'},
        center: {type: 'string', description: 'Where the globe faces and how close: longitude,latitude,scale, such as -67.66,31.71,913. Scale 900 shows the whole globe, about 2500 a continent, 5000 a large country, 10000 a state, 40000 a city.'},
        projection: {type: 'string', enum: names(o.projections), description: 'Map projection. orthographic is the globe; equirectangular and patterson show the whole world flat.'},
        location: {type: 'string', description: 'longitude,latitude of a spot to mark on the map, such as a city asked about.'},
        annotation: {type: 'string', enum: names(o.annotations), description: 'fires shows active fires.'},
        grid: {type: 'boolean', description: 'Show the latitude and longitude grid.'},
        animate: {type: 'boolean', description: 'false pauses the animation.'}
      },
      additionalProperties: false
    },
    execute: function (input) {
      input = input || {};
      check('mode', input.mode, names(o.modes));
      check('overlay', input.overlay, allOverlays);
      check('animation', input.animation, names(o.animations));
      check('height', input.height, names(o.heights));
      check('projection', input.projection, names(o.projections));
      check('annotation', input.annotation, names(o.annotations));
      var state = EF.parseHash(getHash().earth || EF.defaultHash);
      var mode = input.mode || (input.overlay && names(o.overlays[state.mode] || []).indexOf(input.overlay) < 0 ? modeOf(input.overlay) : state.mode);
      var modeChanged = mode !== state.mode;
      state.mode = mode;
      if (input.animation) state.animation = input.animation;
      else if (modeChanged) state.animation = mode === 'ocean' ? 'currents' : 'wind';
      if (mode !== 'ocean') state.animation = 'wind';
      else if (state.animation === 'wind') state.animation = 'currents';
      if (input.height) state.height = input.height;
      var overlays = names(o.overlays[mode] || []);
      if (input.overlay) state.overlay = input.overlay;
      else if (modeChanged) state.overlay = overlays[0];
      if (overlays.indexOf(state.overlay) < 0) state.overlay = overlays[0];
      if (input.time !== undefined) {
        if (String(input.time).toLowerCase() === 'current') {
          state.time = null;
        } else {
          var when = new Date(input.time);
          if (isNaN(when)) throw new Error('Unknown time "' + input.time + '". Use current or a UTC time such as 2026-11-26T12:00Z');
          state.time = new Date(Math.round(when.getTime() / STEP_MS) * STEP_MS);
        }
      }
      if (input.projection) state.projection = input.projection;
      if (input.center !== undefined) {
        var center = String(input.center).replace(/\s+/g, '');
        if (!CENTER_RE.test(center)) throw new Error('Unknown center "' + input.center + '". Use longitude,latitude,scale such as -67.66,31.71,913');
        state.orientation = center;
        if (!state.projection) state.projection = 'orthographic';
      }
      if (input.location !== undefined) {
        var spot = String(input.location).replace(/\s+/g, '');
        if (spot && !POINT_RE.test(spot)) throw new Error('Unknown location "' + input.location + '". Use longitude,latitude');
        state.spotlight = spot || null;
      }
      if (input.annotation) state.annotation = input.annotation;
      if (typeof input.grid === 'boolean') state.showGrid = input.grid;
      if (typeof input.animate === 'boolean') state.animationEnabled = input.animate;
      var earth = EF.formatHash(state);
      goHash({'geoview': 'earth', 'earth': earth});
      return 'The Earth map shows ' + earth;
    }
  });

  registerPageTool({
    name: 'hide_earth',
    description: 'Closes the Earth map, as its close button does. Use it when the person asks to close or hide the map or the globe.',
    inputSchema: {type: 'object', properties: {}, additionalProperties: false},
    execute: function () {
      var close = document.getElementById('earthClose');
      if (!close || !close.getClientRects().length) return 'The Earth map isn\'t showing.';
      close.click();
      return 'The Earth map is closed.';
    }
  });
}

function showAuthModal() {
  if (typeof window.authModal !== 'undefined' && window.authModal) {
    window.authModal.show();
    return;
  }
  resolveAuthConfig(function (cfg) {
    if (cfg.enabled === false) {
      consoleLog('[Auth] sign-in disabled in support/site/config.yaml');
      return;
    }
    // The auth modal reads window.AUTH_API_URL for its OAuth + session calls.
    if (cfg.api_url) { window.AUTH_API_URL = cfg.api_url; }
    loadScript(cfg.modal_url, function () {
      if (window.authModal) { window.authModal.show(); }
    });
  });
}

// ========================================
// Panel Menu Toggle System
// ========================================

/**
 * Builds menu configuration based on panel type
 * @param {string} panelType - Type of panel (Content, List, Map)
 * @param {string} panelId - ID of the panel element
 * @param {string} datasourcePath - Path for datasource insights link (optional)
 * @returns {Array} Array of menu item objects
 */
function buildMenuConfig(panelType, panelId, datasourcePath = '', panelLabel = '') {
  const menuItems = [];
  const effectivePanelLabel = panelLabel || panelType;

  // Expand/Collapse item (label updated dynamically)
  menuItems.push({
    label: `Expand ${effectivePanelLabel}`,
    action: 'expand',
    icon: 'open_in_full'
  });

  // Hide item
  menuItems.push({
    label: `Hide ${effectivePanelLabel}`,
    action: 'hide',
    icon: 'visibility_off'
  });

  // Panel-specific items
  if (panelType === 'Content') {
    // Put close action at top, followed by a separator
    menuItems.push({ label: 'Close Map View', action: 'closemapview', icon: '', display: 'none', class: 'filterFieldMenuClose' });
    menuItems.push({ divider: true });
    // Then all existing filter menu items
    menuItems.push({ label: 'Earth', action: 'earth', icon: '', hasCheck: true });
    menuItems.push({ label: 'Countries', action: 'countries', icon: '', hasCheck: true });
    menuItems.push({ label: 'States', action: 'state', icon: '', hasCheck: true });
    menuItems.push({ label: 'Counties', action: 'county', icon: '', hasCheck: true });
    menuItems.push({ label: 'Topics', action: 'topics', icon: '', hasCheck: true });
    menuItems.push({ divider: true });
    menuItems.push({ label: 'About Filters', action: 'aboutfilters', icon: '', isLink: true });
    menuItems.push({ label: 'Hide Filter Bar', action: 'hidefilters', icon: '' });
    menuItems.push({ label: 'Close App View', action: 'closeappview', icon: '', display: 'none', class: 'filterFieldMenuClose' });
  } else if (panelType === 'List') {
    // Add separator then Inspect and List Insights
    menuItems.push({ divider: true });
    menuItems.push({
      label: 'Inspect',
      action: 'inspect',
      icon: 'bug_report',
      hasCheck: true
    });
    menuItems.push({
      label: `${panelType} Insights`,
      action: 'link',
      icon: 'insights',
      href: webrootPath(`/team/projects/#path=${datasourcePath}`),
      display: 'none',
      class: 'local'
    });
  } else if (panelType === 'View' || panelType === 'Details') {
    // Add Start Tour first
    menuItems.unshift({
      label: 'Start Tour',
      action: 'starttour',
      icon: 'play_circle'
    });

    // Add separator then View Insights link (local only)
    menuItems.push({ divider: true });
    menuItems.push({
      label: 'View Insights',
      action: 'link',
      icon: 'insights',
      href: webrootPath(`/team/projects/#path=${datasourcePath}`),
      display: 'none',
      class: 'local'
    });
  }
  // Map type has no additional items

  return menuItems;
}

/**
 * Sets the panel toggle icon
 * @param {string} holderId - ID of the toggle holder element
 * @param {string} iconName - Name of the icon (arrow_right or arrow_drop_down_circle)
 */
function setPanelToggleIcon(holderId, iconName) {
  const holder = document.getElementById(holderId);
  if (!holder) return;

  const iconElement = holder.querySelector('[id$="MenuToggleIcon"]');
  const circleElement = holder.querySelector('.material-icons:not([id])');

  if (!iconElement) return;

  iconElement.textContent = iconName;

  if (iconName === 'arrow_right') {
    iconElement.style.fontSize = '18px';
    iconElement.style.transform = 'translate(-50%, -50%)';
    if (circleElement) {
      circleElement.style.display = '';
      circleElement.style.fontSize = '24px';
      circleElement.style.transform = 'translate(-50%, -50%)';
    }
  } else if (iconName === 'arrow_drop_down_circle') {
    iconElement.style.fontSize = '24px';
    iconElement.style.transform = 'translate(-50%, -50%)';
    if (circleElement) {
      circleElement.style.display = 'none';
    }
  }
}

/**
 * Refreshes the panel toggle icon based on menu visibility
 * @param {string} holderId - ID of the toggle holder element
 * @param {string} panelId - ID of the panel element
 */
function refreshPanelToggleIcon(holderId, panelId) {
  const menu = document.getElementById(panelId + 'Menu');
  if (!menu) return;

  const isMenuVisible = menu.style.display !== 'none';
  setPanelToggleIcon(holderId, isMenuVisible ? 'arrow_drop_down_circle' : 'arrow_right');
}

/**
 * Gets panel menu options for a panel ID
 * @param {string} panelId - ID of the panel element
 * @returns {Object} Panel menu options
 */
function getPanelMenuOptions(panelId) {
  if (!window.panelMenuOptions) return {};
  return window.panelMenuOptions[panelId] || {};
}

/**
 * Gets panel label for menu text
 * @param {string} panelId - ID of the panel element
 * @param {string} panelType - Type of panel (Content, List, Map)
 * @returns {string} Panel label for text
 */
function getPanelLabel(panelId, panelType) {
  const options = getPanelMenuOptions(panelId);
  return options.panelLabel || panelType;
}

/**
 * Finds and expands/collapses sibling panels
 * @param {string} panelId - ID of the panel that was toggled
 * @param {boolean} isExpanding - True if expanding, false if collapsing
 */
function toggleSiblingPanels(panelId, isExpanding) {
  const panel = document.getElementById(panelId);
  if (!panel) return;

  const myparent = panel.getAttribute('myparent');
  if (!myparent) return;

  const parentContainer = document.getElementById(myparent);
  if (!parentContainer) return;

  // Find all sibling panels with myparent attribute in the same parent
  const allPanelsWithParent = document.querySelectorAll(`[myparent="${myparent}"]`);
  const siblingPanels = Array.from(allPanelsWithParent).filter(sibling => sibling.id !== panelId);

  siblingPanels.forEach(sibling => {
    const siblingId = sibling.id;

    // Check if sibling is already in the correct state
    const siblingMyparent = sibling.getAttribute('myparent');
    const siblingOriginalParent = siblingMyparent ? document.getElementById(siblingMyparent) : null;
    const siblingIsExpanded = siblingOriginalParent && !siblingOriginalParent.contains(sibling);

    // Only toggle if sibling is in opposite state
    if (isExpanding && !siblingIsExpanded) {
      // Expand sibling
      if (window.listingsApp && typeof window.listingsApp.myHero === 'function') {
        const mockButton = document.createElement('button');
        mockButton.setAttribute('mywidgetpanel', siblingId);
        mockButton.className = 'fullscreen-toggle-btn';

        const syntheticEvent = new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          view: window
        });

        Object.defineProperty(syntheticEvent, 'target', {
          value: mockButton,
          enumerable: true
        });

        const originalEvent = window.event;
        window.event = syntheticEvent;

        window.listingsApp.myHero();

        window.event = originalEvent;
      }
    } else if (!isExpanding && siblingIsExpanded) {
      // Collapse sibling
      if (window.listingsApp && typeof window.listingsApp.myHero === 'function') {
        const mockButton = document.createElement('button');
        mockButton.setAttribute('mywidgetpanel', siblingId);
        mockButton.className = 'fullscreen-toggle-btn';

        const syntheticEvent = new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          view: window
        });

        Object.defineProperty(syntheticEvent, 'target', {
          value: mockButton,
          enumerable: true
        });

        const originalEvent = window.event;
        window.event = syntheticEvent;

        window.listingsApp.myHero();

        window.event = originalEvent;
      }
    }

    // Update sibling menu labels
    setTimeout(() => {
      const siblingMenu = document.getElementById(siblingId + 'Menu');
      if (siblingMenu) {
        // Determine panel type from menu or default to generic
        let siblingType = 'Panel';
        if (siblingId.includes('map')) siblingType = 'Map';
        else if (siblingId.includes('Details')) siblingType = 'List';
        else if (siblingId.includes('Gallery')) siblingType = 'Content';

        updateMenuLabels(siblingId + 'Menu', siblingId, siblingType);
        refreshPanelToggleIcon(siblingId + 'MenuControl', siblingId);
      }
    }, 100);
  });
}

/**
 * Updates menu labels based on panel state
 * @param {string} menuId - ID of the menu element
 * @param {string} panelId - ID of the panel element
 * @param {string} panelType - Type of panel (Content, List, Map)
 */
function updateMenuLabels(menuId, panelId, panelType) {
  const menu = document.getElementById(menuId);
  const panel = document.getElementById(panelId);
  if (!menu || !panel) return;
  const panelLabel = getPanelLabel(panelId, panelType);
  const menuOptions = getPanelMenuOptions(panelId);
  const expandBehavior = menuOptions.expandBehavior || (panelType === 'View' ? 'fullscreen' : 'hero');

  // Check if panel is in hero container (expanded) or fullscreen mode
  let isExpanded = panel.dataset && panel.dataset.menuExpanded === 'true' ? true : false;

  if (typeof menuOptions.isExpanded === 'function') {
    isExpanded = !!menuOptions.isExpanded(panel, panelId, panelType);
  } else if (expandBehavior === 'fullscreen') {
    // For fullscreen-style panels, use fullscreen state and fullscreen button visibility.
    const reduceBtn = document.querySelector('.reduceFromFullscreen');
    const reduceBtnVisible = !!(reduceBtn && getComputedStyle(reduceBtn).display !== 'none');
    isExpanded = !!document.fullscreenElement ||
                 document.body.classList.contains('fullscreenMode') ||
                 document.documentElement.classList.contains('fullscreenMode') ||
                 reduceBtnVisible;
  } else {
    // Generic approach: check if panel has been moved from its original parent
    const myparent = panel.getAttribute('myparent');
    if (myparent) {
      const originalParent = document.getElementById(myparent);
      // Panel is expanded if it's NOT in its original parent
      if (!panel.dataset || panel.dataset.menuExpanded === undefined) {
        isExpanded = originalParent && !originalParent.contains(panel);
      }
    } else {
      // Fallback: check if in any hero container (for panels without myparent attribute)
      const heroContainers = ['widgetHero', 'detailHero'].map(id => document.getElementById(id)).filter(Boolean);
      if (!panel.dataset || panel.dataset.menuExpanded === undefined) {
        isExpanded = heroContainers.some(hero => hero.contains(panel) && hero.style.display !== 'none');
      }
    }
  }

  // Find expand/collapse menu item
  const expandItem = menu.querySelector('[data-action="expand"], [data-action="collapse"]');
  if (expandItem) {
    const iconElement = expandItem.querySelector('.material-icons');
    if (isExpanded) {
      expandItem.childNodes.forEach(node => {
        if (node.nodeType === 3) { // Text node
          node.textContent = `Collapse ${panelLabel}`;
        }
      });
      if (iconElement) iconElement.textContent = 'close_fullscreen';
      expandItem.setAttribute('data-action', 'collapse');
    } else {
      expandItem.childNodes.forEach(node => {
        if (node.nodeType === 3) { // Text node
          node.textContent = `Expand ${panelLabel}`;
        }
      });
      if (iconElement) iconElement.textContent = 'open_in_full';
      expandItem.setAttribute('data-action', 'expand');
    }
  }
}

// Tour speed: a multiple of the original pace (1), from localStorage tourSpeed, chosen in a page's
// speed menu (e.g. #tourSpeedSelect in requests/engine). Defaults to 0.5, half the original pace.
// Scales the default stop time here and, in team/js/map.js, the detail map's glide and the gallery's image changes.
const TOUR_SPEEDS = [0.25, 0.5, 0.75, 1, 1.5, 2];
function tourSpeed() {
  let speed = NaN;
  try { speed = parseFloat(localStorage.getItem('tourSpeed')); } catch (e) {}
  return TOUR_SPEEDS.includes(speed) ? speed : 0.5;
}
window.tourSpeed = tourSpeed;

// Per Location: how long the tour stays at each location, from localStorage tourPerLocation, chosen in a page's
// menu (e.g. #tourPerLocationSelect in requests/engine): 12, 20, 30 or 60 seconds, or "images" (the default) to stay
// while the location's image gallery shows each of its images once (11 seconds at the original pace without images).
// Never shorter than a page reports the stop needs, e.g. for the detail map's glide (setTourStopInfo).
const TOUR_PER_LOCATION = ['12', '20', '30', '60', 'images'];
function tourPerLocation() {
  let value = null;
  try { value = localStorage.getItem('tourPerLocation'); } catch (e) {}
  return TOUR_PER_LOCATION.includes(value) ? value : 'images';
}
window.tourPerLocation = tourPerLocation;

// A page reports what it knows of the current stop, which can come after the stop's advance was scheduled:
// minMs (the least time the stop needs) and imagesMs (the time for its images to each show once).
// team/js/map.js reports both. The advance is rescheduled to match.
function setTourStopInfo(info) {
  const id = typeof getHash === 'function' ? getHash().id : null;
  if (!tourState.stopInfo || tourState.stopInfo.id !== id) tourState.stopInfo = { id };
  Object.assign(tourState.stopInfo, info);
  scheduleTourAdvance();
}
window.setTourStopInfo = setTourStopInfo;

// Time at the current stop, from Per Location and the stop's reported needs
function tourStopMs() {
  const id = typeof getHash === 'function' ? getHash().id : null;
  const info = tourState.stopInfo && tourState.stopInfo.id === id ? tourState.stopInfo : {};
  const per = tourPerLocation();
  const wanted = per === 'images' ? (info.imagesMs || 11000 / tourSpeed()) : Number(per) * 1000;
  return Math.max(wanted, info.minMs || 0);
}

// Advances the tour once the current stop's time has passed since it started
function scheduleTourAdvance() {
  const id = typeof getHash === 'function' ? getHash().id : null;
  if (!tourState.isPlaying || !tourState.stopStartedAt || tourState.stopId !== id) return;
  if (tourState.timeoutId) clearTimeout(tourState.timeoutId);
  const remaining = Math.max(0, tourStopMs() - (Date.now() - tourState.stopStartedAt));
  tourState.timeoutId = setTimeout(() => advanceTour(tourState.panelId), remaining);
}

// Moves the tour to the next location, looping back to the first
function advanceTour(panelId) {
  // Check if detailplay is still in hash (user might have removed it)
  const currentHash = (typeof getHash === 'function') ? getHash() : {};
  if (!currentHash.detailplay || currentHash.detailplay !== 'true') {
    // User removed detailplay, stop the tour
    stopTour(panelId);
    return;
  }

  tourState.currentIndex++;

  if (tourState.currentIndex >= tourState.listingIds.length) {
    // Tour completed, loop back to start
    tourState.currentIndex = 0;
  }

  if (typeof goHash === 'function') {
    goHash({ id: tourState.listingIds[tourState.currentIndex], detailplay: 'true', view: currentHash.view || '' });
  }
}

// Tour state management
window.tourState = {
  isPlaying: false,
  currentIndex: -1,
  listingIds: [],
  timeoutId: null,
  panelId: null
};
const tourState = window.tourState;

/**
 * Toggles tour play/pause
 * @param {string} panelId - ID of the panel
 * @param {Object} startHash - Optional hash values sent with the tour's first stop when starting
 */
function toggleTour(panelId, startHash = {}) {
  if (tourState.isPlaying) {
    stopTour(panelId);
  } else {
    startTour(panelId, false, startHash);
  }
}

/**
 * Starts the tour
 * @param {string} panelId - ID of the panel
 * @param {boolean} isReload - Whether this is a reload/resume from hash
 * @param {Object} startHash - Optional hash values sent in the same goHash call as the first stop (e.g. { detailfull: 'true' })
 */
function startTour(panelId, isReload = false, startHash = {}) {
  const menuOptions = (typeof getPanelMenuOptions === 'function') ? getPanelMenuOptions(panelId) : {};
  let listingIds = [];

  if (menuOptions && typeof menuOptions.getTourListingIds === 'function') {
    const customIds = menuOptions.getTourListingIds({ panelId, isReload });
    if (Array.isArray(customIds)) {
      listingIds = customIds.filter(id => id);
    }
  }

  if (!listingIds.length) {
    const listingCards = document.querySelectorAll('.listing-card[data-listing-id]');
    listingIds = Array.from(listingCards)
      .map(card => card.getAttribute('data-listing-id'))
      .filter(id => id);
  }

  tourState.listingIds = listingIds;

  if (tourState.listingIds.length === 0) {
    // Play clicked before the listings loaded: start once the first listing card appears
    if (!isReload && !tourState.waitingForListings && typeof waitForElm === 'function') {
      tourState.waitingForListings = true;
      waitForElm('.listing-card[data-listing-id]').then(() => {
        tourState.waitingForListings = false;
        if (!tourState.isPlaying) startTour(panelId, false, startHash);
      });
      return;
    }
    console.warn('No listings available for tour');
    return;
  }

  // Clear any existing timeout first to prevent multiple timers
  if (tourState.timeoutId) {
    clearTimeout(tourState.timeoutId);
    tourState.timeoutId = null;
  }

  tourState.isPlaying = true;
  tourState.panelId = panelId;

  // Update icon to pause - with retry to ensure element exists
  const setIconWithRetry = (retries = 5) => {
    const iconElement = document.getElementById(panelId + 'MenuToggleIcon');
    if (iconElement) {
      updateTourIcon(panelId, 'pause');
    } else if (retries > 0) {
      setTimeout(() => setIconWithRetry(retries - 1), 100);
    }
  };
  setIconWithRetry();

  if (isReload) {
    // Reloading from hash - find current id and resume from there
    const hash = (typeof getHash === 'function') ? getHash() : {};
    const currentId = hash.id;

    if (currentId) {
      // Find the index of the current id
      const currentIdx = tourState.listingIds.indexOf(currentId);
      tourState.currentIndex = currentIdx >= 0 ? currentIdx : 0;
    } else {
      tourState.currentIndex = 0;
    }

    // Don't navigate - already on the correct id.
    // Each slide schedules its own advance when it loads (scheduleTourAdvance). A repeat call for the same
    // slide keeps the time it started.
    if (tourState.stopId !== currentId) {
      tourState.stopId = currentId;
      tourState.stopStartedAt = Date.now();
    }
    scheduleTourAdvance();
  } else {
    // Fresh start from clicking "Start Tour" - continue from current position
    const hash = (typeof getHash === 'function') ? getHash() : {};
    const currentId = hash.id;
    const startTourAtFirstListing = !!(menuOptions && menuOptions.startTourAtFirstListing);

    if (startTourAtFirstListing) {
      tourState.currentIndex = -1;
    } else if (currentId) {
      // Find the index of the current id
      const currentIdx = tourState.listingIds.indexOf(currentId);
      tourState.currentIndex = currentIdx >= 0 ? currentIdx : -1;
    } else {
      // No current id, start from beginning
      tourState.currentIndex = -1;
    }

    // Immediately advance to next item
    tourState.currentIndex++;
    if (tourState.currentIndex >= tourState.listingIds.length) {
      tourState.currentIndex = 0;
    }

    if (typeof goHash === 'function') {
      const currentHash = getHash();
      goHash({ ...startHash, id: tourState.listingIds[tourState.currentIndex], detailplay: 'true', view: currentHash.view || '' });
    }

    // Note: The page reload will trigger startTour(panelId, true) which will set the timeout
    // No need to set timeout here as the reload case handles it
  }
}

// Make startTour globally accessible
window.startTour = startTour;

/**
 * Stops the tour
 * @param {string} panelId - ID of the panel
 */
function stopTour(panelId) {
  tourState.isPlaying = false;
  tourState.stopId = null; // resuming starts the stop's time over

  if (tourState.timeoutId) {
    clearTimeout(tourState.timeoutId);
    tourState.timeoutId = null;
  }

  // Update icon back to arrow
  updateTourIcon(panelId, 'arrow');

  // Lets the map halt a glide in motion (team/js/map.js)
  document.dispatchEvent(new CustomEvent('tourStopped', { detail: { panelId } }));

  // Remove detailplay from hash
  if (typeof goHash === 'function') {
    goHash({ detailplay: '' });
  }
}

// Make stopTour globally accessible
window.stopTour = stopTour;

/**
 * Updates the tour icon
 * @param {string} panelId - ID of the panel
 * @param {string} iconType - 'pause' or 'arrow'
 */
function updateTourIcon(panelId, iconType) {
  syncTourPlayButtons(panelId, iconType);

  const iconElement = document.getElementById(panelId + 'MenuToggleIcon');
  const circleElement = document.querySelector(`#${panelId}MenuControl .material-icons:not([id])`);

  if (!iconElement) return;

  if (iconType === 'pause') {
    iconElement.textContent = 'pause';
    iconElement.style.fontSize = '24px';
    iconElement.style.transform = 'translate(-50%, -50%)';
    iconElement.classList.add('pause-icon');
    if (circleElement) circleElement.style.display = 'none';
  } else {
    iconElement.textContent = 'arrow_right';
    iconElement.style.fontSize = '18px';
    iconElement.style.transform = 'translate(-50%, -50%)';
    iconElement.classList.remove('pause-icon');
    if (circleElement) {
      circleElement.style.display = '';
      circleElement.style.transform = 'translate(-50%, -50%)';
    }
  }

  // Update menu label
  const menu = document.getElementById(panelId + 'Menu');
  if (menu) {
    const startTourItem = menu.querySelector('[data-action="starttour"]');
    if (startTourItem) {
      const iconEl = startTourItem.querySelector('.material-icons');
      const labelNode = Array.from(startTourItem.childNodes).find(node => node.nodeType === 3);

      if (iconType === 'pause') {
        if (iconEl) iconEl.textContent = 'pause_circle';
        if (labelNode) labelNode.textContent = 'Pause Tour';
      } else {
        if (iconEl) iconEl.textContent = 'play_circle';
        if (labelNode) labelNode.textContent = 'Start Tour';
      }
    }
  }
}

/**
 * Tour play buttons (.tour-play-button, e.g. #tourPlayButton in requests/engine) share the
 * "Start Tour" menu action (data-action="starttour"). data-tour-panel names the panel (default locationDetails).
 * Synced by updateTourIcon: a play arrow while stopped, a pause icon (class "playing") while touring.
 * @param {string} panelId - ID of the panel
 * @param {string} iconType - 'pause' or 'arrow'
 */
function syncTourPlayButtons(panelId, iconType) {
  const playing = iconType === 'pause';
  document.querySelectorAll('.tour-play-button').forEach(btn => {
    if ((btn.dataset.tourPanel || 'locationDetails') !== panelId) return;
    btn.classList.toggle('playing', playing);
    btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    btn.title = playing ? 'Pause Tour' : 'Start Tour';
    const icon = btn.querySelector('.material-icons');
    if (icon) icon.textContent = playing ? 'pause' : 'play_arrow';
  });
}
if (!window.tourPlayButtonsBound) {
  window.tourPlayButtonsBound = true;
  document.addEventListener('click', function(e) {
    const btn = e.target.closest('.tour-play-button');
    if (!btn) return;
    e.preventDefault();
    // data-tour-hash (e.g. "detailfull=true") adds hash values when the tour starts
    const startHash = Object.fromEntries(new URLSearchParams(btn.dataset.tourHash || ''));
    toggleTour(btn.dataset.tourPanel || 'locationDetails', startHash);
  });
}

/**
 * Handles panel menu actions
 * @param {string} action - Action to perform
 * @param {string} panelId - ID of the panel element
 * @param {string} panelType - Type of panel (Content, List, Map)
 */
function handlePanelAction(action, panelId, panelType) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  const menuOptions = getPanelMenuOptions(panelId);
  const expandBehavior = menuOptions.expandBehavior || (panelType === 'View' ? 'fullscreen' : 'hero');

  if (action === 'starttour') {
    toggleTour(panelId);
  } else if (action === 'expand' || action === 'collapse') {
    // Per-panel custom toggle behavior via passed options
    if (typeof menuOptions.toggleExpand === 'function') {
      menuOptions.toggleExpand(action, panelId, panelType);

      const siblingPanelId = menuOptions.siblingPanelId || panelId;
      const siblingPanel = document.getElementById(siblingPanelId);
      const siblingParentId = siblingPanel ? siblingPanel.getAttribute('myparent') : null;
      const siblingOriginalParent = siblingParentId ? document.getElementById(siblingParentId) : null;
      let isExpanding = false;
      if (typeof menuOptions.isExpanded === 'function') {
        isExpanding = !!menuOptions.isExpanded(panel, panelId, panelType);
      } else if (siblingOriginalParent && siblingPanel) {
        isExpanding = !siblingOriginalParent.contains(siblingPanel);
      }
      if (menuOptions.toggleSiblings !== false) {
        toggleSiblingPanels(siblingPanelId, isExpanding);
      }

      setTimeout(() => {
        updateMenuLabels(panelId + 'Menu', panelId, panelType);
        refreshPanelToggleIcon(panelId + 'MenuControl', panelId);
      }, 50);
    }
    // Fullscreen behavior for panels configured as fullscreen mode
    else if (expandBehavior === 'fullscreen') {
      const expandBtn = document.querySelector('.expandToFullscreen');
      const reduceBtn = document.querySelector('.reduceFromFullscreen');
      const expandVisible = !!(expandBtn && getComputedStyle(expandBtn).display !== 'none');
      const reduceVisible = !!(reduceBtn && getComputedStyle(reduceBtn).display !== 'none');

      if (action === 'expand') {
        if (expandBtn && expandVisible) {
          expandBtn.click();
        }
      } else if (action === 'collapse') {
        if (reduceBtn && reduceVisible) {
          reduceBtn.click();
        }
      }

      // Update menu labels after state change
      setTimeout(() => {
        updateMenuLabels(panelId + 'Menu', panelId, panelType);
        refreshPanelToggleIcon(panelId + 'MenuControl', panelId);
      }, 50);
    } else {
      // Original behavior for other panel types
      // Create a mock button element with mywidgetpanel attribute
      const mockButton = document.createElement('button');
      mockButton.setAttribute('mywidgetpanel', panelId);
      mockButton.className = 'fullscreen-toggle-btn';

      // Create a synthetic event with the mock button as target
      const syntheticEvent = new MouseEvent('click', {
        bubbles: true,
        cancelable: true,
        view: window
      });

      // Temporarily set window.event to our synthetic event with the button target
      Object.defineProperty(syntheticEvent, 'target', {
        value: mockButton,
        enumerable: true
      });

      // Store original event
      const originalEvent = window.event;
      window.event = syntheticEvent;

      // Call myHero to toggle expansion
      if (window.listingsApp && typeof window.listingsApp.myHero === 'function') {
        window.listingsApp.myHero();

        // Restore original event
        window.event = originalEvent;

        // Determine if we're expanding or collapsing
        const panel = document.getElementById(panelId);
        const myparent = panel ? panel.getAttribute('myparent') : null;
        const originalParent = myparent ? document.getElementById(myparent) : null;
        const isExpanding = originalParent && !originalParent.contains(panel);

        // Toggle sibling panels
        toggleSiblingPanels(panelId, isExpanding);

        // Update menu labels after state change
        setTimeout(() => {
          updateMenuLabels(panelId + 'Menu', panelId, panelType);
          refreshPanelToggleIcon(panelId + 'MenuControl', panelId);
        }, 50);
      }
    }
  } else if (action === 'hide') {
    // Hide panel and parent
    const myparent = panel.getAttribute('myparent');
    if (myparent) {
      const parentDiv = document.getElementById(myparent);
      if (parentDiv) {
        parentDiv.style.display = 'none';
      }
    }
    panel.style.display = 'none';

    // Close menu
    const menu = document.getElementById(panelId + 'Menu');
    if (menu) menu.style.display = 'none';
    refreshPanelToggleIcon(panelId + 'MenuControl', panelId);

    // Per-panel follow-up via passed options (e.g. map.js clears #id= when Details is hidden)
    if (typeof menuOptions.onHide === 'function') {
      menuOptions.onHide(panelId, panelType);
    }
  } else if (action === 'inspect') {
    // Toggle inspect mode
    if (!window.listingsApp) return;

    const isInspectMode = window.listingsApp.inspectMode || false;
    window.listingsApp.inspectMode = !isInspectMode;

    // Show placeholder immediately BEFORE any other processing
    if (window.listingsApp.inspectMode) {
      const listingsGrid = document.querySelector('.listings-grid');
      if (listingsGrid && !document.getElementById('inspect-debug-card')) {
        // Insert empty placeholder immediately
        const placeholderHtml = `
          <div class="listing-card" id="inspect-debug-card" style="background: #1a1a1a; color: #00ff00; border: 2px solid #00ff00; position: relative;">
            <div class="listing-content">
              <h3 class="listing-title" style="color: #00ff00; display: flex; justify-content: space-between; align-items: center;">
                <span>Debug Messages</span>
                <button id="close-inspect-debug" style="background: none; border: none; color: #00ff00; font-size: 24px; cursor: pointer; padding: 0; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center;" title="Close debug messages">&times;</button>
              </h3>
              <div id="inspect-debug-messages" style="font-family: 'Courier New', monospace; font-size: 12px; max-height: 400px; overflow-y: auto;">
                <div style="color: #00ff00; padding: 8px;">Loading messages...</div>
              </div>
            </div>
          </div>
        `;
        listingsGrid.insertAdjacentHTML('afterbegin', placeholderHtml);
      }
    }

    // Update menu item check state
    const menu = document.getElementById(panelId + 'Menu');
    if (menu) {
      const inspectItem = menu.querySelector('[data-action="inspect"]');
      const checkMark = inspectItem?.querySelector('.menuToggleCheck');
      if (checkMark) {
        checkMark.style.display = window.listingsApp.inspectMode ? 'inline' : 'none';
      }
    }

    // Populate with actual messages after showing placeholder
    if (window.listingsApp.inspectMode) {
      setTimeout(() => {
        if (window.listingsApp.populateDebugCard) {
          window.listingsApp.populateDebugCard();
        }
      }, 0);
    } else {
      // Hide debug card immediately
      const debugCard = document.getElementById('inspect-debug-card');
      if (debugCard) {
        debugCard.remove();
      }
    }
  }
}

/**
 * Creates and adds a panel menu toggle to a panel
 * @param {Object} options - Configuration options
 * @param {string} options.panelType - Type of panel (Content, List, Map)
 * @param {string} options.targetPanelId - ID of the target panel element
 * @param {string} options.containerSelector - CSS selector for where to insert the toggle
 * @param {Array} options.menuItems - Optional custom menu items (uses buildMenuConfig if not provided)
 * @param {string} options.datasourcePath - Path for datasource insights link (optional)
 * @param {string} options.menuPopupHolder - Optional CSS selector for where to render the menu popup (if not provided, menu is rendered next to toggle)
 * @returns {Object} Object with render(), destroy(), updateState() methods
 */
function addPanelMenu(options) {
  const {
    panelType,
    targetPanelId,
    containerSelector,
    menuItems,
    datasourcePath = '',
    inline = false,
    menuPopupHolder = '',
    onAction = null,
    panelLabel = '',
    expandBehavior = '',
    isExpanded = null,
    toggleExpand = null,
    siblingPanelId = '',
    toggleSiblings = true
  } = options;

  const resolvedExpandBehavior = expandBehavior || (panelType === 'View' ? 'fullscreen' : 'hero');
  const resolvedPanelLabel = panelLabel || panelType;
  const items = menuItems || buildMenuConfig(panelType, targetPanelId, datasourcePath, resolvedPanelLabel);

  const render = () => {
    const container = document.querySelector(containerSelector);
    if (!container) {
      console.warn(`Container not found: ${containerSelector}`);
      return;
    }

    // Generate toggle holder HTML
    let toggleHtml;
    if (inline) {
      // For inline containers (like search-fields-control), don't add positioning wrapper
      toggleHtml = `
        <div id="${targetPanelId}MenuControl" class="menuIconHolder menuToggleHolderInline"
             title="Panel menu">
          <i class="material-icons" style="position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); font-size:24px;">circle</i>
          <i id="${targetPanelId}MenuToggleIcon" class="material-icons"
             style="position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); font-size:18px;">arrow_right</i>
        </div>
      `;
    } else {
      // For absolute positioned containers
      const holderClass = panelType === 'Map' ? 'menuIconHolder menuToggleHolderMap' : 'menuIconHolder';
      toggleHtml = `
        <div style="position:absolute; right:8px; top:8px; z-index:1000;">
          <div id="${targetPanelId}MenuControl" class="${holderClass}"
               style="position:relative; display:inline-flex; align-items:center; justify-content:center; cursor:pointer;"
               title="Panel menu">
            <i class="material-icons circle-bg" style="position:absolute; left:50%; top:50%; transform:translate(-50%,-50%);">circle</i>
            <i id="${targetPanelId}MenuToggleIcon" class="material-icons menu-toggle-arrow"
               style="position:absolute; left:50%; top:50%; transform:translate(-50%,-50%);">arrow_right</i>
          </div>
        </div>
      `;
    }

    // Generate menu HTML
    const menuClass = inline ? 'menuToggleMenuInline' : 'menuToggleMenu';
    let menuHtml = `<div id="${targetPanelId}Menu" class="${menuClass}" style="display:none;">`;
    items.forEach(item => {
      if (item.divider) {
        menuHtml += '<div class="menuToggleDivider"></div>';
      } else {
        const displayStyle = item.display ? `display:${item.display};` : '';
        const className = item.class ? ` ${item.class}` : '';
        const dataAction = item.action ? ` data-action="${item.action}"` : '';

        if (item.href) {
          menuHtml += `<a href="${item.href}" class="menuToggleItem${className}"${dataAction} style="${displayStyle}">`;
        } else {
          menuHtml += `<div class="menuToggleItem${className}"${dataAction} style="${displayStyle}">`;
        }

        if (item.icon) {
          menuHtml += `<i class="material-icons">${item.icon}</i>`;
        }
        menuHtml += item.label;

        if (item.hasCheck) {
          menuHtml += '<span class="material-icons menuToggleCheck">check</span>';
        }

        if (item.href) {
          menuHtml += '</a>';
        } else {
          menuHtml += '</div>';
        }
      }
    });
    menuHtml += '</div>';

    // Insert into DOM
    if (menuPopupHolder) {
      // Insert toggle into the specified container
      container.insertAdjacentHTML('afterbegin', toggleHtml);

      // Insert menu into the popup holder container
      const popupContainer = document.querySelector(menuPopupHolder);
      if (popupContainer) {
        popupContainer.insertAdjacentHTML('afterbegin', menuHtml);
      } else {
        console.warn(`Menu popup holder not found: ${menuPopupHolder}`);
      }
    } else {
      // Insert both toggle and menu together (original behavior)
      container.insertAdjacentHTML('afterbegin', toggleHtml + menuHtml);
    }

    // Setup event listeners
    setupPanelMenuEvents(targetPanelId, panelType);
  };

  const destroy = () => {
    const holder = document.getElementById(targetPanelId + 'MenuControl');
    const menu = document.getElementById(targetPanelId + 'Menu');

    // Remove holder
    if (menuPopupHolder) {
      // When using popup holder, holder is always inserted directly
      if (holder) holder.remove();
    } else if (inline) {
      // For inline, only remove the holder itself
      if (holder) holder.remove();
    } else {
      // For absolute positioned, remove the wrapper div
      if (holder) holder.parentElement?.remove();
    }

    // Remove menu (always independent of holder when using menuPopupHolder)
    if (menu) menu.remove();
  };

  const updateState = () => {
    updateMenuLabels(targetPanelId + 'Menu', targetPanelId, panelType);
    refreshPanelToggleIcon(targetPanelId + 'MenuControl', targetPanelId);
  };

  if (typeof onAction === 'function') {
    if (!window.panelMenuCallbacks) window.panelMenuCallbacks = {};
    window.panelMenuCallbacks[targetPanelId] = onAction;
  }
  if (!window.panelMenuOptions) window.panelMenuOptions = {};
  window.panelMenuOptions[targetPanelId] = {
    panelType,
    panelLabel: resolvedPanelLabel,
    expandBehavior: resolvedExpandBehavior,
    isExpanded,
    toggleExpand,
    siblingPanelId,
    toggleSiblings
  };

  return { render, destroy, updateState };
}

/**
 * Sets up event listeners for a panel menu
 * @param {string} panelId - ID of the panel element
 * @param {string} panelType - Type of panel (Content, List, Map)
 */
function setupPanelMenuEvents(panelId, panelType) {
  const holderId = panelId + 'MenuControl';
  const menuId = panelId + 'Menu';

  // Toggle menu on holder click
  document.addEventListener('click', function(e) {
    const holder = e.target.closest(`#${holderId}`);
    if (!holder) return;
    e.stopPropagation();

    // Close any open search popup
    if (window.listingsApp && typeof window.listingsApp.closeSearchPopup === 'function') {
      window.listingsApp.closeSearchPopup();
    }

    // If tour is playing, clicking the holder toggles pause
    if (tourState.isPlaying && tourState.panelId === panelId) {
      toggleTour(panelId);
      return;
    }

    const menu = document.getElementById(menuId);
    if (!menu) return;

    const isVisible = menu.style.display !== 'none';

    // Close all other panel menus
    document.querySelectorAll('.menuToggleMenu, .menuToggleMenuInline').forEach(m => {
      if (m.id !== menuId) m.style.display = 'none';
    });

    // Toggle this menu
    menu.style.display = isVisible ? 'none' : 'block';

    // Update icon
    refreshPanelToggleIcon(holderId, panelId);

    // Update menu labels
    updateMenuLabels(menuId, panelId, panelType);
  });

  // Handle menu item clicks
  const menuClickHandler = function(e) {
    const target = e.target.closest(`#${menuId} .menuToggleItem[data-action]`);
    if (!target) return;
    const action = target.getAttribute('data-action');
    const href = target.getAttribute('href');

    if (action && !href) {
      e.preventDefault();
      let handled = false;
      if (window.panelMenuCallbacks && typeof window.panelMenuCallbacks[panelId] === 'function') {
        handled = window.panelMenuCallbacks[panelId](action, panelId, panelType) === true;
      }
      if (!handled) {
        handlePanelAction(action, panelId, panelType);
      }

      if (action === 'expand') {
        const panel = document.getElementById(panelId);
        if (panel) panel.dataset.menuExpanded = 'true';
      }
      if (action === 'collapse') {
        const panel = document.getElementById(panelId);
        if (panel) panel.dataset.menuExpanded = 'false';
      }

      // Close menu after action
      const menu = document.getElementById(menuId);
      if (menu) menu.style.display = 'none';
      // Refresh icon after action (expand/collapse may update layout)
      setTimeout(() => {
        refreshPanelToggleIcon(holderId, panelId);
        updateMenuLabels(menuId, panelId, panelType);
      }, 50);
    }
    // If href exists, let the link navigate normally
  };
  document.addEventListener('click', menuClickHandler);

  // Close menu when clicking outside
  document.addEventListener('click', function(e) {
    if (!e.target.closest(`#${holderId}, #${menuId}`)) {
      const menu = document.getElementById(menuId);
      if (menu && menu.style.display !== 'none') {
        menu.style.display = 'none';
        refreshPanelToggleIcon(holderId, panelId);
      }
    }
  });
}

// Universal top navigation offset.
// Tracks the combined height of fixed/sticky elements occupying the top of the viewport:
//   1. #main-header (sticky, gains height when #headerbar is visible)
//   2. #filterFieldsHolder when .filterFieldsHolderFixed is present
//   3. #local-header (non-sticky initial header) when it is still in the viewport
// Exposes window.topNavOffset (number, pixels) and the --top-nav-offset CSS custom property
// so any fixed element can use var(--top-nav-offset) without hardcoding header heights.
// Event sources: MutationObserver (attribute/class changes) + IntersectionObserver on
// #local-header (fires when it scrolls in/out of view). No scroll polling.
function initTopNavOffset() {
  // These may be null at call time if elements are injected dynamically; waitForElm
  // below will populate them once available and re-run computeTopNavOffset.
  var mainHeader = null;
  var filterHolder = null;

  function computeTopNavOffset() {
    var offset = 0;
    if (mainHeader) {
      offset += mainHeader.getBoundingClientRect().height;
    }
    if (filterHolder && filterHolder.classList.contains('filterFieldsHolderFixed')) {
      offset += filterHolder.offsetHeight;
    }
    // Always include the visible portion of #local-header (non-sticky page-load header).
    // Math.max ensures the offset never drops below local-header's bottom edge while it is
    // still in the viewport — prevents fixed navs from overlapping local-header content
    // when the filter bar first becomes sticky. When local-header is not visible,
    // lhBottom <= 0 and this has no effect.
    var lh = document.getElementById('local-header');
    if (lh) {
      var lhBottom = lh.getBoundingClientRect().bottom;
      if (lhBottom > offset) { offset = Math.round(lhBottom); }
    }
    window.topNavOffset = offset;
    document.documentElement.style.setProperty('--top-nav-offset', offset + 'px');
    var headerbarOffset = mainHeader ? Math.round(mainHeader.getBoundingClientRect().height) : 0;
    if (headerbarOffset === 0 && filterHolder && filterHolder.classList.contains('filterFieldsHolderFixed')) {
      headerbarOffset = filterHolder.offsetHeight;
    }
    document.documentElement.style.setProperty('--headerbar-offset', headerbarOffset + 'px');
    // #fullscreen fills the window below everything above it at the top of the page: the full header, and the
    // search filters (#mapFilters) when they show there. Measured only while the page is at the top and #fullscreen
    // shows, since the header shrinks and the filters become fixed as the page scrolls. --fullscreen-height in
    // base.css uses --fullscreen-top, or --headerbar-offset until it's measured. A page that fixes #fullscreen
    // over the whole window (project/goals) sets its own --fullscreen-height, so it isn't measured then.
    var fullscreen = document.getElementById('fullscreen');
    var fullscreenFixed = !!fullscreen && getComputedStyle(fullscreen).position === 'fixed';
    if (fullscreen && window.scrollY === 0 && fullscreen.getClientRects().length && !fullscreenFixed) {
      var fullscreenTop = Math.round(fullscreen.getBoundingClientRect().top);
      document.documentElement.style.setProperty('--fullscreen-top', fullscreenTop + 'px');
    }
    // .filtersOverFullscreen on <html> while the search filters are within #fullscreen: inside it, or over one fixed
    // over the window while it shows (project/goals, whose filters sit over its photos and the Earth map). Their
    // buttons then take a see-through dark background (base.css).
    var mapFilters = document.getElementById('mapFilters');
    var filtersOver = !!fullscreen && !!mapFilters && (fullscreen.contains(mapFilters)
      || (fullscreenFixed && fullscreen.getClientRects().length > 0 && getComputedStyle(fullscreen).visibility !== 'hidden'));
    document.documentElement.classList.toggle('filtersOverFullscreen', filtersOver);
  }

  if (typeof waitForElm === 'function') {
    // #main-header may be injected dynamically; capture it and recompute once available.
    waitForElm('#main-header').then(function(mh) {
      mainHeader = mh;
      computeTopNavOffset();
      if (typeof ResizeObserver === 'function') new ResizeObserver(computeTopNavOffset).observe(mh); // Header Layout hides it
    });

    // #fullscreen's top is measured again when the search filters above it load, show or hide, and when
    // #fullscreen itself shows (on engine it's hidden until the Earth map opens).
    if (typeof ResizeObserver === 'function') {
      var fullscreenTopResize = new ResizeObserver(computeTopNavOffset);
      waitForElm('#mapFilters').then(function(mf) { fullscreenTopResize.observe(mf); });
      waitForElm('#mapFilters #filterFieldContent').then(function(content) { fullscreenTopResize.observe(content); });
      waitForElm('#fullscreen').then(function(fs) { fullscreenTopResize.observe(fs); });
    }

    // Watch #headerbar for class changes (headerbarhide added/removed) and inline style
    // changes (jQuery .hide()/.show()), both of which affect #main-header's rendered height.
    waitForElm('#headerbar').then(function(hb) {
      new MutationObserver(computeTopNavOffset).observe(hb, {
        attributes: true,
        attributeFilter: ['class', 'style']
      });
      computeTopNavOffset();
    });

    // Watch filterFieldsHolder for the filterFieldsHolderFixed class being added/removed.
    waitForElm('#filterFieldsHolder').then(function(fh) {
      filterHolder = fh;
      new MutationObserver(computeTopNavOffset).observe(fh, {
        attributes: true,
        attributeFilter: ['class']
      });
      computeTopNavOffset();
    });

    // #local-header is non-sticky; use IntersectionObserver to fire when it scrolls
    // in/out of the viewport — the scroll-away case not captured by MutationObservers.
    waitForElm('#local-header').then(function(lh) {
      new IntersectionObserver(computeTopNavOffset, { threshold: 0 }).observe(lh);
    });
  }
}

// ── Markdown inline editor ────────────────────────────────────────────────────

var _mdEditorStyled = false;
function _injectMdEditorStyles() {
    if (_mdEditorStyled) return;
    _mdEditorStyled = true;
    var s = document.createElement('style');
    s.textContent = '.md-edit-menu{position:absolute;top:8px;right:8px;z-index:10;font-family:system-ui,sans-serif}'
        + ':has(>.md-keep)>.md-edit-menu{top:3px}' // Within the title bar from loadMarkdown's options.title
        + '.md-edit-trigger{background:rgba(255,255,255,.92);border:1px solid #d1d5db;border-radius:50%;width:28px;height:28px;cursor:pointer;font-size:18px;padding:0;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,.1)}'
        + '.md-edit-trigger:hover{background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.15)}'
        + '.md-edit-choice{margin:0 0 12px;padding:10px 14px 10px 12px;border-radius:12px;background:#f3f4f6;font:14px/1.5 system-ui,sans-serif;color:#374151}'
        + '.md-edit-choice button{margin:6px 8px 0 0;padding:5px 14px;border:1px solid #d1d5db;border-radius:16px;background:#fff;cursor:pointer;font-size:13px;color:#374151}'
        + '.md-edit-choice button:hover{background:#f9fafb}'
        // While editing, only the edit menu and the "Editing <repo>" line remain in the content div.
        + '.md-editing>:not(.md-edit-menu):not(.md-edit-choice):not(.md-keep){display:none}'
        + '.md-editing{min-height:44px}'
        + '.md-editing>.md-edit-choice{padding-right:44px}'
        // Room for a labeled button (loadMarkdown's buttonText) in place of the icon
        + '.md-editing:has(>.md-edit-menu>.btn)>.md-edit-choice{padding-right:100px}'
        + '.dark .md-edit-choice{background:#333;color:#eee}'
        + '.dark .md-edit-choice button{background:#444;border-color:#555;color:#eee}'
        + '.md-edit-dropdown{display:none;position:fixed;background:#fff;border:1px solid #e5e7eb;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,.12);min-width:140px;overflow:hidden;z-index:100000}'
        + '.md-edit-item{padding:9px 16px;cursor:pointer;font-size:13px;color:#374151}'
        + '.md-edit-item:hover{background:#f9fafb}'
        + '.dark .md-edit-trigger{background:rgba(60,60,60,.92);border-color:#555;color:#eee}'
        + '.dark .md-edit-trigger:hover{background:#444}'
        + '.dark .md-edit-dropdown{background:#333;border-color:#444;box-shadow:0 4px 12px rgba(0,0,0,.4)}'
        + '.dark .md-edit-item{color:#eee}'
        + '.dark .md-edit-item:hover{background:#444}'
        + '.md-editor-overlay{position:absolute;inset:0;z-index:20;background:#fff;display:flex;flex-direction:column;min-height:300px;font-family:system-ui,sans-serif}'
        + '.md-editor-header{display:flex;align-items:center;padding:8px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#6b7280;flex-shrink:0}'
        + '.md-editor-title{flex:1;font-weight:500;color:#374151;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'

        + '.md-editor-textarea{flex:1;font-family:monospace;font-size:13px;border:none;border-bottom:1px solid #e5e7eb;padding:12px;resize:none;outline:none;line-height:1.6;min-height:200px}'
        + '.md-editor-confirm{display:none;align-items:center;gap:8px;padding:10px 12px;background:#fffbeb;border-top:1px solid #fde68a;flex-shrink:0;font-size:13px;color:#92400e}'
        + '.md-editor-confirm.active{display:flex}'
        + '.md-save-btn{padding:5px 14px;background:#2563eb;color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:13px}'
        + '.md-save-btn:hover{background:#1d4ed8}'
        + '.md-discard-btn{padding:5px 14px;background:#fff;border:1px solid #d1d5db;border-radius:4px;cursor:pointer;font-size:13px;color:#374151}'
        + '.md-discard-btn:hover{background:#f9fafb}';
    document.head.appendChild(s);
}

// Title of the current site in support/site/config.yaml sites, matched like navigation.js:
// page-only site or modelsite cookie, then domain_contains (whole parts of the host name, so bcd.com matches
// bcd.com and www.bcd.com but not abcd.com), then the default site.
function _getCurrentSiteTitle() {
    if (typeof window.loadWebrootYaml !== 'function') return Promise.resolve('');
    return window.loadWebrootYaml().then(function(result) {
        var sites = result.sites || {};
        var modelsite = getModelsite();
        var site = (modelsite && sites[modelsite]) || null;
        if (!site) {
            for (var id in sites) {
                if (!sites[id].domain_contains) continue;
                var domains = sites[id].domain_contains.split(',').map(function(d) { return d.trim(); }).filter(Boolean);
                if (domains.some(function(d) { return ('.' + location.hostname + '.').indexOf('.' + d.toLowerCase() + '.') >= 0; })) { site = sites[id]; break; }
            }
        }
        site = site || sites[result.default];
        return (site && site.title) || '';
    }).catch(function() { return ''; });
}

// Sveltia CMS takes its settings once per page load (it ignores CMS.init after the first), and switching
// its route to another file's entry shows a blank text box. So another file's Edit Content reloads the page
// and opens that file's editor first. _mdCmsStarted holds the repo, branch and file Sveltia started with,
// and _mdEditOpen the open editor.
var _mdCmsStarted = null;
var _mdEditOpen = null;

// Sveltia CMS config that edits one Markdown file, e.g. a README, in the visitor's fork of its repo.
function _markdownFileCmsConfig(file, fork) {
    var dir = file.path.indexOf('/') >= 0 ? file.path.replace(/\/[^\/]+$/, '') : '';
    return {
        load_config_file: false,
        // Saving asks for an optional note, added after Sveltia's commit message.
        backend: { name: 'github', repo: fork, branch: file.branch, prompt_commit_messages: 'suffix' },
        media_folder: dir ? dir + '/img' : 'img',
        collections: [{
            name: 'page',
            label: 'Page',
            editor: { preview: false },
            files: [{
                name: 'markdown',
                label: file.path.split('/').pop(),
                file: file.path,
                fields: [{ label: 'Body', name: 'body', widget: 'markdown' }]
            }]
        }]
    };
}

// options.buttonText shows a button with that label (class "btn btn-med") in place of the icon.
// options.branchChoice: the repo's owner picks main or a content-edits branch (for a pull request)
// before editing. Without it, the owner edits main (or master) directly.
function _attachMarkdownEditMenu(pagePath, divID, options) {
    options = options || {};
    // A page can show the menu off localhost too by including localsite.js?mdedit=live
    var mdEditLive = paramIncludeFile.mdedit === 'live';
    if (!mdEditLive && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    var container = document.getElementById(divID);
    if (!container || container.querySelector('.md-edit-menu')) return;
    _injectMdEditorStyles();

    var menu     = document.createElement('div');
    if (mdEditLive) { menu.className = 'md-edit-menu'; } else { menu.className = 'md-edit-menu local'; menu.style.display = 'none'; }
    var trigger;
    if (options.buttonText) {
        trigger = document.createElement('div'); trigger.className = 'btn btn-med'; trigger.title = 'Edit options'; trigger.textContent = options.buttonText;
    } else {
        trigger = document.createElement('button'); trigger.className = 'md-edit-trigger'; trigger.title = 'Edit options'; trigger.innerHTML = '<span class="material-icons" style="font-size:16px;line-height:1">edit_note</span>';
    }
    var dropdown = document.createElement('div');   dropdown.className = 'md-edit-dropdown';
    var item     = document.createElement('div');   item.className = 'md-edit-item'; item.textContent = 'Edit Content';

    // Loaded now so "Edit Content" can open the GitHub sign-in popup within the click.
    const cmsJsPath = local_app.localsite_root() + 'js/cms.js';
    loadScript(cmsJsPath);
    loadScript(local_app.localsite_root() + 'js/content-repo.js');

    var ghAccounts = {'locations.georgia.org': 'georgiadata', 'locations.pages.dev': 'georgiadata'};
    var ghAccount  = ghAccounts[location.hostname] || 'modelearth';
    var ghUrl = 'https://github.com/modelearth';
    var ghFile = null; // { repo: 'owner/name', branch, path } of the displayed Markdown file
    if (pagePath) {
        var p = pagePath;
        if (p.indexOf('raw.githubusercontent.com') >= 0) {
            var raw = p.split(/[?#]/)[0].replace('https://raw.githubusercontent.com/', '').split('/');
            // raw: [user, repo, branch, ...path], or [user, repo, 'refs', 'heads', branch, ...path]
            var refParts = (raw[2] === 'refs' && raw[3] === 'heads') ? 3 : 1;
            if (raw.length >= 2 + refParts) {
                var rawBranch = raw[1 + refParts];
                var rawPath = raw.slice(2 + refParts).join('/');
                ghUrl = 'https://github.com/' + raw[0] + '/' + raw[1] + '/blob/' + rawBranch + '/' + rawPath;
                ghFile = { repo: raw[0] + '/' + raw[1], branch: rawBranch, path: rawPath };
            }
        } else {
            // pagePath resolved against the page, keeping its folders (bios/bios.md) and any ../, e.g.
            // /cv/bios/bios.md: the first folder is the repo, and the rest is the file's path in it.
            var fileUrl  = new URL(p, location.href);
            var parts    = decodeURIComponent(fileUrl.pathname).replace(/^\//, '').split('/');
            var repoName = (fileUrl.origin === location.origin && parts.length > 1) ? parts[0] : '';
            var filePath = parts.slice(1).join('/');
            if (repoName) {
                ghUrl = 'https://github.com/' + ghAccount + '/' + repoName
                    + (filePath ? '/blob/main/' + filePath : '');
                ghFile = { repo: ghAccount + '/' + repoName, branch: 'main', path: filePath };
            }
        }
    }
    var ghItem = document.createElement('div'); ghItem.className = 'md-edit-item'; ghItem.textContent = 'View on Github';

    dropdown.appendChild(item);
    dropdown.appendChild(ghItem);
    menu.appendChild(trigger);
    container.appendChild(menu);
    // In <body> rather than the menu, whose z-index (10) would let the open editor below cover it.
    // Fixed position, placed from the trigger when opened.
    document.body.appendChild(dropdown);

    // After the reload from launch() below, opens this file's editor once content-repo.js is ready.
    // Signed in already, so no GitHub popup is needed.
    var reopen = null;
    try { reopen = sessionStorage.getItem('mdEditOpen'); } catch (e) {}
    if (reopen === divID) {
        try { sessionStorage.removeItem('mdEditOpen'); } catch (e) {}
        var waits = 0;
        var openWhenReady = function() {
            if (window.ContentRepo) {
                item.click();
                container.scrollIntoView({ block: 'start' });
            } else if (waits++ < 50) {
                setTimeout(openWhenReady, 100);
            }
        };
        setTimeout(openWhenReady, 0); // After the item's click handler below is attached
    }

    // Closes the editor opened below this content, bringing the formatted content back. However it was
    // saved (Save, Save Change, Ctrl+S), the file is read back from GitHub, and shown with a note
    // until the page's copy of the file has it (recordMarkdownSave).
    var savedCopy = null;
    function closeEditor() {
        if (_mdEditOpen && _mdEditOpen.container === container) _mdEditOpen = null;
        if (savedCopy) recordMarkdownSave(pagePath, savedCopy.fork, savedCopy.branch, savedCopy.path);
        savedCopy = null;
        window.closeCMS();
        container.classList.remove('md-editing');
        var openChoice = container.querySelector('.md-edit-choice');
        if (openChoice) openChoice.remove();
        if (options.buttonText) trigger.textContent = options.buttonText;
    }

    trigger.addEventListener('click', function(e) {
        e.stopPropagation();
        // A labeled button reads "Close Editor" while the editor is open, and closes it directly.
        if (options.buttonText && window.isCmsOpen && window.isCmsOpen(container)) {
            dropdown.style.display = 'none';
            window.closeCMSAsking(trigger, closeEditor);
            return;
        }
        if (dropdown.style.display === 'block') {
            dropdown.style.display = 'none';
        } else {
            var rect = trigger.getBoundingClientRect();
            dropdown.style.top  = (rect.bottom + 2) + 'px';
            dropdown.style.left = (rect.right - 140) + 'px';
            // While the editor is open below this content, the item closes it instead.
            item.textContent = (window.isCmsOpen && window.isCmsOpen(container)) ? 'Close Editor' : 'Edit Content';
            dropdown.style.display = 'block';
        }
    });
    document.addEventListener('click', function() {
        dropdown.style.display = 'none';
        if (!menu.isConnected) dropdown.remove(); // its content was cleared, e.g. switching themes
    });
    item.addEventListener('click', function() {
        dropdown.style.display = 'none';
        // Open the GitHub sign-in popup right away (before any async step, so it isn't blocked),
        // then start Sveltia CMS signed in, editing this Markdown file in the visitor's fork of
        // its repo (their private copy for DesktopFolders/content). Without a known file, edit the
        // site's collections in that copy of DesktopFolders/content (support/site/config.yaml backend).
        if (!window.ContentRepo) {
            console.warn('Edit Content: content-repo.js has not loaded yet. Try again.');
            return;
        }
        if (window.isCmsOpen && window.isCmsOpen(container)) {
            window.closeCMSAsking(trigger, closeEditor);
            return;
        }
        // Another file's editor is open: it closes first, asking to save any change, then this one opens.
        if (_mdEditOpen && _mdEditOpen.container !== container) {
            var other = _mdEditOpen;
            window.closeCMSAsking(trigger, function() { other.close(); item.click(); });
            return;
        }
        var file = (ghFile && ghFile.path) ? ghFile : null;
        var repo = window.ContentRepo;
        var choice = container.querySelector('.md-edit-choice');
        if (!choice) {
            choice = document.createElement('div');
            choice.className = 'md-edit-choice';
            container.insertBefore(choice, container.firstChild);
        }
        choice.textContent = 'Signing in to GitHub…';

        function launch(fork, branch) {
            // A file other than the one Sveltia CMS started with reloads the page, which then opens its editor.
            var running = !!(window.CMS && document.querySelector('.sui.app-shell'));
            if (running && (!_mdCmsStarted || !file || _mdCmsStarted.repo !== fork
                    || _mdCmsStarted.branch !== branch || _mdCmsStarted.path !== file.path)) {
                try { sessionStorage.setItem('mdEditOpen', divID); } catch (e) {}
                location.reload();
                return;
            }
            _mdEditOpen = { container: container, close: closeEditor };
            // Editing the copy this page shows (the file's own repo and branch): closing checks it for saves.
            savedCopy = (file && fork.toLowerCase() === file.repo.toLowerCase() && branch === file.branch)
                ? { fork: fork, branch: branch, path: file.path } : null;
            // The editor replaces the formatted content, which returns on Close Editor.
            container.classList.add('md-editing');
            if (options.buttonText) trigger.textContent = 'Close Editor';
            loadScript(cmsJsPath, function() {
                // Offer only GitHub sign-in, and title the CMS with the current site's title.
                _getCurrentSiteTitle().then(function(siteTitle) {
                    var config = file ? _markdownFileCmsConfig(file, fork) : { backend: { repo: fork, branch: 'main' } };
                    if (file) config.backend.branch = branch;
                    if (file && !running) _mdCmsStarted = { repo: fork, branch: branch, path: file.path };
                    config.backend.auth_methods = ['oauth'];
                    if (siteTitle) config.app_title = siteTitle + ' CMS';
                    // Open this file's editor directly rather than the collection list.
                    launchCMS({inline:true, target:container, heightRatio:0.5, extraHeight:220, configUrl:window.SITE_CONFIG_PATH, config:config,
                        route: file ? '#/collections/page/entries/markdown' : undefined, hideEditorToolbar: !!file,
                        closeOnSave: !!file, fitContent: !!file, widthOf: container, onClose: closeEditor});
                });
            });
        }

        // "<Branch> Branch: <repo>/<path> · Open a pull request" once the editor is chosen.
        function showEditing(fork, branch) {
            // e.g. "Main Branch: modelearth/localsite/css/themes/maestro.md", the path linking to it on GitHub
            var fileLink = document.createElement('a');
            fileLink.href = 'https://github.com/' + fork + (file ? '/blob/' + branch + '/' + file.path : '');
            fileLink.target = '_blank';
            fileLink.textContent = fork + (file ? '/' + file.path : '');
            choice.textContent = file ? branch.charAt(0).toUpperCase() + branch.slice(1) + ' Branch: ' : '';
            choice.append(fileLink);
            var compare = null;
            // A copy of DesktopFolders/content is made from its template, not forked, so it has no pull requests back.
            var isCopy = file && file.repo.toLowerCase() === repo.upstream.toLowerCase();
            if (file && !isCopy && fork.toLowerCase() !== file.repo.toLowerCase()) {
                compare = 'https://github.com/' + file.repo + '/compare/' + file.branch + '...' + fork.split('/')[0] + ':' + fork.split('/')[1] + ':' + branch + '?expand=1';
            } else if (file && branch !== file.branch) {
                compare = 'https://github.com/' + file.repo + '/compare/' + file.branch + '...' + branch + '?expand=1';
            }
            if (compare) {
                choice.append(' · ');
                var link = document.createElement('a');
                link.href = compare; link.target = '_blank'; link.textContent = 'Open a pull request';
                choice.append(link);
            }
        }

        repo.connect('repo', file ? file.repo : null).then(function(fork) {
            if (!file) {
                showEditing(fork, 'main');
                launch(fork, 'main');
                return;
            }
            // The page's path assumes main; a repo on master (or another default branch) uses that.
            // A fork copies its upstream's default branch, so the name holds for both.
            return repo.resolveBranch(fork, file.branch).then(function(branch) {
                file.branch = branch;
                var isOwner = fork.toLowerCase() === file.repo.toLowerCase();
                if (!isOwner || !options.branchChoice) {
                    showEditing(fork, branch);
                    launch(fork, branch);
                    return;
                }
                chooseOwnerBranch(fork);
            });
        }).catch(function(err) {
            choice.textContent = 'Edit Content: ' + err.message;
        });

        // GitHub doesn't let an account fork its own repo, so with options.branchChoice the owner
        // picks where to edit.
        function chooseOwnerBranch(fork) {
            var branchName = 'content-edits';
            choice.textContent = 'You own ' + file.repo + ', so it can\'t be forked. Edit ' + file.path + ' on:';
            choice.append(document.createElement('br'));
            var onBase = document.createElement('button');
            onBase.type = 'button'; onBase.textContent = file.branch;
            onBase.title = 'Commit edits directly to ' + file.branch;
            var onBranch = document.createElement('button');
            onBranch.type = 'button'; onBranch.textContent = branchName + ' branch';
            onBranch.title = 'Commit edits to a ' + branchName + ' branch, then open a pull request';
            onBase.onclick = function() { showEditing(fork, file.branch); launch(fork, file.branch); };
            onBranch.onclick = function() {
                choice.textContent = 'Preparing the ' + branchName + ' branch…';
                repo.ensureBranch(file.repo, file.branch, branchName).then(function() {
                    showEditing(fork, branchName);
                    launch(fork, branchName);
                }).catch(function(err) { choice.textContent = 'Edit Content: ' + err.message; });
            };
            choice.append(onBase, onBranch);
        }
    });
    ghItem.addEventListener('click', function() {
        dropdown.style.display = 'none';
        window.open(ghUrl, '_blank');
    });
}

function _openMarkdownEditor(pagePath, divID) {
    var container = document.getElementById(divID);
    if (!container || container.querySelector('.md-editor-overlay')) return;

    var prevMinHeight = container.style.minHeight;
    container.style.minHeight = '360px';

    fetch(pagePath).then(function(r) { return r.text(); }).then(function(originalContent) {
        var overlay  = document.createElement('div'); overlay.className = 'md-editor-overlay';
        var header   = document.createElement('div'); header.className = 'md-editor-header';
        var title    = document.createElement('span'); title.className = 'md-editor-title';
        title.textContent = '✏ ' + pagePath.split('/').pop();
        var closeBtn = document.createElement('button'); closeBtn.className = 'md-editor-close';
        closeBtn.title = 'Close editor'; closeBtn.innerHTML = '&#x2715;';
        header.appendChild(title); header.appendChild(closeBtn);

        var textarea = document.createElement('textarea'); textarea.className = 'md-editor-textarea';
        textarea.value = originalContent;

        var confirmBar  = document.createElement('div'); confirmBar.className = 'md-editor-confirm';
        var confirmMsg  = document.createElement('span'); confirmMsg.style.flex = '1'; confirmMsg.textContent = 'Save changes?';
        var saveBtn     = document.createElement('button'); saveBtn.className = 'md-save-btn'; saveBtn.textContent = 'Save Changes';
        var discardBtn  = document.createElement('button'); discardBtn.className = 'md-discard-btn'; discardBtn.textContent = "Don't Save";
        confirmBar.appendChild(confirmMsg); confirmBar.appendChild(saveBtn); confirmBar.appendChild(discardBtn);

        overlay.appendChild(header); overlay.appendChild(textarea); overlay.appendChild(confirmBar);
        container.appendChild(overlay);
        textarea.focus();

        function closeEditor() { overlay.remove(); container.style.minHeight = prevMinHeight; }

        closeBtn.addEventListener('click', function() {
            if (textarea.value === originalContent) { closeEditor(); }
            else { confirmBar.classList.add('active'); textarea.focus(); }
        });
        discardBtn.addEventListener('click', closeEditor);
        saveBtn.addEventListener('click', function() {
            _saveMarkdown(pagePath, textarea.value, function(ok) { if (ok) closeEditor(); });
        });
    }).catch(function() { container.style.minHeight = prevMinHeight; });
}

function _saveMarkdown(pagePath, content, callback) {
    var isRemote = /^https?:\/\//i.test(pagePath);
    if (!isRemote) {
        fetch('/api/save-file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: pagePath, content: content })
        }).then(function(r) {
            if (r.ok) { callback(true); return; }
            _mdCopyFallback(content, callback);
        }).catch(function() { _mdCopyFallback(content, callback); });
    } else {
        _mdCopyFallback(content, callback);
    }
}

function _mdCopyFallback(content, callback) {
    navigator.clipboard.writeText(content).then(function() {
        alert('Copied to clipboard (no local save endpoint available).');
        callback(true);
    }).catch(function() {
        alert('Could not save or copy. Please save manually.');
        callback(false);
    });
}

function defineLaunchCMS() {
    if (typeof window.launchCMS === 'function') {
        return window.launchCMS;
    }

    function getExistingCmsShell() {
        return document.querySelector('.sui.app-shell');
    }

    function resolveCmsTarget(target) {
        if (!target) return null;
        if (typeof target === 'string') return document.querySelector(target);
        if (target && target.nodeType === 1) return target;
        return null;
    }

    // Sveltia CMS opens its entry editor (.content-editor) and Asset Editor (.wrapper[role=group])
    // as full-window fixed overlays at z-index 100. The entry editor is kept inline, filling the
    // CMS page area below its toolbar (.page-root, its nearest positioned ancestor). The Asset Editor
    // stays full-window, under the localsite #header (z-index 10001) and #side-nav-content (10150),
    // which hid its toolbar and Save button, so while it's open, #nc-root is lifted above both.
    function injectInlineCmsStyles() {
        if (document.getElementById('inline-cms-styles')) return;
        var style = document.createElement('style');
        style.id = 'inline-cms-styles';
        style.textContent = '#nc-root .content-editor { position: absolute; }'
            // Sveltia makes its global toolbar (Assets, Create, search) inert while an editor is open,
            // expecting the full-window editor to cover it. With the editor inline, hide it instead.
            + ' #nc-root .toolbar-wrapper[inert] > .sui.toolbar { display: none; }'
            + ' #nc-root .nc-save-copy { margin: 12px 0 4px 14px; }'
            // Sveltia draws a divider under each field but the last; the Save copy follows the last field.
            + ' #nc-root section:has(+ .nc-save-copy)::after { display: none; }'
            // Comments in the formatted view, hidden until "Show Comments" (addCmsCommentToggle).
            + ' #nc-root:not(.nc-show-comments) .lexical-root > .nc-md-comment { display: none; }'
            + ' #nc-root .lexical-root > .nc-md-comment { opacity: .6; }'
            + ' #nc-root:not(.nc-show-comments) .lexical-root .nc-md-comment-line { display: none; }'
            + ' #nc-root .lexical-root .nc-md-comment-line { opacity: .6; }'
            + ' ::highlight(nc-comment-hidden) { color: transparent; }'
            + ' ::highlight(nc-comment-shown) { color: GrayText; }'
            + ' #nc-root button.nc-comment-toggle { order: 1; margin-inline-start: auto; width: auto; padding: 0 10px; font-size: var(--sui-font-size-default); white-space: nowrap; }'
            // Once its copy is below the fields, the toolbar's own Save button is hidden.
            + ' #nc-root .content-editor:has(.nc-save-copy) > .sui.toolbar button[aria-keyshortcuts$="+S"] { display: none; }'
            // launchCMS({hideEditorToolbar:true}): a one-file editor drops the entry's top toolbar (back arrow,
            // "Page › file" title, Save and options menu). The Save copy below the fields clicks its hidden Save.
            + ' #nc-root.nc-hide-editor-toolbar .content-editor:has(.nc-save-copy) > .sui.toolbar.primary { display: none; }'
            // It also hides the field's "Body*" header. Its options button stays, invisible, for a copy above the
            // sidebar's History icon to click; the menu opens below the copy (addCmsFieldMenuCopy).
            // The header leaves the layout (absolute, at the field's top right where the menu anchors), and
            // the field's top padding goes too, so no space is left above the text box.
            // Also on a narrow screen, where Sveltia has no sidebar for the copy (it uses a sheet instead).
            // The pane's own header toolbar goes too: its options menu (⋮), and below 1024px an Edit/Preview switch.
            + ' #nc-root.nc-hide-editor-toolbar .content-editor .header:has(> [role="toolbar"].secondary) { display: none; }'
            + ' #nc-root.nc-hide-editor-toolbar .content-editor .pane[data-mode="edit"] section.field[role="group"]:has(> header) { padding-top: 0; }'
            + ' #nc-root.nc-hide-editor-toolbar .content-editor .pane[data-mode="edit"] section.field[role="group"] > header { visibility: hidden; position: absolute; top: 0; right: 0; margin: 0; }'
            + ' #nc-root .nc-field-menu-copy { display: flex; justify-content: center; }'
            // The text editor's Markdown switch reads "View Markdown" or "View Formatted" in place of its icon,
            // first in the toolbar, with the pressed (active) background in both modes (addCmsMarkdownLabel).
            + ' #nc-root button.nc-markdown-mode { order: -1; width: auto; padding: 0 10px; background-color: var(--sui-selected-background-color); }'
            + ' #nc-root button.nc-markdown-mode .sui.icon { display: none; }'
            + ' #nc-root button.nc-markdown-mode::after { content: "View Markdown"; font-size: var(--sui-font-size-default); white-space: nowrap; }'
            + ' #nc-root button.nc-markdown-mode[aria-pressed="true"]::after { content: "View Formatted"; }'
            // The one-file editor's background (grey, around the text area and behind the sidebar's icons)
            // matches the text area. Transparent would show Sveltia's grey app page under the editor.
            + ' #nc-root.nc-hide-editor-toolbar .content-editor:has(.nc-save-copy) { background-color: var(--sui-primary-background-color); }'
            // The formatted view's text uses the page's font, read from <body> by scopeCmsPageStyles.
            + ' #nc-root .lexical-root { font-family: var(--nc-page-font-family, inherit); font-size: var(--nc-page-font-size, inherit); line-height: var(--nc-page-line-height, inherit); }'
            + ' #nc-root .nc-field-menu-copy > button { width: 40px; height: 40px; }'
            + ' #nc-root .nc-field-menu-copy .sui.icon { font-size: 30px; }'
            // closeCMSAsking's "Save Change" / "Not Yet" menu uses the Edit menu's dropdown styles (_injectMdEditorStyles).
            + ' .md-edit-dropdown.nc-close-menu { display: block; font-family: system-ui, sans-serif; }'
            // and the sidebar icons that don't apply to the file (greyed out), e.g. Slug and Backlinks.
            + ' #nc-root.nc-hide-editor-toolbar .sidebar .tabs > .inner > [role="radio"][aria-disabled="true"] { display: none; }'
            // The app shell stops above the resize bar along the bottom of #nc-root.
            + ' #nc-root > .sui.app-shell { height: auto; bottom: 12px; }'
            + ' #nc-root > .nc-resize-handle { position: absolute; left: 0; right: 0; bottom: 0; height: 12px; cursor: ns-resize; touch-action: none; }'
            + ' #nc-root > .nc-resize-handle::after { content: ""; position: absolute; left: 50%; top: 4px; width: 40px; height: 4px; margin-left: -20px; border-radius: 2px; background: currentColor; opacity: .3; }'
            + ' #nc-root > .nc-resize-handle:hover::after, #nc-root > .nc-resize-handle:focus-visible::after { opacity: .6; }'
            // A one-file editor's drag bar is on the text box's bottom edge instead (addCmsTextResizeHandle).
            + ' #nc-root:has(.nc-text-resize-handle) > .nc-resize-handle { display: none; }'
            + ' #nc-root .nc-text-resize-handle { position: relative; z-index: 1; height: 12px; margin-top: -12px; cursor: ns-resize; touch-action: none; }'
            + ' #nc-root:has(.wrapper[role="group"]:not(.content-editor)) { z-index: 10200; }'
            // Entry fields fill their pane. Sveltia caps them at 768px and centers them, which left
            // blank space on their left in a wide page.
            + ' #nc-root section.field[role="group"] > * { max-width: none; }'
            // No side padding on entry fields (Sveltia's var(--field-editor-padding)), so the editors span the
            // pane. The line between fields and, on narrow screens, the text editor (whose negative side margins
            // cancel that padding) line up with it.
            + ' #nc-root section.field[role="group"] { padding-left: 0; padding-right: 0; }'
            + ' #nc-root section.field[role="group"]:not(:last-child)::after { left: 0; right: 0; }'
            + ' @media (width < 768px) { #nc-root section.field[role="group"] .sui.text-editor { margin-left: 0; margin-right: 0; width: auto; } }'
            // Sveltia reopens the last sidebar panel even when it's disabled for the entry, e.g. Slug
            // on a single file like a README ("This entry doesn't have a slug."). Hide it then.
            + ' #nc-root .sidebar:has(.tabs [role="radio"][aria-checked="true"][aria-disabled="true"]) > #entry-sidebar-content { display: none; }'
            // Sveltia uses class="content" on its own elements, which picked up base.css's page-level
            // .content rules (max-width 1100px/1500px, auto margins, side padding, font size), e.g.
            // narrowing the Body field. :where() keeps this at class specificity, so it overrides
            // base.css (loaded earlier) while Sveltia's scoped .content.svelte-* rules still win.
            + ' :where(#nc-root) .content { max-width: none; margin: 0; padding-left: 0; padding-right: 0; font-size: inherit; line-height: inherit; }'
            // Hide the editor pane's "Edit" title row. Its menu repeats the toolbar menu's Revert/Reset
            // items, plus View on GitHub, which the Markdown edit menu has. Kept when it holds a locale
            // switcher (i18n) or the preview toggle (smaller screens), which have no h3 title.
            + ' #nc-root [id$="-pane-header"]:has(h3) { display: none; }'
            // Hide the sidebar's Validation tab and panel; the editors here have only simple required
            // fields. Saving still validates: errors show under each field and in a toast. The tab is
            // found by position, as its label is translated (sidebar.js: Slug, Validation, History, Backlinks).
            + ' #nc-root .sidebar .tabs > .inner > [role="radio"]:nth-child(2) { display: none; }'
            + ' #nc-root .sidebar:has(.tabs > .inner > [role="radio"]:nth-child(2)[aria-checked="true"]) > #entry-sidebar-content { display: none; }'
            // Sveltia's start screen (logo, title and spinner), shown briefly while the editor loads,
            // centers vertically. It's taller than the inline editor, so the logo's top was clipped.
            // Aligned to the top instead, 26px below the editor's top edge.
            // While it shows, #nc-root's min-height fits it, through its 12px bottom padding (addCmsAutoHeight).
            + ' #nc-root .container:has(> .inner > img.logo) { align-items: flex-start; padding-top: 26px; padding-bottom: 12px; }';
        document.head.appendChild(style);
    }

    // Drag bar along the bottom of #nc-root (below the app shell) that sets the editor's height.
    // Arrow keys also resize it when the bar has focus.
    function addCmsResizeHandle(ncRoot) {
        if (ncRoot.querySelector(':scope > .nc-resize-handle')) return;
        var handle = document.createElement('div');
        handle.className = 'nc-resize-handle';
        handle.title = 'Drag to resize the editor';
        handle.tabIndex = 0;
        handle.setAttribute('role', 'separator');
        handle.setAttribute('aria-orientation', 'horizontal');
        handle.setAttribute('aria-label', 'Resize the editor');
        function setHeight(height) {
            ncRoot.style.height = Math.max(200, Math.round(height)) + 'px';
            ncRoot.dataset.resized = 'true'; // Kept when the editor is closed and opened again
            ncRoot.dataset.baseHeight = ncRoot.offsetHeight; // The least height addCmsAutoHeight shrinks to
        }
        handle.addEventListener('pointerdown', function(e) {
            e.preventDefault();
            var startY = e.clientY;
            var startHeight = ncRoot.offsetHeight;
            handle.setPointerCapture(e.pointerId);
            function move(ev) { setHeight(startHeight + ev.clientY - startY); }
            function stop() {
                handle.removeEventListener('pointermove', move);
                handle.removeEventListener('pointerup', stop);
                handle.removeEventListener('pointercancel', stop);
            }
            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', stop);
            handle.addEventListener('pointercancel', stop);
        });
        handle.addEventListener('keydown', function(e) {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            e.preventDefault();
            setHeight(ncRoot.offsetHeight + (e.key === 'ArrowDown' ? 40 : -40));
        });
        ncRoot.appendChild(handle);
    }

    // With launchCMS({fitContent:true}), a drag bar on the bottom edge of the text box (the formatted
    // view, or the plain text box) sets its height, and #nc-root grows or shrinks to fit (addCmsAutoHeight).
    // Arrow keys also resize it when the bar has focus. The height is kept while the page is open.
    function addCmsTextResizeHandle(ncRoot) {
        if (ncRoot.dataset.textResizeHandle) return;
        ncRoot.dataset.textResizeHandle = 'true';
        var handle = document.createElement('div');
        handle.className = 'nc-text-resize-handle';
        handle.title = 'Drag to resize the text box';
        handle.tabIndex = 0;
        handle.setAttribute('role', 'separator');
        handle.setAttribute('aria-orientation', 'horizontal');
        handle.setAttribute('aria-label', 'Resize the text box');
        var box = null, queued = false;
        function setHeight(height) {
            if (!box) return;
            height = Math.max(120, Math.round(height));
            box.style.minHeight = height + 'px';
            ncRoot.dataset.textHeight = height;
            ncRoot.dispatchEvent(new Event('nc-fit')); // #nc-root grows or shrinks to fit (addCmsAutoHeight)
        }
        handle.addEventListener('pointerdown', function(e) {
            if (!box) return;
            e.preventDefault();
            var startY = e.clientY;
            var startHeight = box.offsetHeight;
            handle.setPointerCapture(e.pointerId);
            function move(ev) { setHeight(startHeight + ev.clientY - startY); }
            function stop() {
                handle.removeEventListener('pointermove', move);
                handle.removeEventListener('pointerup', stop);
                handle.removeEventListener('pointercancel', stop);
            }
            handle.addEventListener('pointermove', move);
            handle.addEventListener('pointerup', stop);
            handle.addEventListener('pointercancel', stop);
        });
        handle.addEventListener('keydown', function(e) {
            if (!box || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
            e.preventDefault();
            setHeight(box.offsetHeight + (e.key === 'ArrowDown' ? 40 : -40));
        });
        function place() {
            queued = false;
            // The plain text box is a grid with the textarea and a hidden copy for sizing, so its wrapper is used.
            // The one showing: Sveltia keeps the other mode's box, hidden, when switching.
            var found = ncRoot.dataset.fitContent && Array.prototype.find.call(
                ncRoot.querySelectorAll('.content-editor .pane[data-mode="edit"] section.field :is(.lexical-root, .text-area)'),
                function(el) { return el.offsetHeight > 0; });
            if (!found) {
                if (handle.parentNode) handle.remove();
                box = null;
                return;
            }
            if (found !== box) {
                box = found;
                if (ncRoot.dataset.textHeight) box.style.minHeight = ncRoot.dataset.textHeight + 'px';
            }
            if (box.nextElementSibling !== handle) box.insertAdjacentElement('afterend', handle);
        }
        new MutationObserver(function() {
            if (!queued) { queued = true; window.requestAnimationFrame(place); }
        }).observe(ncRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    }

    // With launchCMS({hideEditorToolbar:true}), copies the first field's options button (the ⋮ beside
    // "Body") to the top of the sidebar's icons, above History. The field's header is hidden, so the
    // copy moves the original (still invisible) onto itself and clicks it, and the menu opens below the copy.
    function addCmsFieldMenuCopy(ncRoot) {
        if (ncRoot.dataset.fieldMenuCopy) return;
        ncRoot.dataset.fieldMenuCopy = 'true';
        var copy = document.createElement('button');
        copy.type = 'button';
        var original = null;
        var mirror = new MutationObserver(syncCopy);
        function syncCopy() {
            if (!original) return;
            copy.className = original.className;
            copy.innerHTML = original.innerHTML;
            copy.disabled = original.disabled;
            copy.setAttribute('aria-label', original.getAttribute('aria-label') || '');
            copy.setAttribute('aria-disabled', original.getAttribute('aria-disabled') || 'false');
        }
        copy.addEventListener('click', function(e) {
            e.stopPropagation();
            if (!original || !original.isConnected || original.disabled) return;
            // The menu opens beside the button it belongs to, so the hidden original is moved onto
            // the copy first. Otherwise an open History panel would sit between the copy and the menu.
            var rect = copy.getBoundingClientRect();
            original.style.position = 'fixed';
            original.style.top = rect.top + 'px';
            original.style.left = rect.left + 'px';
            original.style.width = rect.width + 'px';
            original.style.height = rect.height + 'px';
            original.click();
        });
        var wrap = document.createElement('div');
        wrap.className = 'nc-field-menu-copy';
        wrap.appendChild(copy);

        var queued = false;
        function place() {
            queued = false;
            var menu = ncRoot.querySelector('.content-editor .pane[data-mode="edit"] section.field[role="group"] > header button[aria-haspopup="menu"]');
            var icons = ncRoot.querySelector('.content-editor .sidebar .tabs > .inner');
            if (!ncRoot.classList.contains('nc-hide-editor-toolbar') || !menu || !icons) { wrap.remove(); return; }
            if (menu !== original) {
                original = menu;
                mirror.disconnect();
                mirror.observe(menu, { attributes: true, childList: true, subtree: true, characterData: true });
                syncCopy();
            }
            if (icons.firstChild !== wrap) icons.insertBefore(wrap, icons.firstChild);
        }
        new MutationObserver(function() {
            if (!queued) { queued = true; window.requestAnimationFrame(place); }
        }).observe(ncRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }

    // Sveltia CMS doesn't support CMS.registerLocale, so its wording is changed in the page:
    // keys are its English text, values the replacement.
    var cmsTextOverrides = {
        'This collection has no entries yet.': 'Start by creating a new entry.'
    };
    function addCmsTextOverrides(ncRoot) {
        if (ncRoot.dataset.textOverrides) return;
        ncRoot.dataset.textOverrides = 'true';
        var replaceText = function(node) {
            var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
            for (var text = walker.nextNode(); text; text = walker.nextNode()) {
                var replacement = cmsTextOverrides[text.nodeValue.trim()];
                if (replacement) text.nodeValue = replacement;
            }
        };
        replaceText(ncRoot);
        new MutationObserver(function(mutations) {
            mutations.forEach(function(m) {
                if (m.type === 'characterData') replaceText(m.target.parentNode || m.target);
                m.addedNodes.forEach(function(n) {
                    if (n.nodeType === 1 || n.nodeType === 3) replaceText(n.nodeType === 3 ? n.parentNode || n : n);
                });
            });
        }).observe(ncRoot, { childList: true, subtree: true, characterData: true });
    }

    // Sveltia's text editor switches to Markdown with an icon-only button ("Edit in Markdown"), which
    // has no setting for a label. It's found by its markdown icon, which doesn't vary with the language,
    // and marked so it reads "View Markdown", or "View Formatted" while the Markdown shows (aria-pressed),
    // first in the toolbar (injectInlineCmsStyles). Its title matches.
    function addCmsMarkdownLabel(ncRoot) {
        if (ncRoot.dataset.markdownLabel) return;
        ncRoot.dataset.markdownLabel = 'true';
        var queued = false;
        function mark() {
            queued = false;
            ncRoot.querySelectorAll('.sui.text-editor [role="toolbar"] button:not(.nc-markdown-mode) .sui.icon').forEach(function(icon) {
                if (icon.textContent.trim() === 'markdown') icon.closest('button').classList.add('nc-markdown-mode');
            });
            ncRoot.querySelectorAll('button.nc-markdown-mode').forEach(function(button) {
                var title = button.getAttribute('aria-pressed') === 'true' ? 'View Formatted' : 'View Markdown';
                if (button.title !== title) button.title = title;
            });
        }
        mark();
        new MutationObserver(function() {
            if (!queued) { queued = true; window.requestAnimationFrame(mark); }
        }).observe(ncRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
    }

    // Sveltia keeps HTML comments (<!-- -->) in Markdown as text, so they're saved unchanged, but the
    // formatted view shows them. A block that is only comment text (a paragraph, or a run of blocks from
    // <!-- to -->) is marked nc-md-comment and hidden there. Within a paragraph that also has other text,
    // a line that is only comment text (with the line break before it) is marked nc-md-comment-line and
    // hidden, and a comment sharing a line with text is made invisible with a CSS highlight. A block just
    // typed in is left as is (Sveltia places the cursor at the start when the editor opens, so only
    // typing counts). When there are any, a "Show Comments" button at the far right of the text editor's
    // toolbar shows them, as "Hide Comments" hides them again. It takes the classes of that toolbar's
    // "View Markdown" (addCmsMarkdownLabel), for its look.
    // Hidden comments are still in the text, so an edit that would remove or merge into one unseen
    // (deleting, cutting, typing or pasting over a selection that spans one, or Backspace or Delete
    // next to one) is stopped, and the comments are shown instead.
    function addCmsCommentToggle(ncRoot) {
        if (ncRoot.dataset.commentToggle) return;
        ncRoot.dataset.commentToggle = 'true';
        var toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'nc-comment-toggle';
        toggle.addEventListener('click', function() {
            ncRoot.classList.toggle('nc-show-comments');
            label();
            queue();
        });
        function label() {
            toggle.textContent = ncRoot.classList.contains('nc-show-comments') ? 'Hide Comments' : 'Show Comments';
        }
        label();
        var queued = false;
        // The block typed in last, kept until the cursor moves to another block.
        var typedBlock = null;
        function cursorBlock() {
            var selection = document.getSelection();
            var node = selection && selection.anchorNode;
            var el = node && (node.nodeType === 1 ? node : node.parentElement);
            return el && ncRoot.contains(el) ? el.closest('.lexical-root > *') : null;
        }
        ncRoot.addEventListener('input', function() { typedBlock = cursorBlock(); }, true);
        // The comment spans in text (as [start, end] offsets), continuing a comment if open, and whether
        // the text is only comment text.
        function scanComments(text, open) {
            var spans = [], pos = 0, rest = '', openAtStart = open;
            while (pos < text.length) {
                if (open) {
                    var end = text.indexOf('-->', pos);
                    var stop = end < 0 ? text.length : end + 3;
                    spans.push([pos, stop]);
                    pos = stop;
                    open = end < 0;
                } else {
                    var start = text.indexOf('<!--', pos);
                    if (start < 0) { rest += text.slice(pos); break; }
                    rest += text.slice(pos, start);
                    pos = start;
                    open = true;
                }
            }
            return { spans: spans, open: open, whole: (spans.length > 0 || openAtStart) && !rest.trim() };
        }
        // DOM ranges for offsets in the text of nodes, read in order.
        function textRanges(nodes, spans) {
            var texts = [];
            nodes.forEach(function(node) {
                if (node.nodeType === 3) { texts.push(node); return; }
                var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
                while (walker.nextNode()) texts.push(walker.currentNode);
            });
            function point(offset, atEnd) {
                for (var i = 0; i < texts.length; i++) {
                    var length = texts[i].data.length;
                    if (offset < length || (offset === length && (atEnd || i === texts.length - 1))) return [texts[i], offset];
                    offset -= length;
                }
                return null;
            }
            return spans.map(function(span) {
                var start = point(span[0], false), end = point(span[1], true);
                if (!start || !end) return null;
                var range = new Range();
                range.setStart(start[0], start[1]);
                range.setEnd(end[0], end[1]);
                return range;
            }).filter(Boolean);
        }
        function setClass(el, name, on) {
            if (el.classList.contains(name) !== on) el.classList.toggle(name, on);
        }
        // Comments sharing a line with text, while hidden (reachesHiddenComment).
        var hiddenRanges = [];
        function mark() {
            queued = false;
            var current = cursorBlock();
            if (typedBlock && current !== typedBlock) typedBlock = null;
            var found = false;
            var inline = [];
            ncRoot.querySelectorAll('.lexical-root').forEach(function(root) {
                var open = false;
                Array.prototype.forEach.call(root.children, function(block) {
                    var hideLines = [];
                    var whole = false;
                    // A paragraph's lines, split at its line breaks: [br before the line, nodes on it].
                    var lines = [{ br: null, nodes: [] }];
                    if (block.localName === 'p') {
                        Array.prototype.forEach.call(block.childNodes, function(node) {
                            if (node.nodeName === 'BR') lines.push({ br: node, nodes: [] });
                            else lines[lines.length - 1].nodes.push(node);
                        });
                    } else {
                        lines[0].nodes = [block];
                    }
                    var spansFound = false;
                    var results = lines.map(function(line) {
                        var result = scanComments(line.nodes.map(function(node) { return node.textContent; }).join(''), open);
                        open = result.open;
                        if (result.spans.length || result.whole) spansFound = true;
                        return result;
                    });
                    if (block === typedBlock || !spansFound) {
                        // Left as is
                    } else if (results.every(function(result) { return result.whole; })) {
                        whole = true;
                    } else {
                        var shownBefore = false;
                        lines.forEach(function(line, i) {
                            var result = results[i];
                            var elementsOnly = line.nodes.length && line.nodes.every(function(node) { return node.nodeType === 1; });
                            if (block.localName === 'p' && result.whole && elementsOnly) {
                                hideLines.push.apply(hideLines, line.nodes);
                                if (line.br) hideLines.push(line.br);
                            } else {
                                // The first line shown loses its line break when every line before it is hidden.
                                if (!shownBefore && line.br) hideLines.push(line.br);
                                shownBefore = true;
                                inline.push.apply(inline, textRanges(line.nodes, result.spans));
                            }
                        });
                    }
                    if (whole || hideLines.length || inline.length) found = true;
                    setClass(block, 'nc-md-comment', whole);
                    block.querySelectorAll('.nc-md-comment-line').forEach(function(el) {
                        if (hideLines.indexOf(el) < 0) setClass(el, 'nc-md-comment-line', false);
                    });
                    hideLines.forEach(function(el) { setClass(el, 'nc-md-comment-line', true); });
                });
            });
            var shown = ncRoot.classList.contains('nc-show-comments');
            hiddenRanges = shown ? [] : inline;
            if (window.CSS && CSS.highlights && window.Highlight) {
                var highlight = new Highlight();
                inline.forEach(function(range) { highlight.add(range); });
                CSS.highlights.set(shown ? 'nc-comment-shown' : 'nc-comment-hidden', highlight);
                CSS.highlights.delete(shown ? 'nc-comment-hidden' : 'nc-comment-shown');
            }
            var markdown = ncRoot.querySelector('button.nc-markdown-mode');
            var formatted = ncRoot.querySelector('.lexical-root');
            if (found && markdown && formatted && formatted.offsetHeight > 0) {
                var className = markdown.className.replace('nc-markdown-mode', 'nc-comment-toggle');
                if (toggle.className !== className) toggle.className = className;
                // Appended after Sveltia's buttons, at the far right.
                if (toggle.parentElement !== markdown.parentElement) markdown.parentElement.appendChild(toggle);
            } else {
                toggle.remove();
            }
        }
        function queue() {
            if (!queued) { queued = true; window.requestAnimationFrame(mark); }
        }
        new MutationObserver(queue).observe(ncRoot, { childList: true, subtree: true, characterData: true });
        document.addEventListener('selectionchange', queue);

        function hiddenComment(block) {
            return block && block.classList.contains('nc-md-comment') && !ncRoot.classList.contains('nc-show-comments');
        }
        function textBetween(startNode, startOffset, endNode, endOffset) {
            var range = new Range();
            range.setStart(startNode, startOffset);
            range.setEnd(endNode, endOffset);
            return range.toString();
        }
        // Whether ranges a and b share any text.
        function overlaps(a, b) {
            var later = a.compareBoundaryPoints(Range.START_TO_START, b) > 0 ? a : b;
            var earlier = a.compareBoundaryPoints(Range.END_TO_END, b) < 0 ? a : b;
            if (later.compareBoundaryPoints(Range.START_TO_END, earlier) >= 0) return false;
            return textBetween(later.startContainer, later.startOffset, earlier.endContainer, earlier.endOffset).length > 0;
        }
        // Whether the edit (Backspace = 'back', Delete = 'forward', else typing or replacing the selection)
        // would reach a hidden comment.
        function reachesHiddenComment(direction) {
            var selection = document.getSelection();
            if (!selection || !selection.rangeCount) return false;
            var range = selection.getRangeAt(0);
            var root = range.startContainer.parentElement && range.startContainer.parentElement.closest('.lexical-root');
            if (!root || !ncRoot.contains(root) || ncRoot.classList.contains('nc-show-comments')) return false;
            if (!range.collapsed) {
                return Array.prototype.some.call(root.querySelectorAll('.nc-md-comment, .nc-md-comment-line'), function(el) {
                    return range.intersectsNode(el);
                }) || hiddenRanges.some(function(hidden) { return overlaps(range, hidden); });
            }
            // A cursor in or beside an invisible comment on a line: Backspace with comment text before it,
            // Delete with comment text after it, or typing inside it.
            var node = range.startContainer, offset = range.startOffset;
            var inComment = hiddenRanges.some(function(hidden) {
                try { if (hidden.comparePoint(node, offset) !== 0) return false; } catch (e) { return false; }
                var before = textBetween(hidden.startContainer, hidden.startOffset, node, offset).length;
                var after = textBetween(node, offset, hidden.endContainer, hidden.endOffset).length;
                return direction === 'back' ? before > 0 : direction === 'forward' ? after > 0 : before > 0 && after > 0;
            });
            if (inComment) return true;
            if (!direction) return false;
            var block = range.startContainer.nodeType === 1 && range.startContainer.parentElement === root
                ? range.startContainer : range.startContainer.parentElement.closest('.lexical-root > *');
            if (!block) return false;
            // At the block's start (Backspace) or end (Delete), the edit merges with the block beside it.
            var edge = document.createRange();
            edge.selectNodeContents(block);
            if (direction === 'back') edge.setEnd(range.startContainer, range.startOffset);
            else edge.setStart(range.startContainer, range.startOffset);
            if (edge.toString().length) return false;
            return hiddenComment(direction === 'back' ? block.previousElementSibling : block.nextElementSibling);
        }
        function protect(e, direction) {
            if (!reachesHiddenComment(direction)) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            ncRoot.classList.add('nc-show-comments');
            label();
        }
        ncRoot.addEventListener('keydown', function(e) {
            if (e.key === 'Backspace') protect(e, 'back');
            else if (e.key === 'Delete') protect(e, 'forward');
            else if (e.key === 'Enter' || (e.key.length === 1 && !e.metaKey && !e.ctrlKey)) protect(e);
        }, true);
        ['beforeinput', 'cut', 'paste', 'drop'].forEach(function(type) {
            ncRoot.addEventListener(type, function(e) {
                var input = type === 'beforeinput' ? e.inputType : '';
                protect(e, /Backward/.test(input) ? 'back' : /Forward/.test(input) ? 'forward' : null);
            }, true);
        });
    }

    // Sveltia UI's app shell adds page-wide styles to <head>: link colors and underlines (its
    // "underline links" preference marks <html>), heading sizes, paragraph margins, box-sizing, focus
    // outlines and color-scheme. With the editor inline, they would restyle the rest of the page, so
    // each rule is limited to #nc-root, inside :where() to keep its specificity. The --sui- variables
    // stay page-wide, and rules scoped to Sveltia's components are left alone.
    function scopeCmsPageStyles() {
        var style = findCmsPageStyle();
        if (!style) {
            if (!scopeCmsPageStyles.observer) {
                scopeCmsPageStyles.observer = new MutationObserver(function() {
                    if (!findCmsPageStyle()) return;
                    scopeCmsPageStyles.observer.disconnect();
                    scopeCmsPageStyles.observer = null;
                    scopeCmsPageStyles();
                });
                scopeCmsPageStyles.observer.observe(document.head, { childList: true });
            }
            return;
        }
        // The formatted view uses the page's font (set on <body>), not Sveltia's.
        var ncRoot = document.getElementById('nc-root'), page = getComputedStyle(document.body);
        if (ncRoot) {
            ncRoot.style.setProperty('--nc-page-font-family', page.fontFamily);
            ncRoot.style.setProperty('--nc-page-font-size', page.fontSize);
            ncRoot.style.setProperty('--nc-page-line-height', page.lineHeight);
        }
        if (style.dataset.scoped || !style.sheet) return;
        style.dataset.scoped = 'true';
        scopeCmsRules(style.sheet.cssRules);
    }

    function findCmsPageStyle() {
        var styles = document.head.querySelectorAll('style[id^="svelte-"]');
        for (var i = 0; i < styles.length; i++) {
            if (styles[i].textContent.indexOf('[data-underline-links="true"] a') >= 0) return styles[i];
        }
        return null;
    }

    function scopeCmsRules(rules) {
        for (var i = 0; i < rules.length; i++) {
            var rule = rules[i];
            if (rule.selectorText === undefined) {
                if (rule.cssRules && !rule.name) scopeCmsRules(rule.cssRules); // @media, @supports
                continue;
            }
            if (rule.selectorText.indexOf('svelte-') >= 0) continue;
            var variables = 0, others = [];
            for (var p = 0; p < rule.style.length; p++) {
                if (rule.style[p].indexOf('--') === 0) variables++;
                else others.push(rule.style[p]);
            }
            if (!others.length) continue;
            var scoped = splitCssSelectors(rule.selectorText).map(scopeCmsSelector).join(', ');
            if (!variables) {
                rule.selectorText = scoped;
                continue;
            }
            // The light and dark theme rules set color-scheme beside the theme's colors. The colors stay
            // page-wide, since variables defined on <html> refer to them; color-scheme moves to a new rule.
            var declarations = others.map(function(name) {
                var priority = rule.style.getPropertyPriority(name);
                return name + ':' + rule.style.getPropertyValue(name) + (priority ? ' !' + priority : '');
            }).join(';');
            others.forEach(function(name) { rule.style.removeProperty(name); });
            try {
                (rule.parentRule || rule.parentStyleSheet).insertRule(scoped + '{' + declarations + '}', i + 1);
                i++; // past the inserted rule
            } catch (e) {}
        }
    }

    // ":root[data-theme=dark]" becomes ":root[data-theme=dark] :where(#nc-root)",
    // ":is(:root, :host)[data-underline-links="true"] a" puts :where(#nc-root) before the a,
    // and "h1" becomes ":where(#nc-root) h1:where(:not(.lexical-root *))".
    function scopeCmsSelector(selector) {
        var root = selector.match(/^(?::root|:host|html|:is\(:root, ?:host\))(?:\[[^\]]*\]|:not\([^)]*\))*/);
        if (root && /^(\s|$)/.test(selector.slice(root[0].length))) {
            return root[0] + ' :where(#nc-root)' + excludeCmsFormattedText(selector.slice(root[0].length));
        }
        return ':where(#nc-root) ' + excludeCmsFormattedText(selector);
    }

    // Sveltia's typography (headings, paragraphs, lists, links, code, tables, quotes) is left off the
    // text in the formatted view (.lexical-root), which shows the page's own formatting instead.
    function excludeCmsFormattedText(selector) {
        var depth = 0, start = 0; // the last compound, after the last space outside (...) and [...]
        for (var i = 0; i < selector.length; i++) {
            var c = selector.charAt(i);
            if (c === '(' || c === '[') depth++;
            else if (c === ')' || c === ']') depth--;
            else if (c === ' ' && depth === 0) start = i + 1;
        }
        var subject = selector.slice(start);
        if (!/^(?:h[1-6]|strong|a|pre|code|table|blockquote|:is\((?:p|ul|ol|dl|code|pre|th|td)\b)(?![\w-])/.test(subject)) {
            return selector;
        }
        return selector + ':where(:not(.lexical-root *))';
    }

    // Splits a selector list at its top-level commas, not those inside :is(...) and the like.
    function splitCssSelectors(list) {
        var parts = [], depth = 0, start = 0;
        for (var i = 0; i < list.length; i++) {
            var c = list.charAt(i);
            if (c === '(' || c === '[') depth++;
            else if (c === ')' || c === ']') depth--;
            else if (c === ',' && depth === 0) {
                parts.push(list.slice(start, i).trim());
                start = i + 1;
            }
        }
        parts.push(list.slice(start).trim());
        return parts;
    }

    // Copies the entry editor's toolbar Save button below its last field (the text box of a README),
    // with the same look, label and disabled state. Clicking the copy clicks the toolbar's Save.
    function addCmsSaveCopy(ncRoot) {
        if (ncRoot.dataset.saveCopy) return;
        ncRoot.dataset.saveCopy = 'true';
        var copy = document.createElement('button');
        copy.type = 'button';
        var original = null;
        var mirror = new MutationObserver(syncCopy);
        function syncCopy() {
            if (!original) return;
            copy.className = original.className;
            copy.innerHTML = original.innerHTML;
            copy.disabled = original.disabled;
            copy.setAttribute('aria-disabled', original.getAttribute('aria-disabled') || 'false');
        }
        copy.addEventListener('click', function() {
            if (!original || !original.isConnected || original.disabled) return;
            var save = original;
            var afterSave = cmsAfterSave;
            save.click();
            // launchCMS({closeOnSave:true}): once saved, the editor closes, rather than showing Sveltia's
            // view of the saved entry.
            if (afterSave) {
                whenCmsSaved(save).then(function(saved) { if (saved) afterSave(); });
            }
        });
        var wrap = document.createElement('div');
        wrap.className = 'nc-save-copy';
        wrap.appendChild(copy);

        var queued = false;
        function place() {
            queued = false;
            var save = ncRoot.querySelector('.content-editor > .sui.toolbar button[aria-keyshortcuts$="+S"]');
            var pane = ncRoot.querySelector('.content-editor .pane[data-mode="edit"]');
            var fields = pane ? Array.prototype.filter.call(pane.querySelectorAll('section.field[role="group"]'),
                function(field) { return !field.parentElement.closest('section.field'); }) : [];
            var lastField = fields[fields.length - 1];
            if (!save || !lastField) { wrap.remove(); return; }
            if (save !== original) {
                original = save;
                mirror.disconnect();
                mirror.observe(save, { attributes: true, childList: true, subtree: true, characterData: true });
                syncCopy();
            }
            if (lastField.nextElementSibling !== wrap) lastField.insertAdjacentElement('afterend', wrap);
        }
        new MutationObserver(function() {
            if (!queued) { queued = true; window.requestAnimationFrame(place); }
        }).observe(ncRoot, { childList: true, subtree: true });
    }

    // While the entry editor is open, #nc-root grows to fit its fields, so the edit pane doesn't scroll,
    // and shrinks as text is removed, down to its starting or dragged height (data-base-height).
    // With launchCMS({fitContent:true}), a one-file editor starts short instead: it shrinks to fit its
    // text, down to CMS_FIT_MIN_HEIGHT, unless a height was dragged.
    var CMS_FIT_MIN_HEIGHT = 200;
    function addCmsAutoHeight(ncRoot) {
        if (ncRoot.dataset.autoHeight) return;
        ncRoot.dataset.autoHeight = 'true';
        var queued = false;
        function fit() {
            queued = false;
            if (ncRoot.style.display === 'none') return;
            fitStartScreen();
            var height = ncRoot.offsetHeight;
            var base = parseFloat(ncRoot.dataset.baseHeight) || height;
            var target = base;
            var scroller = ncRoot.querySelector('.content-editor .pane[data-mode="edit"] [id$="-pane-body"] > .content');
            if (scroller && ncRoot.dataset.fitContent && !ncRoot.dataset.resized) base = CMS_FIT_MIN_HEIGHT;
            if (scroller) {
                var overflow = scroller.scrollHeight - scroller.clientHeight;
                if (overflow > 1) {
                    target = height + overflow;
                } else {
                    // Unused space below the fields, including each child's bottom margin.
                    var box = scroller.getBoundingClientRect();
                    var contentBottom = box.top;
                    Array.prototype.forEach.call(scroller.children, function(child) {
                        var bottom = child.getBoundingClientRect().bottom + parseFloat(getComputedStyle(child).marginBottom);
                        contentBottom = Math.max(contentBottom, bottom);
                    });
                    var slack = box.bottom - parseFloat(getComputedStyle(scroller).paddingBottom) - contentBottom;
                    target = slack > 4 ? height - slack : height;
                }
            }
            target = Math.max(base, Math.round(target));
            if (Math.abs(target - height) > 1) ncRoot.style.height = target + 'px';
        }
        // Sveltia's start screen (logo, title and spinner) shows while the editor opens. Until it's gone,
        // #nc-root is at least tall enough for it and its bottom padding (injectInlineCmsStyles).
        function fitStartScreen() {
            var inner = ncRoot.querySelector('.container > .inner:has(> img.logo)');
            if (!inner) {
                if (ncRoot.style.minHeight) ncRoot.style.minHeight = '';
                return;
            }
            var container = inner.parentElement;
            var rootBox = ncRoot.getBoundingClientRect();
            var containerBox = container.getBoundingClientRect();
            var minHeight = inner.getBoundingClientRect().bottom - rootBox.top
                + parseFloat(getComputedStyle(container).paddingBottom)
                + (rootBox.bottom - containerBox.bottom); // The resize bar below the app shell
            minHeight = Math.ceil(minHeight) + 'px';
            if (ncRoot.style.minHeight !== minHeight) ncRoot.style.minHeight = minHeight;
        }
        function queueFit() {
            if (!queued) { queued = true; window.requestAnimationFrame(fit); }
        }
        new MutationObserver(queueFit).observe(ncRoot, { childList: true, subtree: true, characterData: true });
        ncRoot.addEventListener('nc-fit', queueFit); // from the text box's drag bar, whose resize isn't a mutation seen here
    }

    // heightRatio scales the initial height, the window space below #nc-root (at least 400px),
    // then extraHeight pixels are added.
    // Keeps #nc-root no wider than el, also as the window resizes. Without el, the limit is removed.
    var cmsWidthOf = null;
    function matchCmsWidth(ncRoot, el) {
        cmsWidthOf = el || null;
        function apply() {
            ncRoot.style.maxWidth = (cmsWidthOf && cmsWidthOf.isConnected) ? cmsWidthOf.getBoundingClientRect().width + 'px' : '';
        }
        if (!ncRoot.dataset.matchWidth) {
            ncRoot.dataset.matchWidth = 'true';
            window.addEventListener('resize', apply);
        }
        apply();
    }

    // widthOf: an element whose width #nc-root keeps to, e.g. the Markdown div beside a floated column.
    function prepareInlineCmsRoot(target, heightRatio, extraHeight, fitContent, widthOf) {
        var anchor = resolveCmsTarget(target) || document.getElementById('editPageBtn') || document.body;
        var ncRoot = document.getElementById('nc-root');
        var appShell = getExistingCmsShell();
        injectInlineCmsStyles();
        scopeCmsPageStyles();

        if (!ncRoot) {
            ncRoot = document.createElement('div');
            ncRoot.id = 'nc-root';
        }

        // flow-root with auto width keeps it beside a floated column (e.g. the projects page's Issues
        // widget), the width the Markdown above it gets from its own flow-root (loadIntoDiv), rather than running under it.
        ncRoot.style.display = 'flow-root';
        ncRoot.style.position = 'relative';
        ncRoot.style.width = '';
        ncRoot.style.minHeight = '';
        ncRoot.style.inset = '';
        matchCmsWidth(ncRoot, resolveCmsTarget(widthOf));
        if (fitContent) ncRoot.dataset.fitContent = 'true';
        else delete ncRoot.dataset.fitContent;

        if (appShell && appShell.parentNode !== ncRoot) {
            ncRoot.appendChild(appShell);
        }

        if (anchor === document.body) {
            document.body.appendChild(ncRoot);
        } else if (ncRoot.parentNode !== anchor.parentNode || ncRoot.previousElementSibling !== anchor) {
            anchor.insertAdjacentElement('afterend', ncRoot);
        }
        addCmsResizeHandle(ncRoot);
        addCmsTextResizeHandle(ncRoot);
        addCmsSaveCopy(ncRoot);
        addCmsFieldMenuCopy(ncRoot);
        addCmsAutoHeight(ncRoot);
        addCmsTextOverrides(ncRoot);
        addCmsMarkdownLabel(ncRoot);
        addCmsCommentToggle(ncRoot);

        // A height dragged by the user is kept when the editor is opened again.
        if (!ncRoot.dataset.resized) {
            var top = ncRoot.getBoundingClientRect().top;
            var startHeight = Math.max(400, window.innerHeight - top) * (heightRatio || 1) + (extraHeight || 0);
            // A one-file editor's loading panel starts at half that; it then fits its text (addCmsAutoHeight).
            if (fitContent) startHeight /= 2;
            ncRoot.style.height = Math.round(startHeight) + 'px';
            ncRoot.dataset.baseHeight = ncRoot.offsetHeight;
        }

        return ncRoot;
    }

    function prepareFullPageCmsRoot() {
        var ncRoot = document.getElementById('nc-root');
        var appShell = getExistingCmsShell();
        if (ncRoot && appShell && appShell.parentNode === ncRoot) {
            document.body.appendChild(appShell);
        }
        if (ncRoot && !ncRoot.children.length) {
            ncRoot.remove();
        }
    }

    // The page's own hash, e.g. #style=maestro&display=about, which Sveltia's route replaces in the
    // address bar while the CMS is open. closeCMS puts it back.
    var cmsPageHash = '';

    // What the Save copy below the fields calls once a save finishes, from launchCMS({closeOnSave:true}):
    // options.onClose (the page's own close steps), else closeCMS. null when the editor stays open.
    var cmsAfterSave = null;


    // The open entry's toolbar Save button when it has changes to save (Sveltia enables it only then), else null.
    function cmsPendingSave() {
        var save = document.querySelector('#nc-root .content-editor > .sui.toolbar button[aria-keyshortcuts$="+S"]');
        return (save && !save.disabled && save.getAttribute('aria-disabled') !== 'true') ? save : null;
    }

    // Resolves true once a save started by clicking save finishes (the button turns disabled with
    // no save in progress), or false if it fails (the button turns enabled again), is cancelled in
    // the Commit Message dialog (prompt_commit_messages), or takes over a minute. Time spent in that
    // dialog (a modal <dialog>) doesn't count.
    function whenCmsSaved(save) {
        return new Promise(function(resolve) {
            var started = Date.now(), wasDisabled = false;
            (function check() {
                var progress = document.querySelector('#nc-root .content-editor .save-progress');
                var busy = !!progress && !!progress.textContent.trim();
                if (!save.isConnected) return resolve(true);
                if (document.querySelector('dialog[open]')) {
                    started = Date.now();
                    setTimeout(check, 250);
                    return;
                }
                if (save.disabled) wasDisabled = true;
                if (save.disabled && !busy && Date.now() - started > 400) return resolve(true);
                if (wasDisabled && !save.disabled) return resolve(false);
                // Still enabled well after the click or the dialog closing: the dialog was cancelled.
                if (!wasDisabled && Date.now() - started > 1500) return resolve(false);
                if (Date.now() - started > 60000) return resolve(false);
                setTimeout(check, 250);
            })();
        });
    }

    // For a Close Editor button (anchor): with changes to save, shows a "Save Change" / "Not Yet" menu below
    // it, styled like the Edit button's menu. Save Change saves, then calls close; Not Yet calls close
    // without saving. Without changes, closes now.
    window.closeCMSAsking = function(anchor, close) {
        var save = cmsPendingSave();
        var old = document.querySelector('.nc-close-menu');
        if (old) old.remove();
        if (!save || !anchor) { close(); return; }
        if (typeof _injectMdEditorStyles === 'function') _injectMdEditorStyles();
        var menu = document.createElement('div');
        menu.className = 'md-edit-dropdown nc-close-menu';
        menu.setAttribute('role', 'menu');
        var saveButton = document.createElement('div');
        saveButton.className = 'md-edit-item'; saveButton.setAttribute('role', 'menuitem'); saveButton.textContent = 'Save Change';
        var notYet = document.createElement('div');
        notYet.className = 'md-edit-item'; notYet.setAttribute('role', 'menuitem'); notYet.textContent = 'Not Yet';
        menu.append(saveButton, notYet);
        document.body.appendChild(menu);
        // Placed like the Edit menu: just below the button, right edges lined up.
        var rect = anchor.getBoundingClientRect();
        menu.style.top = (rect.bottom + 2) + 'px';
        menu.style.left = Math.max(8, Math.min(rect.right - menu.offsetWidth, window.innerWidth - menu.offsetWidth - 8)) + 'px';

        function dismiss() {
            menu.remove();
            document.removeEventListener('click', onOutside, true);
        }
        function onOutside(e) {
            if (!menu.contains(e.target)) dismiss();
        }
        // Added after this click finishes, so the click that opened the menu doesn't close it.
        setTimeout(function() { document.addEventListener('click', onOutside, true); });
        notYet.addEventListener('click', function() {
            dismiss();
            close();
        });
        saveButton.addEventListener('click', function() {
            document.removeEventListener('click', onOutside, true);
            menu.textContent = '';
            var saving = document.createElement('div');
            saving.className = 'md-edit-item'; saving.textContent = 'Saving…';
            menu.append(saving);
            save.click();
            whenCmsSaved(save).then(function(saved) {
                if (saved) {
                    menu.remove();
                    close();
                } else {
                    // Cancelled in the Commit Message dialog, or failed (Sveltia shows the error); the editor stays open.
                    saving.textContent = 'Not saved';
                    setTimeout(menu.remove.bind(menu), 4000);
                }
            });
        });
    };

    // Sveltia CMS can't be unloaded once started, so closing hides #nc-root; launchCMS shows it
    // again, still signed in. Also swaps Sveltia's #/... route in the address bar for the page's hash.
    window.closeCMS = function() {
        var ncRoot = document.getElementById('nc-root');
        if (ncRoot) ncRoot.style.display = 'none';
        if (location.hash.indexOf('#/') === 0) {
            history.replaceState(null, '', location.pathname + location.search + cmsPageHash);
        }
    };

    // Whether the inline CMS is showing, optionally right after target (the element it was opened below).
    window.isCmsOpen = function(target) {
        var ncRoot = document.getElementById('nc-root');
        if (!ncRoot || ncRoot.style.display === 'none' || !getExistingCmsShell()) return false;
        if (!target) return true;
        var anchor = resolveCmsTarget(target);
        return !!anchor && ncRoot.previousElementSibling === anchor;
    };

    // Sveltia's Restore Default (in the field, language and editor "..." menus) sets fields to their default:
    // in the CMS config, and empties those without one, as a README's Body. Here it acts as Revert Changes
    // (Revert All Changes in the editor menu) instead, returning to the content from before editing,
    // so it changes nothing before any edits. The labels are Sveltia's English ones.
    var cmsRestoreDefaultKept = false;
    function keepContentOnRestoreDefault() {
        if (cmsRestoreDefaultKept) return;
        cmsRestoreDefaultKept = true;
        document.addEventListener('click', function(e) {
            var item = e.target.closest && e.target.closest('.sui.menu [role="menuitem"]');
            if (!item || item.textContent.trim() !== 'Restore Default') return;
            e.preventDefault();
            e.stopImmediatePropagation();
            var revert = Array.prototype.find.call(item.closest('.sui.menu').querySelectorAll('[role="menuitem"]'), function(el) {
                return /^Revert (All )?Changes$/.test(el.textContent.trim());
            });
            if (revert && !revert.disabled && revert.getAttribute('aria-disabled') !== 'true') {
                revert.click(); // Closes the menu too
            } else {
                // No changes to revert. Escape closes the menu, which stops it reaching the editor.
                item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
            }
        }, true);
    }

    window.launchCMS = function(options) {
        options = options || {};
        var inline = (typeof options.inline === 'boolean') ? options.inline : !!window.cmsInlineEditor;
        var appShell = getExistingCmsShell();
        keepContentOnRestoreDefault();

        if (inline) {
            prepareInlineCmsRoot(options.target, options.heightRatio, options.extraHeight, options.fitContent, options.widthOf);
            document.getElementById('nc-root').classList.toggle('nc-hide-editor-toolbar', !!options.hideEditorToolbar);
            cmsAfterSave = options.closeOnSave ? (options.onClose || window.closeCMS) : null;
        } else {
            prepareFullPageCmsRoot();
        }

        // options.route, e.g. '#/collections/page/entries/markdown', opens that view of the CMS.
        // Sveltia CMS reads the whole hash as its route, so a page hash like #editor=readme
        // would show "Page not found". Without a route, those open the CMS home (#/) instead.
        // Page params after a Sveltia route, as in #/collections/posts&editor=files, are dropped
        // so Sveltia doesn't look for a collection named "posts&editor=files".
        var route = options.route;
        var paramStart = location.hash.split('?')[0].indexOf('&');
        if (location.hash.indexOf('#/') !== 0) {
            cmsPageHash = location.hash;
        } else if (paramStart > 0) {
            cmsPageHash = '#' + location.hash.slice(paramStart + 1);
        }
        if (!route && location.hash.indexOf('#/') !== 0) {
            route = '#/';
        } else if (!route && paramStart > 0) {
            route = location.hash.slice(0, paramStart);
        }
        if (window.CMS && appShell) {
            if (route) location.hash = route; // Sveltia follows hash changes
            return Promise.resolve();
        }
        if (route) history.replaceState(null, '', location.pathname + location.search + route);

        window.CMS_MANUAL_INIT = true;

        // options.config is passed to CMS.init(). Include load_config_file: false to skip
        // support/site/config.yaml. Sveltia CMS ignores init calls after the first one.
        var startCms = function() {
            if (window.CMS && typeof window.CMS.init === 'function') {
                // The top-level i18n block in support/site/config.yaml is the site's hosting setting,
                // not Sveltia CMS i18n, so it's cleared unless options.config sets its own.
                var config = Object.assign({ i18n: undefined }, options.config);
                // GitHub sign-in relay from the cms: block (CloudRoot Worker's /api/cms/auth).
                // Without it, Sveltia CMS signs in through Netlify's default service.
                var siteCms = window.CMS_SITE_CONFIG || {};
                if (siteCms.auth_base_url) {
                    config.backend = Object.assign({
                        base_url: siteCms.auth_base_url,
                        auth_endpoint: siteCms.auth_endpoint || 'api/cms/auth'
                    }, config.backend);
                }
                window.CMS.init({ config: config });
                return;
            }
            console.error('launchCMS: window.CMS.init is not available after loading Sveltia CMS.');
        };

        // The npm release, or a local build of the git-ignored sveltia-cms reference clone when the site
        // config sets cms: local_build: true. Checked only then, since a missing build logs a 404.
        var localCmsScript = webrootPath('/sveltia-cms/package/dist/sveltia-cms.js');
        var cdnCmsScript = 'https://unpkg.com/@sveltia/cms/dist/sveltia-cms.js';
        var cmsScriptPath = Promise.resolve(window.cmsSiteConfigReady)
            .then(function(cfg) {
                if (!cfg || !cfg.local_build) return cdnCmsScript;
                return fetch(localCmsScript, { method: 'HEAD' })
                    .then(function(r) { return r.ok ? localCmsScript : cdnCmsScript; });
            })
            .catch(function() { return cdnCmsScript; });
        var ready = (typeof window.loadWebrootYaml === 'function')
            ? window.loadWebrootYaml().catch(function() {
                return { path: null, text: null, default: '', sites: {} };
            })
            : Promise.resolve();

        return Promise.all([cmsScriptPath, ready]).then(function(results) {
            loadScript(results[0], startCms);
        });
    };

    return window.launchCMS;
}

window.defineLaunchCMS = defineLaunchCMS;
defineLaunchCMS();


function initNcRoot() {
    var ncRoot = document.getElementById('nc-root');
    if (ncRoot && !ncRoot.style.height) {
        ncRoot.style.position = 'relative';
        ncRoot.style.width = '100%';
        window.requestAnimationFrame(function() {
            var top = ncRoot.getBoundingClientRect().top;
            ncRoot.style.height = Math.max(400, window.innerHeight - top) + 'px';
        });
    }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', function() { initTopNavOffset(); initNcRoot(); });
} else {
  initTopNavOffset();
  initNcRoot();
}

// Loads the webroot's site config (support/site/config.yaml), remembering in sessionStorage when there isn't one.
// Parses default: and sites: into window.WEBROOT_CONFIG.
// Returns a Promise<{ path, text, default, sites }> shared across all callers.
window.SITE_CONFIG_PATH = siteConfigPath(); // Within the webroot holding localsite, which may be in folders
function siteConfigPath() {
    var path = webrootPath('/support/site/config.yaml');
    // model.earth serves the webroot repo's files from model.earth/webroot/
    var url = new URL(path, location.href);
    if ((url.hostname === 'model.earth' || url.hostname === 'www.model.earth') && url.pathname.indexOf('/webroot/') !== 0) {
        url.pathname = '/webroot' + url.pathname;
        return url.origin === location.origin ? url.pathname : url.href;
    }
    return path;
}
(function() {
    var SESSION_KEY = 'webrootYamlPath';
    var _promise = null;

    function parseWebrootConfig(text) {
        var config = { default: '', sites: {} };
        var lines = text.split('\n');
        var scope = 'root';
        var currentId = null;
        for (var i = 0; i < lines.length; i++) {
            var raw = lines[i];
            var trimmed = raw.replace(/^\s+/, '');
            var indent = raw.length - trimmed.length;
            if (!trimmed || trimmed[0] === '#') continue;
            var km = trimmed.match(/^([\w._-]+):\s*(.*)/);
            if (!km) continue;
            var key = km[1], val = km[2].trim().replace(/^["']|["']$/g, '');
            if (indent === 0) {
                scope = 'root'; currentId = null;
                if (key === 'default') config.default = val;
                else if (key === 'sites' && !val) scope = 'sites';
                continue;
            }
            if (scope === 'sites' && indent === 2 && !val) { currentId = key; config.sites[currentId] = {}; continue; }
            if (scope === 'sites' && indent === 4 && currentId) config.sites[currentId][key] = val;
        }
        return config;
    }

    window.loadWebrootYaml = function() {
        if (_promise) return _promise;
        _promise = new Promise(function(resolve) {
            function done(path, text) {
                sessionStorage.setItem(SESSION_KEY, path);
                var config = parseWebrootConfig(text);
                window.WEBROOT_CONFIG = config;
                resolve({ path: path, text: text, default: config.default, sites: config.sites });
            }
            function none(remember) {
                if (remember) sessionStorage.setItem(SESSION_KEY, 'none');
                resolve({ path: null, text: null, default: '', sites: {} });
            }
            // 'none' means this session already found no config, so skip the request
            // TEMPORARY: model.earth ignores 'none', since it was saved before the config moved to /webroot/. Remove this exemption after Nov 1, 2026.
            var ignoreNone = location.hostname === 'model.earth' || location.hostname === 'www.model.earth';
            if (!ignoreNone && sessionStorage.getItem(SESSION_KEY) === 'none') {
                resolve({ path: null, text: null, default: '', sites: {} });
                return;
            }
            // Only a 404 is remembered. Other failures, such as a fetch cut off by a reload, retry on the next page.
            fetch(window.SITE_CONFIG_PATH)
                .then(function(r) {
                    if (r.ok) return r.text().then(function(t) { done(window.SITE_CONFIG_PATH, t); });
                    none(r.status === 404);
                })
                .catch(function() { none(false); });
        });
        // The sites config.yaml lists, which getHashsite() checks a #site= value against
        _promise.then(function(result) {
            window.WEBROOT_SITES = result.sites || {};
            var hashSite = typeof getHash === 'function' ? getHash().site : '';
            if (hashSite && !window.WEBROOT_SITES[hashSite]) {
                console.warn('#site=' + hashSite + ' is not a site in support/site/config.yaml | Ignored');
                setModelsite(getModelsite());
            }
        });
        return _promise;
    };
})();

initFullscreenVoice();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initFullscreenTalk);
else initFullscreenTalk();
initBeanToggle();
consoleLog("end localsite");
