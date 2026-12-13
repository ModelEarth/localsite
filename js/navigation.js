/* Localsite Filters */
// hashChanged() responds to hash changes
// loadLocalObjectLayers(1) - Loads all layers for layer settings. Also loads localObject.layers for later use when showApps clicked. Also adds state hash for layers requiring a state.
// Works WITHOUT map.js. Loads map.js if hash.show gets populated.

// FLOW
// renderMapShapeAfterPromise() loads topo shapes - For #geomap in search filters
// showTabulatorList() renders country and state lists
// updateMapColors() uses values in sorted column to place color scale on map shapes

// Map click → goHash() → hash change → updateSelectedTableRows() → geotable.selectRow() → rowSelected event WITHOUT goHash() again.

// We disable the rowSelected event handler during the updateSelectedTableRows function so it doesn't re-fire the goHash().


// TO DO: Unselecting county on map is not unchecking tabulator checkbox

if(typeof window.local_app == 'undefined') { window.local_app = {}; console.log("BUG: Move navigation.js after localsite.js"); } // In case navigation.js included before localsite.js
var local_app = window.local_app; // Reference to global local_app
if(typeof layerControls=='undefined') { var layerControls = {}; } // Object containing one control for each map on page.
if(typeof dataObject == 'undefined') { var dataObject = {}; }
if(typeof localObject == 'undefined') { var localObject = {};} // localObject.geo will save a list of loaded counties for multiple states
if(typeof localObject.stateCountiesLoaded == 'undefined') { localObject.stateCountiesLoaded = []; } // Holds a geo code for each state and province loaded. (but not actual counties)
if(typeof localObject.geo == 'undefined') { localObject.geo = []; } // Holds counties.
localObject.us_stateIDs = {AL:1,AK:2,AZ:4,AR:5,CA:6,CO:8,CT:9,DE:10,FL:12,GA:13,HI:15,ID:16,IL:17,IN:18,IA:19,KS:20,KY:21,LA:22,ME:23,MD:24,MA:25,MI:26,MN:27,MS:28,MO:29,MT:30,NE:31,NV:32,NH:33,NJ:34,NM:35,NY:36,NC:37,ND:38,OH:39,OK:40,OR:41,PA:42,RI:44,SC:45,SD:46,TN:47,TX:48,UT:49,VT:50,VA:51,WA:53,WV:54,WI:55,WY:56,AS:60,GU:66,MP:69,PR:72,VI:78};
// Later: localObject.stateZipsLoaded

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

/* Allows map to remove selected shapes when backing up. */
document.addEventListener('hashChangeEvent', function (elem) {
    console.log("navigation.js detects URL hashChangeEvent");
    syncMultipleStates();
    hashChanged();
}, false);
if(typeof hiddenhash == 'undefined') {
    var hiddenhash = {};
}
function updateCountiesTabText() {
    let hash = getHash();
    let geoIds = (hash.geo || "").split(",").filter(Boolean);
    if (geoIds.length === 1) {
        // One county shows its name, e.g. "Fulton County". localObject.geo names include the state ("Fulton County, GA").
        // Until the county data loads, the tab shows "1 County", then the name once the data arrives (below).
        let match = localObject.geo && localObject.geo.find(function(row) { return row.id === geoIds[0]; });
        let countyName = match && match.name ? match.name.split(",")[0].trim() : "";
        if (countyName && !/ County$/i.test(countyName)) countyName += " County";
        $(".countiesTabText").text(countyName || "1 County");
    } else if (geoIds.length > 1) {
        $(".countiesTabText").text(geoIds.length + " Counties");
    } else {
        $(".countiesTabText").text("Counties");
    }
}
waitForElm('.countiesTabText').then(updateCountiesTabText); // filter.html can load after the first hashChanged()
// The states in hash.state, without "all" (as in state=all on profile/), so clicking a state gives state=NC rather than state=NC,all
function hashStateList(hash) {
    return String((hash && hash.state) || "").split(",").filter(value => value && value.toLowerCase() !== "all");
}
// True when hash.state names a state. state=all is treated as no state.
function hashHasSpecificState(hash) {
    return hashStateList(hash).length > 0;
}
// True when a state in hash.state has a list of counties. us-counties-full.csv has no rows for these territories,
// and DC, a single county, isn't in us_stateIDs.
function hashStateHasCounties(hash) {
    const noCountyList = ["AS", "GU", "MP", "VI"];
    return hashStateList(hash).some(function(state) {
        const code = state.trim().toUpperCase();
        return localObject.us_stateIDs[code] && !noCountyList.includes(code);
    });
}
// #filterClickLocation only shows with counties to choose from, or chosen. The countries map isn't a state's counties.
function syncCountiesTab() {
    if (param.showstates == "false") return;
    const hash = getHash();
    $("#filterClickLocation").toggle(hash.geoview != "countries" && (!!hash.geo || hashStateHasCounties(hash)));
}
waitForElm('#filterClickLocation').then(syncCountiesTab); // filter.html can load after the first hashChanged()
// "Multiple States", "Multiple Counties" and "Multiple Countries" checkboxes in #geomapHolder (local only for now).
// Unchecked: a map click or table row click selects only that location. Checked: map clicks add and remove locations.
// The table checkboxes always add locations, and check the box once there are two.
const multipleToggleIds = {states: "multipleStates", counties: "multipleCounties", countries: "multipleCountries"};
function multipleChecked(kind) {
    const checkbox = document.getElementById(multipleToggleIds[kind]);
    return !!(checkbox && checkbox.checked);
}
function setMultiple(kind, checked) {
    const checkbox = document.getElementById(multipleToggleIds[kind]);
    if (checkbox) checkbox.checked = checked;
}
function multipleStatesChecked() { return multipleChecked("states"); }
function setMultipleStates(checked) { setMultiple("states", checked); }
// The hash's locations of each kind: state=, geo= (counties) and country=
function hashLocationList(hash, kind) {
    if (kind === "states") return hashStateList(hash);
    const value = kind === "counties" ? hash.geo : hash.country;
    return String(value || "").split(",").filter(Boolean);
}
// Several locations in the hash (from a link, the table checkboxes or Back) check the box.
// Only the toggle for the map's view shows: countries, a state's counties, or states.
function syncMultipleStates() {
    const hash = getHash();
    Object.keys(multipleToggleIds).forEach(function(kind) {
        if (hashLocationList(hash, kind).length > 1) setMultiple(kind, true);
    });
    const view = hash.geoview == "countries" ? "countries"
        : (hashHasSpecificState(hash) && hash.geoview != "country") ? "counties" : "states";
    document.querySelectorAll("#geomapHolder .multipleToggles .multipleToggle").forEach(function(label) {
        label.style.display = label.dataset.kind === view ? "" : "none";
    });
}
document.addEventListener("change", function(e) {
    const kind = e.target && Object.keys(multipleToggleIds).find(k => multipleToggleIds[k] === e.target.id);
    if (kind && !e.target.checked) {
        // Unchecking keeps only the first location of that kind in the hash
        const list = hashLocationList(getHash(), kind);
        if (list.length > 1) {
            const key = kind === "states" ? "state" : kind === "counties" ? "geo" : "country";
            goHash({[key]: list[0]});
        }
    }
});
waitForElm('#multipleStates').then(syncMultipleStates);
// True when the location filter is narrow: the map is stacked above the state list (search-filters.css),
// or the div containing #locationFilterHolder is under 800px.
function locationFilterIsNarrow() {
    const mapHolder = document.getElementById("geomapHolder");
    if (mapHolder && mapHolder.offsetWidth > 0 && getComputedStyle(mapHolder).float === "none") {
        return true;
    }
    const holder = document.getElementById("locationFilterHolder");
    const container = holder && holder.parentElement;
    return !!(container && container.clientWidth > 0 && container.clientWidth < 800);
}
// When narrow, choosing a single state drops geoview=country from the hash, which closes the location filter.
function geoviewAfterStateChoice(geoview) {
    return (geoview == "country" && locationFilterIsNarrow()) ? "" : geoview;
}
// A country's name from data already loaded: the countries table (localObject.countries, keyed by code)
// or loadCountryNames() in localsite.js. Empty until one of them has loaded.
var knownCountryNames = null;
function countryNameNow(code) {
    const upper = String(code || "").toUpperCase();
    const row = localObject["countries"] && localObject["countries"][upper];
    if (row && row.CountryName) return row.CountryName;
    return (knownCountryNames && knownCountryNames.get(upper)) || "";
}
function updateGeoviewSelectText() {
    let hash = getHash();
    let updated = false;
    // "all" (as in state=all on profile/) isn't a place name, so the menu keeps its default label
    const notAll = value => value && value.toLowerCase() !== "all";
    if ((hash.geoview == "country" || hash.geoview == "state" || !hash.geoview) && hash.state) {
        let states = hash.state.split(",").filter(notAll);
        if (states.length === 1 && typeof getState === 'function') {
            $("#geoview_select_text").text(getState(states[0]) || states[0]);
            updated = true;
        } else if (states.length > 1) {
            $("#geoview_select_text").text(states.length + " States");
            updated = true;
        }
    } else if (hash.geoview == "countries" && hash.country) {
        let countries = hash.country.split(",").filter(notAll);
        if (countries.length === 1) {
            const code = countries[0];
            const name = countryNameNow(code);
            $("#geoview_select_text").text(name || code);
            updated = true;
            if (!name && typeof loadCountryNames === 'function') {
                // The code shows until the names load, from loadCountryNames() in localsite.js or the countries table
                loadCountryNames().then(names => {
                    knownCountryNames = names;
                    const latest = getHash();
                    if (latest.geoview == "countries" && latest.country === hash.country
                            && $("#geoview_select_text").text() === code && names.get(code.toUpperCase())) {
                        $("#geoview_select_text").text(names.get(code.toUpperCase()));
                    }
                }).catch(error => console.warn("Country names for #geoview_select: " + error.message));
            }
        } else if (countries.length > 1) {
            $("#geoview_select_text").text(countries.length + " Countries");
            updated = true;
        }
    }
    if (updated) {
        $("#geoview_select_text").show();
        $("#geoview_select_open").hide();
    }
}
// The map hover box (.info) shows the selected location while the mouse isn't over a shape.
// Countries on the countries map, otherwise the counties in hash.geo, otherwise the states.
var mapInfoControl = null;
var mapInfoListenerBound = false;
var mapInfoHovering = false; // A shape's details are showing
function selectedLocationText(hash) {
    let names = [];
    const listOf = value => String(value || "").split(",").filter(v => v && v.toLowerCase() !== "all");
    if (hash.geoview == "countries") {
        const countries = localObject["countries"];
        names = listOf(hash.country).map(function(code) {
            let match = null;
            if (Array.isArray(countries)) {
                match = countries.find(row => row.Country === code);
            } else if (countries) {
                match = countries[code];
            }
            return match && match.CountryName ? match.CountryName : code;
        });
    } else if (listOf(hash.geo).length) {
        const geoIds = listOf(hash.geo);
        names = geoIds.map(function(id) {
            const match = localObject.geo && localObject.geo.find(row => row.id === id);
            let name = match && match.name ? match.name.split(",")[0].trim() : "";
            if (name && !/ County$/i.test(name)) name += " County";
            return name;
        }).filter(Boolean);
        if (!names.length) { // County names load with the state's county data
            return geoIds.length === 1 ? "1 County" : geoIds.length + " Counties";
        }
    } else {
        names = hashStateList(hash).map(st => (typeof getState === 'function' && getState(st)) || st);
    }
    if (names.length > 3) {
        return names.slice(0, 3).join(", ") + " and " + (names.length - 3) + " more";
    }
    return names.join(", ");
}
function hashChanged() {

    let loadGeomap = false;
    let hash = getHash(); // Might still include changes to hiddenhash
    const validGeoviews = ["state", "country", "countries", "county", "zip", "city", "earth"];
    const isValidGeoview = !hash.geoview || validGeoviews.includes(hash.geoview);
    console.log("hashChanged() navigation.js");
    if (hash.state != priorHash.state || hash.country != priorHash.country || hash.geoview != priorHash.geoview) {
        updateGeoviewSelectText();
        updateCountiesTabText();
    }
    // Clear geo values that don't belong to the current single state
    if (hash.geo && hash.state && !hash.state.includes(",")) {
        let stateFips = localObject.us_stateIDs[hash.state.toUpperCase()];
        if (stateFips) {
            let prefix = "US" + String(stateFips).padStart(2, "0");
            let geoIds = hash.geo.split(",").filter(Boolean);
            let valid = geoIds.filter(function(id) { return id.startsWith(prefix); });
            if (valid.length < geoIds.length) {
                goHash({"geo": valid.join(",")});
                return;
            }
        }
    }
    if (hash.geo != priorHash.geo) {
        updateCountiesTabText();
        if (location.pathname.indexOf('/localsite/info/') >= 0) {
            let earlyGeoDeselect = "";
            if (priorHash.geo) {
                const priorGeoArray = priorHash.geo.split(",");
                const hashGeoArray = hash.geo ? hash.geo.split(",") : [];
                earlyGeoDeselect = priorGeoArray.filter(value => !hashGeoArray.includes(value)).join(",");
            }
            if (hash.geoview != "country") {
                updateSelectedTableRows(hash.geo, earlyGeoDeselect, 0);
            }
        }
    }
    if (hash.geoview == "state" && !hash.state) { // When deleting state in URL
        setRegionServiceText("");
        // TO DO - Send states to tabulator somewhere. Might be intermitant.
        goHash({"geoview":"country"});

        //goHash({"geoview":""}); // Until states are sent to tabulator. Didn't help, still no state list whe reopening locations tab.

        return;
    }
    // Was getting called for each state checked. 4th check calls hashChanged() 5 times (1 + 4)
    // Add timestamp to prevent multiple calls
    consoleLog("nav hash changed " + JSON.stringify(hash));
    populateFieldsFromHash();
    productList("01","99","All Harmonized System Categories"); // Sets title for new HS hash.

    if (hash.geoview == "earth") {
        let latLonZoom = getDefaultGlobeLatLonZoom("1037"); // The Map Center setting (North America by default), or My Location
        let regionCentered = centerEarthOnHashRegion();
        testAlert("hashChanged earth: waiting for #globalMapHolder");
        Promise.all([regionCentered, waitForElm('#globalMapHolder')]).then(() => {
            testAlert("hashChanged earth: showGlobalMap");
            showGlobalMap(getEarthMapUrlFromHash(latLonZoom));
        });
        $("#geoPicker").hide();
        $(".stateFilters").hide();
    }

    let stateAbbrev = "";
    if (hash.statename) { // From Tabulator state list, convert to 2-char abbrviation
        //alert("hash.statename1 " + hash.statename);
        //alert("hiddenhash.statename1 " + hiddenhash.statename);
        onElmReady('#state_select', function() {
            //theState = $("#state_select").find(":selected").val();
            //stateAbbrev = $("#state_select[name=\"" + hash.statename + "\"]").val();
            stateAbbrev = $('#state_select option:contains(' + hash.statename + ')').val();
            $("#state_select").val(stateAbbrev);
            //alert("hiddenhash.state " + hiddenhash.state);
            hiddenhash.statename = "";
            goHash({'state':stateAbbrev,'statename':''});
        });
        return;
    }

    if (hash.state) {
        stateAbbrev = hash.state.split(",")[0].toUpperCase();
        onElmReady('#state_select', function() {
            $("#state_select").val(stateAbbrev);
        });
        // Apply early since may be used by changes to geo
        $("#state_select").val(stateAbbrev);
        if (priorHash.state && hash.state != priorHash.state) {
            console.log("hitRefreshNote is now turned off")
            //$("#hitRefreshNote").show();
        }
    } else {
        $(".locationTabText").text("United States");
    }
    if (hash.state != priorHash.state) {
        onElmReady('#state_select', function() {
            //alert("hash.state " + hash.state + " stateAbbrev: " + stateAbbrev);
            if (stateAbbrev) {
                $("#state_select").val(stateAbbrev);
            } else {
                $("#state_select").val("");
            }
        });
    }
    if (priorHash.show && hash.show !== priorHash.show) {
        hideSide("list");
    } else if (hash.state !== priorHash.state) {
        if (!($("#mainCatList").length > 0 && $("#mainCatList").is(":visible"))) {
            hideSide("list");
        }

        // Seemed to get repopulated with Georgia.
        //$(".listTitle").hide(); // Recyclers
        //alert("test2")
    }
    if (hash.show != priorHash.show) {
        if (hash.show && priorHash.show) {
            console.log("Close location filter, show new layer.");
            closeLocationFilter();
        }
        if (!hash.appview) {
            waitForElm('.showApps').then((elm) => {
                // Same as in closeAppsMenu(), but calling that function from here generates blank page
                $("#scenePanelHolder").hide();
                $(".showApps").removeClass("filterClickActive");
            });
        }
        // Prevents older top maps on new tab pages, where details reside at top.
        if (param.showtopmap != "false") {
            loadScript(theroot + 'js/map.js', function(results) {
                console.log("navigation.js loaded map.js");
            });
        }
        //if (hash.show == priorHash.show) {
        //  hash.show = ""; // Clear the suppliers display
        //}
        if (priorHash.show) {
          $(".listTitle").empty();
          $(".catList").empty();
        } else if (!hash.show) {
            hideSide("list");
        }
        delete hash.naics; // Since show value invokes new hiddenhash
        clearHash("naics");
        //getNaics_setHiddenHash(hash.show); // Sets hiddenhash.naics for use by other widgets.

        //hash.naics = ""; // Since go value invokes hiddenhash
        // Then we call applyIO at end of this hashChanged function

        if (hash.show != "vehicles") {
            $("#introframe").hide();
        }
        if (hash.show != "ppe" || hash.show != "suppliers") {
            $(".layerclass.ppe").hide();
        }
        if (hash.show != "opendata") {
            $(".layerclass.opendata").hide();
        }

        //$("#tableSide").hide();

        if ($("#main-nav .catList").is(":visible")) {
            $("#selected_states").hide();
        }

        $(".layerclass." + hash.show).show();
    }

    let mapCenter = [];
    let zoom = 4; // Wide for entire US

    // Before hash.state to utilize initial lat/lon
    if (hash.lat != priorHash.lat || hash.lon != priorHash.lon) {
        //alert("hash.lat " + hash.lat + " priorHash.lat " + priorHash.lat)
        $("#lat").val(hash.lat);
        $("#lon").val(hash.lon);
        mapCenter = [hash.lat,hash.lon];
    }
    if (hash.state != priorHash.state) {
        // If map is already loaded, recenter map.  See same thing below
        // Get lat/lon from state dropdown #state_select

        // Potential BugBug - this runs after initial map load, not needed (but okay as long as zoom is not set).
        
        // Similar resides in map.js for ds
        
        // Used for map2
        /*
        if($("#state_select").find(":selected").val()) {
            let theState = $("#state_select").find(":selected").val();
            if (theState != "") {
              let kilometers_wide = $("#state_select").find(":selected").attr("km");
              zoom = zoomFromKm(kilometers_wide); // In map.js
              let lat = $("#state_select").find(":selected").attr("lat");
              let lon = $("#state_select").find(":selected").attr("lon");
              //alert("lat " + lat + " lon " + lon)
              mapCenter = [lat,lon];
            }
        } else {
            console.log("ERROR #state_select not available");
        }
        console.log("Recenter map " + mapCenter)
        */

        //showSceneMenu(hash.show, "#sceneMenu");
    }
    if (hash.state) {
        $(".showforstates").show();
    } else {
        $(".showforstates").hide();
    }
    
    if (mapCenter.length > 0) { // Set when hash.lat changes
        if (typeof L === 'undefined') {
            console.log("Error: L not defined for map");
        } else if (typeof L.DomUtil === "object") {
            // Avoiding including ",5" for zoom since 7 is already set. 
            // NOT IDEAL: This also runs during init.
            // TODO: If reactiveating, omit on init, or pass in default zoom.
            /*
            console.log("Recenter map zoom " + zoom)
            let pagemap = document.querySelector('#map1')._leaflet_map; // Recall existing map
            let pagemap_container = L.DomUtil.get(pagemap);
            if (pagemap_container != null) {
                // Test here: http://localhost:8887/localsite/info/embed.html#state=GA
              pagemap.flyTo(mapCenter, zoom);
            }
            */
            if (typeof document.querySelector('#map2') === 'undefined' || typeof document.querySelector('#map2') === 'null') {
                console.log("#map2 undefined");
            } else if (document.querySelector('#map2')) {

                let pagemap2 = document.querySelector('#map2')._leaflet_map; // Recall existing map
                let pagemap_container2 = L.DomUtil.get(pagemap2);
                // This will not be reachable on initial load.
                if (pagemap_container2 != null) {
                  pagemap2.flyTo(mapCenter);

                }
            }
        } else {
            console.log("ERROR lat changed for map2, but leaflet not loaded. typeof L undefined.");
        }
    }
    
    if (hash.geoview != priorHash.geoview) {
        if (hash.geoview) {
            waitForElm('#geoview_select').then((elm) => {
                setGeoviewSelect(hash.geoview);
            });
            /*
            // Tabulator list is already updated before adjacent geomap is rendered.
            if (hash.geoview == "state" && hash.state) {
                console.log("Call1 locationFilterChange counties");
                locationFilterChange("counties");
            } else {
                //console.log("Call locationFilterChange with no value")
                //locationFilterChange("");
            }
            */
        } else {
            $("#hero_holder").show(); // Didn't work, so kept #hero_holder visible.
        }
    }
    if (hash.scope != priorHash.scope) {
        if (hash.scope) {
            waitForElm('#selectScope').then((elm) => {
                $("#selectScope").val(hash.scope);
                if (hash.scope == "county" || hash.scope == "zip") {
                    $("#entityId").show(); // List of states
                } else {
                    $("#entityId").hide();
                }
            })
        }
    }
    if (hash.state != priorHash.state) {
        if (hash.geoview && hash.geoview != "earth" && isValidGeoview) {
            loadGeomap = true;
        }
        if(location.host.indexOf('model.georgia') >= 0) {
            if (hash.state != "" && hash.state.split(",")[0].toUpperCase() != "GA") { // If viewing other state, use model.earth
                let goModelEarth = "https://model.earth" + window.location.pathname + window.location.search + window.location.hash;
                window.location.replace(goModelEarth);
            }
        }

        $("#state_select").val(stateAbbrev);

        if (hash.state != "GA") {
            $(".regionFilter").hide();
            $(".geo-limited").hide();
        } else {
            $(".regionFilter").show();
            $(".geo-US13").show();
        }
        if (hash.state && hash.state.length == 2 && !($("#filterLocations").is(':visible'))) {
            $(".locationTabText").text($("#state_select").find(":selected").text());
            setGeoviewTitleFromState();
        } else if (!hash.state) {
           // $(".locationTabText").text("United States");
        }

        //&& hash.geoview == "state"
        if (hash.geoview && hash.geoview == priorHash.geoview) { // Prevents dup loading when hash.geoview != priorHash.geoview below.
            //if (hash.geoview != "earth" && hash.geoview != "countries" && hash.geoview != "country") {
            if (hash.geoview == "state") { // Might need other way to check we're viewing a state's counties
                console.log("loadStateCounties invoked by state change");
                loadStateCounties(0); // Add counties to state boundaries.
            }
        }
    }

    //if (hash.geoview != priorHash.geoview || (priorHash.state && !hash.state)) { // This did not support changing state in the URL.
    if (hash.geoview != priorHash.geoview || hash.state != priorHash.state) {
        if (!isValidGeoview) {
            $("#geoPicker").hide();
            $(".stateFilters").hide();
            $("#filterClickLocation").removeClass("filterClickActive");
            closeLocationFilter();
            updateHash({"geoview":""});
            console.log("Invalid geoview removed from hash");
        } else {
        /*
        if (hash.geoview) {
            openMapLocationFilter();
        }
        */

        // UNBUG - red goes away with 
        //if (hash.geoview == "country" && hash.state) { // Includes with and without hash.state

        //alert("hash.geoview " + hash.geoview);
        if (hash.geoview == "country") { // Includes with and without hash.state
            // COUNTRY - US and later other countries
            // TO DO - Make selected state(s) a color on country map.

            // BUG this displays the US map with all red shapes - and white for hash.state(s)

            let element = {};
            //element.scope = "state";

            element.scope = "country-us"

            //element.key = "State";
            //element.datasource = local_app.web_root() + "/localsite/info/data/map-filters/us-states.json";
            //element.datasource = local_app.web_root() + "/localsite/info/data/map-filters/us-states-edited.csv";
            // https://github.com/ModelEarth/localsite/blob/main/info/data/map-filters/us-states.csv
            element.datasource = localsitePath("info/data/map-filters/us-states-full.csv");
            let formatType = "simple";

            
            element.columns = [
                {formatter:"rowSelection", titleFormatter:"rowSelection", hozAlign:"center", headerHozAlign:"center", width:10, headerSort:false},
                {title:"State", field:"StateName"},
                {title:"Pop", field:"Population", width:80, hozAlign:"right", headerSortStartingDir:"desc", headerHozAlign: "right", formatterParams:{precision:false}
                ,formatter: function(cell, formatterParams) {
                    let value = formatCell(cell.getValue());
                    //return value >= 0 ? `` : value;
                    return value;
                }

                // We can skip the sorter since formatCell() is applied above.
                /*
                ,
                sorter: formatType === "simple" ? function(a, b, aRow, bRow, column, dir, sorterParams) {
                    let aOutput = aRow.getData().PopulationSort;
                    let bOutput = bRow.getData().PopulationSort;
                    return aOutput - bOutput; // Sort based on the numeric `PopulationSort` values
                } : undefined
                */

                },
                {title:"CO<sub>2</sub>", field:"CO2", hozAlign:"right", formatter:"money", headerHozAlign: "right", formatterParams:{precision:false}
                ,formatter: function(cell, formatterParams) {
                    let value = formatCell(cell.getValue());
                    /*
                    if (value >= 1) {
                        return `${Math.round(value)}K`;  // Remove decimals if >= 1
                    } else if (value > 0) {
                        return `${value}K`;  // Keep decimals for values between 0 and 1
                    }
                    */
                    return value;  // No suffix if the value is 0
                }
                },
                {title:"Methane", field:"Methane", hozAlign:"right", formatter:"money", headerHozAlign: "right", formatterParams:{precision:false},formatter: function(cell, formatterParams) {
                    let value = formatCell(cell.getValue());
                    //return value > 0 ? `${value}K` : value;
                    return value;
                }},
                {title:"SqMiles", field:"SqMiles", hozAlign:"right", headerHozAlign: "right", headerSortStartingDir:"desc",formatter: function(cell, formatterParams) {
                    let value = formatCell(cell.getValue());
                    //return value > 0 ? `${value}K` : value;
                    return value;
                }}
            ];
            // Displays tabulator list of states, but USA map shapes turned red. See also "pink" in this page
            //if (hash.geoview == "country") {
                loadObjectData(element, 0);
            //} else if (hash.geoview == "state" && !hash.state) {
            //    loadObjectData(element, 0); // Display tabulator list of states.
            //}

        } else if (hash.state && hash.geoview == "state") { // hash.geoview && hash.geoview != "country"
            console.log("loadStateCounties invoked by geoview change");
            console.log("priorHash.geoview: " + priorHash.geoview + ", hash.geoview: " + hash.geoview);
            loadStateCounties(0);
        } else if (hash.geoview == "countries") {
            // COUNTRIES
            // TO DO: Remove countries.csv and other non-full.csv files from python file generation.
            const csvFilePath = localsitePath("info/data/map-filters/countries-full.csv"); // Or use the full version
            
            const element = {};
            element.scope = "countries";
            element.key = "Country";
            element.columns = [
                    {formatter:"rowSelection", titleFormatter:"rowSelection", hozAlign:"center", headerHozAlign:"center", width:10, headerSort:false},
                    {title:"Country", field:"CountryName", minWidth:140},
                    {title:"Pop", field:"Population", minWidth:70, hozAlign:"right", headerSortStartingDir:"desc", sorter:"number", formatter:"money", headerHozAlign: "right", formatterParams:{precision:false},formatter: function(cell, 
                    formatterParams) {
                        let value = formatCell(cell.getValue());
                        return value;
                    }},
                    {title:"CO<sub>2</sub>", field:"CO2", minWidth:90, hozAlign:"right", sorter:"number", headerHozAlign: "right", formatter: function(cell, formatterParams) {
                        if (cell.getValue() === '') {return}
                        let value = formatCell(cell.getValue());
                        return value;
                    }},
                    {title:"Per Person", field:"co2percap", minWidth:90, hozAlign:"right", sorter:"number", headerHozAlign: "right", formatter: function(cell, formatterParams) {
                        const rawValue = Number(cell.getValue());
                        if (isNaN(rawValue)) {return}
                        let value = rawValue.toFixed(2);
                        return value + " tons";
                    }},
                    {title:"Sq Miles", field:"SqMiles", minWidth:90, hozAlign:"right", sorter:"number", headerHozAlign: "right", formatter: function(cell, formatterParams) {
                        let value = formatCell(cell.getValue());
                        return value;
                    }},
                ];
            if(typeof localObject[element.scope] == 'undefined') {
                localObject[element.scope] = []; // Holds countries.
            }

            // Fetch just once, otherwise recall from localObject.
            if (Object.keys(localObject[element.scope]).length <= 0) {
                function parseCsvRows(csvText) {
                    const rows = [];
                    let row = [];
                    let current = "";
                    let inQuotes = false;
                    for (let i = 0; i < csvText.length; i++) {
                        const char = csvText[i];
                        if (char === '"') {
                            if (inQuotes && csvText[i + 1] === '"') {
                                current += '"';
                                i++;
                            } else {
                                inQuotes = !inQuotes;
                            }
                        } else if (char === "," && !inQuotes) {
                            row.push(current);
                            current = "";
                        } else if ((char === "\n" || char === "\r") && !inQuotes) {
                            if (char === "\r" && csvText[i + 1] === "\n") {
                                i++;
                            }
                            row.push(current);
                            rows.push(row);
                            row = [];
                            current = "";
                        } else {
                            current += char;
                        }
                    }
                    if (current.length > 0 || row.length > 0) {
                        row.push(current);
                        rows.push(row);
                    }
                    return rows;
                }

                fetch(csvFilePath)
                  .then(response => {
                      if (!response.ok) {
                          throw new Error("Failed to load CSV: " + response.status);
                      }
                      return response.text();
                  })
                  .then(csvText => {
                      const rows = parseCsvRows(csvText);
                      if (!rows.length) {
                          return;
                      }
                      const headers = rows[0].map(cell => (cell || "").trim());
                      const myData = rows.slice(1).filter(row => row && row.length).map(row => {
                          const obj = {};
                          headers.forEach((header, index) => {
                              obj[header] = (row[index] || "").trim();
                          });
                          return obj;
                      });
                    // Add PerCapita field to each row
                    const processedData = myData.map(row => {
                        const population = parseFloat(row.Population); // Ensure Population is treated as a number
                        const co2 = parseFloat(row.CO2); // Ensure CO2 is treated as a number
                        if (isNaN(population) || isNaN(co2)) {
                            console.warn(`Invalid data in row:`, row);
                        }
                        return {
                            ...row,
                            co2percap: (population > 0 && co2 > 0) ? co2/population : '', // Add PerCapita or null
                        };
                    });

                    // Either of these work, switch back to the first.
                    //localObject[element.scope] = [...processedData];
                    localObject[element.scope] = $.extend(true, [], processedData); // Clone/copy object without entanglement

                    //  Throughout the rest of page, changed:
                    //  extend(true, {}  to  extend(true, []

                    //const processedData = myData.map(row => {
                    //    return { ...row }; // Spread operator to include all keys dynamically
                    //});

                    console.log("localObject[element.scope] ");
                    console.log(localObject[element.scope]);

                    showTabulatorList(element);
                    //alert("Countries CSV loaded");
                  })
                  .catch(error => {
                      console.log("Error loading countries CSV: " + error);
                  });
            } else {
                // Data already exists, but still need to show the tabulator on reload
                console.log("localObject[element.scope] already exists, showing tabulator with existing data");
                showTabulatorList(element);
            }
        } else { // For backing up within apps
        
            // Since geoview "earth" does uses an iFrame instead of the geomap display.
            if (typeof relocatedStateMenu != "undefined") {
                waitForElm('#state_select').then((elm) => {
                    // DEACTIVATED, OCCURRED ON LOAD OF /localsite/info/
                    //relocatedStateMenu.appendChild(state_select); // For apps hero
                });
            }
            if (typeof relocatedScopeMenu != "undefined") {
                waitForElm('#selectScope').then((elm) => {
                    // DROPDOWN #selectScope was REMOVED  relocatedScopeMenu.appendChild(selectScope); // For apps hero
                });
            }
            $("#hero_holder").show();
        }
        }
    }
    if (hash.geoview == "earth" || hash.geoview == "countries") {
        onElmReady('#state_select', function() {
            // Not in the hero (#relocatedStateMenu in #hero-rect), where the state and region menus stay available
            if (!$("#state_select").closest("#relocatedStateMenu").length) {
                $("#state_select").hide();
            }
        });
    } else if (hash.geoview == "country") {
        if (hash.geoview != priorHash.geoview) {
            //alert("country");
            ///$("#geoPicker").show(); // Required for map to load
            $("#state_select").show();
        }
    } else if (hash.geoview == "state") {
        $("#state_select").show();
    } else if (hash.geoview && !isValidGeoview) {
        $("#state_select").hide();
        closeLocationFilter();
    } else if (!hash.geoview && priorHash.geoview) {
        closeLocationFilter();
    }

    syncCountiesTab();

    //Resides before geo
    if (hash.regiontitle != priorHash.regiontitle || hash.state != priorHash.state || hash.show != priorHash.show) {
        let theStateName;

        //alert("hash.regiontitle  " + hash.regiontitle);

        // Don't use, needs a waitfor
        if ($("#state_select").find(":selected").value) {
            theStateName = $("#state_select").find(":selected").text();
        }
        //waitForElm('#filterClickState').then((elm) => {
            //alert("#filterClickState available");
            if (theStateName != "") {
                $(".statetitle").text(theStateName);
                $(".regiontitle").text(theStateName);
                $(".locationTabText").text(theStateName);
                local_app.loctitle = theStateName;
            } else if (hash.state) {
                //let multiStateString = hash.state.replace(",",", ") + " - USA";
                let multiStateString = hash.state + " USA";
                $(".statetitle").text(multiStateString);
                $(".regiontitle").text(multiStateString);
                $(".locationTabText").text(multiStateString);
                local_app.loctitle = multiStateString;
            } else {
                local_app.loctitle = "USA";
                $(".statetitle").text("US");
                $(".regiontitle").text("United States");
                $(".locationTabText").text("United States");
            }
        //});

        if(!hash.regiontitle) {
            //alert("OKAY hash.geo before: " + hash.geo);
            delete hiddenhash.loctitle;
            delete hiddenhash.geo;
            //alert("BUG hash.geo after: " + hash.geo);
            //delete param.geo;
            $(".regiontitle").text("");
            // Could add full "United States" from above. Could display longer "show" manufacing title.
            let appTitle = $("#showAppsText").attr("title");
            console.log("appTitle: " + appTitle);

            let showTitle;
            if (hash.show) {
                /*
                if (appTitle) {
                    $("#pageTitle").text(appTitle); // Ex: Parts Manufacturing
                } else {
                    ////$(".region_service").text(showTopicTitle(hash.show));
                    $("#pageTitle").text(showTopicTitle(hash.show));
                }
                */
                showTitle = showTopicTitle(hash.show);
            }

            if (hash.show && local_app.loctitle) {
                waitForElm('.region_service').then((elm) => {
                    setRegionServiceText(local_app.loctitle + " - " + showTopicTitle(hash.show), showTopicTitle(hash.show));
                });

            } else if (hash.state) {

                onElmReady('.region_service', function() {
                    setRegionServiceText(hash.state); // While waiting for full state name
                });
                onElmReady('#state_select', function() {
                    //$("#state_select").val(stateAbbrev);
                    console.log("fetch theStateName from #state_select");
                    //$("#state_select").val(hash.state.split(",")[0].toUpperCase());

                    if ($("#state_select").find(":selected").val()) { // Omits top which has no text
                        theStateName = $("#state_select").find(":selected").text();
                        console.log("fetched " + theStateName);
                        onElmReady('.region_service', function() {
                            setRegionServiceText(theStateName + " Industries");
                            if (showTitle) {
                                setRegionServiceText(theStateName + " - " + showTopicTitle(hash.show), showTopicTitle(hash.show));
                            }
                        });
                    }

                    if (hash.show && param.display == "everything") { // Limitig to everything since /map page does not load layers, or need longer title.
                        let layer = hash.show;

                        /* Bug waitForSubObject is not finding localObject layers
                        waitForSubObject('localObject','layers', function() {
                        //waitForObjectProperty('localObject','layers', function() {
                            if (localObject.layers[layer] && localObject.layers[layer].section) {
                                let section = localObject.layers[layer].section;
                                updateRegionService(section);
                            }
                        });
                        */
                        //setTimeout(() => { // Works
                        //    alert("localObject.layers " + localObject.layers[layer].section);
                        //},3000);
                    }
                });

                /*
                if (theStateName) {
                    setRegionServiceText(theStateName);
                } else {
                    setRegionServiceText(hash.state);
                }
                */
            } else {
                ////$(".region_service").text("Top " + $(".locationTabText").text() + " Industries");
                waitForElm('.region_service').then((elm) => {
                    setRegionServiceText("", hash.show ? showTopicTitle(hash.show) : ""); // Clear prior state. The topic shows large.
                    consoleLog("Clear prior state")
                });
            }
            if (appTitle) {

                /*
                // Under development
                alert(document.title);
                let siteAppTitle = appTitle;
                //if (document.title != siteAppTitle) {
                    document.title = siteAppTitle;
                //}
                alert(document.title);
                */
            }
        } else {
            //alert("hash.regiontitle1 " + hash.regiontitle);
            hiddenhash.loctitle = hash.regiontitle.replace(/\+/g," ");
            $(".regiontitle").text(hash.regiontitle.replace(/\+/g," "));
            waitForElm('.region_service').then((elm) => {
                if (hash.show) {
                    setRegionServiceText(hash.regiontitle.replace(/\+/g," ") + " - " + showTopicTitle(hash.show), showTopicTitle(hash.show));
                } else {
                    setRegionServiceText(hash.regiontitle.replace(/\+/g," "));
                }
            });
            $(".locationTabText").text(hash.regiontitle.replace(/\+/g," "));
            local_app.loctitle = hash.regiontitle.replace(/\+/g," ");
            
            $(".regiontitle").val(hash.regiontitle.replace(/\+/g," "));
            hiddenhash.geo = $("#region_select option:selected").attr("geo");
            hash.geo = $("#region_select option:selected").attr("geo");
            //hash.geo = hiddenhash.geo;
            
            try {
                params.geo = hiddenhash.geo; // Used by old naics.js
            } catch(e) {
                console.log("Remove params.geo after upgrading naics.js " + e);
            }
        }
    }

    // Updates updateSelectedTableRows to check counties in tabulator

    if (hash.geo != priorHash.geo) {
        
        if (!hash.state && hash.geo) {
            // get 2-char state from first hash.geo state number
            const stateAbbreviationStr = getUniqueStateAbbreviations(hash.geo);
            if (stateAbbreviationStr) {
                hash.state = stateAbbreviationStr;
            }
            //alert("Got state " + hash.state);
        }
        let geoUncheck = [];
        if (hash.geo && hash.geo.length > 4) { 
            $(".state-view").hide();
            $(".county-view").show();
            //$(".industry_filter_settings").show(); // temp
        } else {
            $(".county-view").hide();
            $(".state-view").show();
            //$(".industry_filter_settings").hide(); // temp
        }
        if (hash.geo) {
            if (hash.geo.split(",").length >= 3) {
                $("#top-content-columns").addClass("top-content-columns-wide");
            } else {
                $("#top-content-columns").removeClass("top-content-columns-wide");
            }
        } else {
            $(".mainColumn1").show();
        }
  
        if (hash.geoview != "country") {
            let geoDeselect = "";

            //alert("priorHash.geo " + priorHash.geo + " hash.geo " + hash.geo);
            if (priorHash.geo) {
                const priorGeoArray = priorHash.geo.split(",");
                const hashGeoArray = hash.geo ? hash.geo.split(",") : [];

                // Find values in priorHash.geo that are not in hash.geo
                const geoDeselectArray = priorGeoArray.filter(value => !hashGeoArray.includes(value));

                // Create a comma-separated string of removed values
                geoDeselect = geoDeselectArray.join(",");
            }
            updateSelectedTableRows(hash.geo, geoDeselect, 0);
        }

        if($("#geomap").is(':visible')) {
            // Triggered by hash change to hash.geoview (values: county, state, country)
            // Allows location just clicked (in tabulator and on map) to be highlighted. 
            renderGeomapShapes("geomap", hash, hash.geoview, 1); 
        //} else {
            // Clear colored shapes
        }

        // TEST
        //dataObject.stateshown = getStateFips(hash);
        
        /*
        if (hash.geo) {
            alert("hash geo");
            loadGeos(hash.geo,0,function(results) {
                alert("test3");
            });
        }
        */
        //loadGeomap = true; // No longer showing map when just geo.
    }
    if (hash.country != priorHash.country && hash.geoview == "countries") {
        let countryDeselect = "";
        if (priorHash.country) {
            const priorList = priorHash.country.split(",");
            const currentList = hash.country ? hash.country.split(",") : [];
            countryDeselect = priorList.filter(value => !currentList.includes(value)).join(",");
        }
        updateSelectedCountryRows(hash.country || "", countryDeselect);
        refreshSelectedGeoStyles("geomap");
    }
    if (hash.state != priorHash.state && hash.geoview != "countries") {
        updateSelectedStateRows(hash);
    }

    $(".locationTabText").attr("title",$(".locationTabText").text());
    if (hash.cat != priorHash.cat) {
        changeCat(hash.cat)
    }
    if (hash.catyear) {
        $("#catyear").val(hash.catyear);
    }
    if (hash.catsize) {
        $("#catsize").val(hash.catsize);
    }
    if (hash.catmethod) {
        $("#catmethod").val(hash.catmethod);
    }
    if (hash.indicators != priorHash.indicators) {
        //alert("Selected hash.indicators " + hash.indicators);
        //$("#indicators").prop("selectedIndex", 0).value("Selected hash.indicators " + hash.indicators);

        //$("#indicators").prepend("<option value='" + hash.indicators + "' selected='selected'>" + hash.indicators + "</option>");
       $("#indicators").val(hash.indicators);
       if (!$("#indicators").val()) { // Select first one
           $('#indicators option').each(function () {
                if ($(this).css('display') != 'none') {
                    $(this).prop("selected", true);
                    return false;
                }
            });
        }

        /*
        if (hash.indicators) {
           $('#indicators option').each(function () {
                if ($(this).val() == 'JOBS' || $(this).val() == 'VADD') {
                    $(this).prop("selected", true);
                    alert("select")
                    //return false;
                }
            });
        }
        */
    }

    if (hash.state != priorHash.state) {
        // Load state hero graphic
        let theStateName; // Full name of state.
        let theStateNameLowercase;
        let imageUrl;
        if (hash.state) {
            let stateAbbrev = hash.state.split(",")[0].toUpperCase();
            onElmReady('#state_select', function() {
                $("#state_select").val(stateAbbrev);
                if ($("#state_select").find(":selected").val()) { // Omits top which has no text
                    theStateName = $("#state_select").find(":selected").text();
                    //theState = $("#state_select").find(":selected").val();
                }
                if (theStateName && theStateName.length > 0) {
                    theStateNameLowercase = theStateName.toLowerCase();
                    imageUrl = "https://model.earth/us-states/images/backgrounds/1280x720/landscape/" + theStateNameLowercase.replace(/\s+/g, '-') + ".jpg";
                    if (theStateNameLowercase == "georgia") {
                        imageUrl = webrootPath("/apps/img/hero/state/GA/GA-hero.jpg");
                    }
                    if (theStateNameLowercase == "district of columbia") {
                        // DC doesn't have a hero image, use default stars image
                        imageUrl = "../localsite/img/hero/stars.jpg";
                    }
                    if (theStateName.length == 0) {
                        imageUrl = webrootPath("/apps/img/hero/state/GA/GA-hero.jpg");
                    }
                } else {
                    imageUrl = webrootPath("/apps/img/hero/state/GA/GA-hero.jpg");
                }
                let imageUrl_scr = "url(" + imageUrl + ")";
                //alert("imageUrl_scr  " + imageUrl_scr)
                $("#hero-landscape-image").css('background-image', imageUrl_scr);
            });
        }
    }
    if (hash.show != priorHash.show) {
        let show = hash.show;
        if (!hash.show) {
            //show = "industries";
        }
        //if (activeLayer) {
            $(".sceneItem").removeClass("sceneActive");
            $(".sceneItem[show='" + show +"']").addClass("sceneActive");
            let activeTitle = $(".sceneItem[show='" + show +"'] .sceneTitle").text();
            $("#showAppsText").attr("title",activeTitle);
        //}
    }
    if (hash.imgview != priorHash.imgview) {
        if (hash.imgview == "state") {
            loadScript(webrootPath('/apps/js/apps-menus.js'), function(results) {
                showHeroMenu("feature", {}, "my_site");
            });
        }
    }
    if (hash.appview != priorHash.appview) {
        if (hash.appview) {
            console.log("hash.appview exists: " + hash.appview);
            //navigationJsLoaded
            waitForVariable('navigationJsLoaded', function() {
                showApps("#sceneMenu");
            });
        } else {
            closeAppsMenu();
        }
    }
    if (hash.geoview != priorHash.geoview) {
        if (hash.geoview == "earth") {
            if ($("#filterLocations").is(':visible')) {
                closeLocationFilter();
            }
            $("#geoPicker").hide();
            $(".stateFilters").hide();
        } else if (hash.geoview && isValidGeoview) {
            filterLocationChange();
        } else {
            closeLocationFilter();
        }
    }
    if (hash.sidetab != priorHash.sidetab) {
        showSideTabs();
        if(priorHash.sidetab == "locale") {
            //alert("hide locale")
        }
    }
    if (hash.locpop != priorHash.locpop) {
        if(hash.locpop){
            popAdvanced();
        } else {
            hideAdvanced();
        }
    }

    if (hash.geoview != priorHash.geoview) {

        //$("#filterLocations").show();$("#locationFilterHolder").show();$("#imagineBar").show();
        //$("#geomap").show(); // To trigger map filter display below.
        if (hash.geoview == "earth") {
            if (typeof placeEarthDisplay === "function") placeEarthDisplay(); // In #fullscreen when the page has one (localsite.js)
            $("#mainEarthDisplay").show();
        } else if (!hash.geoview && priorHash.geoview == "earth") {
            $("#mainEarthDisplay").hide();
        } else if (hash.geoview && hash.geoview != "earth") {
            $("#mainEarthDisplay").hide();
        } else if (!hash.geoview && priorHash.geoview) {
            if ($('#globalMapHolder #mainframe').attr('src')) { // Checking so we don't show a close-X when there is no content in the iframe.
                $("#mainEarthDisplay").show();
            }
        }
        waitForElm('#state_select').then((elm) => {
            if (!hash.geoview || hash.geoview == "none" || hash.geoview == "earth" || !validGeoviews.includes(hash.geoview)) {
                if (location.host.indexOf('localhost') >= 0) {
                    testAlert("geoPicker hide in hashChanged: hash.geoview='" + (hash.geoview || "") + "' priorHash.geoview='" + (priorHash.geoview || "") + "' hash.state='" + (hash.state || "") + "'");
                }
                $("#geoPicker").hide();
                $(".stateFilters").hide();
            } else {
                if (location.host.indexOf('localhost') >= 0) {
                    testAlert("geoPicker show in hashChanged: hash.geoview='" + hash.geoview + "' priorHash.geoview='" + (priorHash.geoview || "") + "' hash.state='" + (hash.state || "") + "'");
                }
                $("#geoPicker").show();
                $(".stateFilters").show();
            }
        });
        if (hash.geoview == "earth") {
            let latLonZoom = getDefaultGlobeLatLonZoom("1037"); // The Map Center setting (North America by default), or My Location
            centerEarthOnHashRegion().then(() => showGlobalMap(getEarthMapUrlFromHash(latLonZoom)));
        } else if (hash.geoview && isValidGeoview) {
            loadGeomap = true;
            // if ((priorHash.sidetab == "locale" && hash.sidetab != "locale") || (priorHash.locpop  && !hash.locpop)) {
                // Closing sidetab or locpop, move geomap back to holder.
                $("#filterLocations").prependTo($("#locationFilterHolder")); // Move back from rightSideTabs
                $("#geomap").appendTo($("#geomapHolder")); // Move back from rightSideTabs

                if (!hash.sidetab) { // For when clicking on Location top tab
                    $("#locationFilterHolder").show();
                    loadGeomap = true;
                }
            //}
        } else {
            $("#filterLocations").hide();
            //$("#geoPicker").hide();
        }
    }
    if (hash.locpop != priorHash.locpop) {
        if (hash.locpop) {
            loadGeomap = true;
        }
    }
    $(".regiontitle").text(local_app.loctitle);
    $(".service_title").text(local_app.loctitle + " - " + local_app.showtitle);
    if (hash.geoview && !isValidGeoview) {
        loadGeomap = false;
    }
    if (loadGeomap) {
        // TO DO: Should we avoid reloading if already loaded for a state?  Occurs when hash.locpop & changes.

        //$("#filterLocations").show();$("#locationFilterHolder").show();$("#imagineBar").show();
        //if($("#geomap").is(':visible')){
        waitForElm('#geomap').then((elm) => {
            console.log("call renderGeomapShapes from navigation.js hashChanged()");
            renderGeomapShapes("geomap", hash, hash.geoview || "county", 1); // Use the actual geoview from hash
        });
        //}
    }
}



// Standalone Navigation System - JavaScript

var StandaloneNavigation = window.StandaloneNavigation || class StandaloneNavigation {
    constructor(options = {}) {
        // Singleton pattern to prevent multiple instances
        if (StandaloneNavigation.instance) {
            return StandaloneNavigation.instance;
        }
        
        // Auto-detect webroot container from script path
        const autoDetected = this.detectWebrootFromScriptPath();
        console.log('[Constructor] Auto-detected values:', autoDetected);
        console.log('[Constructor] Options passed in:', options);
        
        this.options = {
            basePath: options.basePath || '',
            currentPage: options.currentPage || 'admin',
            // Use auto-detected values if they exist, otherwise fall back to options
            isWebrootContainer: autoDetected.isWebrootContainer !== null ? autoDetected.isWebrootContainer : (options.isWebrootContainer || false),
            repoFolderName: autoDetected.repoFolderName || options.repoFolderName || null,
            webrootFolderName: autoDetected.webrootFolderName || options.webrootFolderName || null,
            isExternalSite: options.isExternalSite || false,
            ...options
        };
        
        // Override any conflicting options with auto-detected values if they exist
        if (autoDetected.repoFolderName) {
            this.options.repoFolderName = autoDetected.repoFolderName;
        }
        if (autoDetected.webrootFolderName) {
            this.options.webrootFolderName = autoDetected.webrootFolderName;
        }
        if (autoDetected.isWebrootContainer !== null) {
            this.options.isWebrootContainer = autoDetected.isWebrootContainer;
        }
        
        console.log('[Constructor] Final options:', this.options);
        
        // Initialize collapsed state from localStorage immediately to prevent flash
        const savedCollapsed = localStorage.getItem('standaloneNavCollapsed');
        const savedLocked = localStorage.getItem('standaloneNavLocked');
        const savedHidden = localStorage.getItem('standaloneNavHidden');
        
        // Check screen size immediately on refresh
        this.isMobile = window.innerWidth <= 600;
        
        // Set initial state based on screen size
        if (this.isMobile) {
            console.log('INIT: Narrow screen detected on refresh - forcing collapsed and hidden state');
            this.isCollapsed = true;
            this.isLocked = false;
            this.isHidden = true; // Hide sidebar on mobile
        } else {
            // Use saved preferences on wide screens
            this.isCollapsed = savedCollapsed === 'true' || savedCollapsed === null; // Default to collapsed
            this.isLocked = savedLocked === 'true'; // Default to unlocked
            this.isHidden = savedHidden === 'true'; // Use saved hidden state on desktop
        }
        
        this.mobileOpen = false;
        
        console.log('INIT: Screen width:', window.innerWidth, 'isMobile:', this.isMobile, 'isCollapsed:', this.isCollapsed, 'isHidden:', this.isHidden);
        
        // Store event listeners for cleanup
        this.eventListeners = [];
        this.featherTimeout = null;
        this.resizeTimeout = null;
        this.currentFavicon = null;
        
        StandaloneNavigation.instance = this;
        this.loadFeatherIcons();
        this.init();
    }
    
    init() {
        //this.checkMobile();
        
        // Check for shownav parameter in script src URL
        let showNav = true;
        const scripts = document.getElementsByTagName('script');
        for (const script of scripts) {
            if (script.src && script.src.includes('navigation.js')) {
                try {
                    // Handle both absolute and relative URLs
                    const scriptUrl = script.src.includes('://') ? 
                        new URL(script.src) : 
                        new URL(script.src, window.location.href);
                    if (scriptUrl.searchParams.get('shownav') === 'false') {
                        showNav = false;
                        console.log('Found shownav=false in script URL:', script.src);
                        break;
                    }
                } catch (e) {
                    // Fallback: parse manually if URL constructor fails
                    if (script.src.includes('shownav=false')) {
                        showNav = false;
                        console.log('Found shownav=false via string match in:', script.src);
                        break;
                    }
                }
            }
        }
        
        // Also check page URL for backward compatibility
        if (showNav) {
            const urlParams = new URLSearchParams(window.location.search);
            showNav = urlParams.get('shownav') !== 'false';
        }
        
        if (showNav) {
            this.createNavigation();
            this.setupEventListeners();
            this.setupMobileHandlers();
        } else {
            console.log('Navigation disabled due to shownav=false parameter');
        }
        
        this.initializeNavFeatherIcons();
        this.updateLogoFromConfig();
    }
    
    // TO DO - Try using variable set in localsite.js instead 

    // Auto-detect webroot container from script path
    detectWebrootFromScriptPath() {
        // Get the current script path
        const scripts = document.getElementsByTagName('script');
        let scriptSrc = '';
        
        // Find the nav.js script - check both src and resolved URL
        for (const script of scripts) {
            if (script.src && script.src.includes('nav.js')) {
                scriptSrc = script.src;
                console.log('[WebrootDetector] Found script element with src:', script.getAttribute('src'), 'resolved to:', script.src);
                break;
            }
        }
        
        if (!scriptSrc) {
            console.log('[WebrootDetector] Could not find nav.js script src');
            return { isWebrootContainer: false, repoFolderName: null, webrootFolderName: null };
        }
        
        console.log('[WebrootDetector] Script src:', scriptSrc);
        
        // Parse URL to get pathname
        try {
            const url = new URL(scriptSrc);
            const pathname = url.pathname;
            console.log('[WebrootDetector] Script pathname:', pathname);
            
            // Check for webroot container patterns
            // Pattern 1: /{webrootFolder}/{repoFolder}/js/nav.js (two-level structure)
            let match = pathname.match(/^\/([^\/]+)\/([^\/]+)\/js\/nav\.js$/);
            
            if (match) {
                const [, firstFolder, secondFolder] = match;
                
                // Check if first folder looks like a webroot container name
                const webrootNames = ['webroot', 'www', 'public', 'html', 'htdocs', 'public_html'];
                const isLikelyWebroot = webrootNames.includes(firstFolder.toLowerCase());
                
                if (isLikelyWebroot && secondFolder === 'localsite') {
                    console.log('[WebrootDetector] Detected webroot container with localsite:', { webrootName: firstFolder });
                    
                    return {
                        isWebrootContainer: true,
                        repoFolderName: 'localsite',
                        webrootFolderName: firstFolder
                    };
                } else if (secondFolder === 'localsite') {
                    // Cross-repo access pattern like /comparison/localsite/js/nav.js
                    console.log('[WebrootDetector] Detected cross-repo access to localsite:', { callingRepo: firstFolder });
                    
                    return {
                        isWebrootContainer: true,
                        repoFolderName: 'localsite',
                        webrootFolderName: null
                    };
                }
            }
            
            // Pattern for direct repo serving: /{repoFolder}/js/nav.js
            match = pathname.match(/^\/([^\/]+)\/js\/nav\.js$/);
            if (match) {
                const [, repoFolder] = match;
                if (repoFolder === 'localsite') {
                    console.log('[WebrootDetector] Detected direct localsite serving');
                    
                    return {
                        isWebrootContainer: false,
                        repoFolderName: 'localsite',
                        webrootFolderName: null
                    };
                }
            }
            
            console.log('[WebrootDetector] No pattern matched, assuming relative path');
            return { isWebrootContainer: false, repoFolderName: null, webrootFolderName: null };
            
        } catch (error) {
            console.warn('[WebrootDetector] Error parsing script URL:', error);
            return { isWebrootContainer: false, repoFolderName: null, webrootFolderName: null };
        }
    }

    /*
    // Immediate resize handler for responsive behavior
    checkMobile() {
        const wasMobile = this.isMobile;
        this.isMobile = window.innerWidth <= 600;
        
        console.log('CHECK MOBILE: width', window.innerWidth, 'wasMobile:', wasMobile, 'isMobile:', this.isMobile);
        
        if (wasMobile !== this.isMobile) {
            this.handleMobileChange();
        }
    }
    
    // Helper function to safely set sidebar state classes
    setSidebarState(sidenav, state) {
        if (!sidenav) return;
        
        // Remove all state classes first to prevent duplicates
        sidenav.classList.remove('collapsed', 'expanded', 'hovered', 'locked', 'mobile-open');
        
        // Add the specified state
        if (state === 'collapsed') {
            sidenav.classList.add('collapsed');
        } else if (state === 'expanded') {
            sidenav.classList.add('expanded');
        }
    }

    handleMobileChange() {
        //alert("handleMobileChange")
        //console.log("handleMobileChange() disabled since it expands #side-nav on hover")
        //return;

        console.log('MOBILE CHANGE: isMobile changed to', this.isMobile, 'isCollapsed:', this.isCollapsed);
        const sidenav = document.querySelector('#side-nav');
        const overlay = document.querySelector('.mobile-overlay');
        
        if (this.isMobile) {
            console.log('MOBILE CHANGE: Switching to mobile mode - applying collapsed state');
            // Apply collapsed state like manual toggle does (to hide titles/arrows)
            this.setSidebarState(sidenav, 'collapsed');
            overlay?.classList.remove('active');
            this.isLocked = false;
            // Update body class
            document.body.classList.remove('sidenav-expanded', 'sidenav-hovered');
            //// document.body.classList.add('sidenav-collapsed');
        } else {
            console.log('MOBILE CHANGE: Switching to desktop mode - checking if should restore expanded');
            sidenav?.classList.remove('mobile-open');
            this.mobileOpen = false;
            
            // Restore expanded state when switching back to desktop if not user-collapsed
            if (!this.isCollapsed) {
                console.log('MOBILE CHANGE: Restoring expanded class for desktop');
                this.setSidebarState(sidenav, 'expanded');
                //// document.body.classList.add('sidenav-expanded');
                //// document.body.classList.remove('sidenav-collapsed');
            } else {
                console.log('MOBILE CHANGE: Staying collapsed as per user preference');
                this.setSidebarState(sidenav, 'collapsed');
                if (this.isLocked) {
                    sidenav?.classList.add('locked');
                }
                //// document.body.classList.add('sidenav-collapsed');
                //// document.body.classList.remove('sidenav-expanded');
            }
        }
        
        // Update toggle icon after mobile state change
        this.debouncedUpdateToggleIcon();
    }
    */

    createNavigation() {
        // Check if navigation already exists to prevent duplicates
        const existingSidebar = document.getElementById('side-nav');
        if (existingSidebar) {
            // Remove existing navigation to recreate it
            existingSidebar.remove();
        }
        
        // Also remove any existing app-container to ensure clean slate
        /*
        const existingAppContainer = document.querySelector('.app-container');
        if (existingAppContainer) {
            // Move main content back to body before removing container
            const mainContent = existingAppContainer.querySelector('.main-content');
            if (mainContent) {
                const children = [...mainContent.children];
                children.forEach(child => {
                    document.body.appendChild(child);
                });
            }
            existingAppContainer.remove();
        }
        */

        const existingAppContainer = document.querySelector('body');
        const basePath = this.options.basePath || '';
        const isWebrootContainer = this.options.isWebrootContainer;
        const repoFolderName = this.options.repoFolderName;
        const isExternalSite = this.options.isExternalSite;
        
        // Calculate paths based on container type
        let rootPath, adminPath, logoPath, teamPath;
        const webrootFolderName = this.options.webrootFolderName;
        if (isExternalSite) {
            // Called from external site, use absolute paths to repo folder
            const repoName = repoFolderName || 'localsite';
            rootPath = `/${repoName}/`;
            adminPath = `/${repoName}/admin/`;
            teamPath = `/team/`;
            // Favicon is in localsite repo
            logoPath = `/localsite/img/logo/neighborhood/favicon.png`;
        } else if (isWebrootContainer && repoFolderName) {
            // In webroot container, need to include both webroot and repo folder in paths
            if (webrootFolderName) {
                // Root path points to webroot folder
                rootPath = `/${webrootFolderName}/`;
                adminPath = `/${webrootFolderName}/team/admin/`;
                teamPath = `/${webrootFolderName}/team/`;
                // Favicon is in localsite repo
                logoPath = `/${webrootFolderName}/localsite/img/logo/neighborhood/favicon.png`;
            } else {
                // Webroot name unknown - root path goes up one level to repo collection
                rootPath = `../`;
                adminPath = `../team/admin/`;
                teamPath = `../team/`;
                // Favicon is in localsite repo
                logoPath = `../localsite/img/logo/neighborhood/favicon.png`;
            }
        } else {

            // Direct repo serving - go up to root level where all repos are
            rootPath = basePath ? `${basePath}/../` : '../';
            adminPath = basePath ? `${basePath}/../team/admin/` : '../team/admin/';
            teamPath = basePath ? `${basePath}/../team/` : '../team/';
            // Favicon is in localsite repo
            // Calculate additional ../ needed based on current URL depth
            const currentPath = window.location.pathname;
            const pathSegments = currentPath.split('/').filter(segment => segment && !segment.endsWith('.html'));
            const extraLevels = Math.max(0, pathSegments.length - 1); // Subtract 1 for the base repo level
            const additionalDotDots = '../'.repeat(extraLevels);
            
            logoPath = basePath ? `${basePath}/../team/img/logo/neighborhood/favicon.png` : `${additionalDotDots}../team/img/logo/neighborhood/favicon.png`;
            //alert("logoPath " + logoPath)
        }
        
        // Debug logging
        console.log('Navigation paths:', { 
            repoFolderName, 
            webrootFolderName, 
            isWebrootContainer, 
            isExternalSite, 
            basePath, 
            rootPath, 
            adminPath, 
            teamPath,
            logoPath,
            'options': this.options
        });
        
        // Apply initial collapsed state to prevent flash
        const initialClasses = [
            isExternalSite ? 'external-site' : '',
            // Apply collapsed class immediately if narrow screen OR user preference
            this.isCollapsed || this.isMobile ? 'collapsed' : '',
            this.isLocked && !this.isMobile ? 'locked' : ''
        ].filter(Boolean).join(' ');
        
        // Apply hidden state immediately to prevent flash
        //const initialStyle = this.isHidden ? 'display: none;' : '';
        const initialStyle = '';
        console.log('INIT: Creating navigation with classes:', initialClasses);
        
        const navHTML = `
            <div id="side-nav" class="sidebar ${initialClasses}${!this.isCollapsed && !this.isMobile && !this.isHidden ? ' expanded' : ' collapsed'}" style="${initialStyle}">
                      
                <div id="side-nav-fixed">

                    <div id="side-nav-content">
                        <div id="side-nav-header"><button id="nav-close-btn" class="nav-x" title="Close navigation">✕</button></div>
                  
                        <div id="side-nav-menu">
                            <div class="nav-section">
                                <div class="nav-item">
                                    <button class="nav-link" data-section="home" data-href="/">
                                        <i class="nav-icon" data-feather="home"></i>
                                        <span class="nav-text">Welcome</span>
                                        <i class="nav-arrow" data-feather="chevron-right"></i>
                                    </button>
                                    <div class="subnav">
                                        <a href="${teamPath}#home" class="subnav-link">
                                            <i class="subnav-icon" data-feather="smile"></i>
                                            <span>Welcome</span>
                                        </a>
                                        <a href="${rootPath}team/admin/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="book"></i>
                                            <span>Getting Started</span>
                                        </a>
                                    </div>
                                </div>
                            </div>

                            <div class="nav-section earth" style="display:none">
                                <div class="nav-item">
                                    <button class="nav-link" data-section="projects" data-href="${rootPath}projects">
                                        <i class="nav-icon" data-feather="folder"></i>
                                        <span class="nav-text">Projects</span>
                                        <i class="nav-arrow" data-feather="chevron-right"></i>
                                    </button>
                                    <div class="subnav">
                                        <a href="${rootPath}projects" class="subnav-link">
                                            <i class="subnav-icon" data-feather="globe"></i>
                                            <span>Active Projects</span>
                                        </a>
                                        <a href="${rootPath}projects/hub/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="target"></i>
                                            <span>Our Project Hub</span>
                                        </a>
                                        <a href="https://github.com/modelearth/projects/issues/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="check-square"></i>
                                            <span>GitHub Issues</span>
                                        </a>
                                        <a href="https://www.democracylab.org/projects/834" class="subnav-link">
                                            <i class="subnav-icon" data-feather="code"></i>
                                            <span>Democracy Lab</span>
                                        </a>
                                        <div style="display:none">
                                        Before removing, investigate via: Reveal opportunities section on the codechat/index.html page (formerly team/index.html)
                                        <a href="${teamPath}#projects/opportunities" class="subnav-link">
                                            <i class="subnav-icon" data-feather="target"></i>
                                            <span>Opportunities</span>
                                        </a>
                                        </div>
                                        <!--
                                        <a href="${teamPath}#projects/assigned-tasks" class="subnav-link">
                                            <i class="subnav-icon" data-feather="check-square"></i>
                                            <span>Assigned Tasks</span>
                                        </a>
                                        <a href="${localsitePath('timeline/')}" class="subnav-link">
                                            <i class="subnav-icon" data-feather="calendar"></i>
                                            <span>UN Timelines</span>
                                        </a>
                                        -->
                                    </div>
                                </div>
                            </div>

                            <div class="nav-section earthX" style="display:none">
                                <div class="nav-item">
                                    <button class="nav-link" data-section="people" data-href="${teamPath}#people">
                                        <i class="nav-icon" data-feather="users"></i>
                                        <span class="nav-text">People & Places</span>
                                        <i class="nav-arrow" data-feather="chevron-right"></i>
                                    </button>
                                    <div class="subnav">
                                        <a href="${teamPath}projects/#list=modelteam" class="subnav-link">
                                            <i class="subnav-icon" data-feather="map"></i>
                                            <span>Model Team</span>
                                        </a>
                                        <a href="${teamPath}#people/people" class="subnav-link">
                                            <i class="subnav-icon" data-feather="user"></i>
                                            <span>People</span>
                                        </a>
                                        <a href="${teamPath}#people/teams" class="subnav-link">
                                            <i class="subnav-icon" data-feather="users"></i>
                                            <span>Teams</span>
                                        </a>
                                        <a href="${teamPath}#people/organizations" class="subnav-link">
                                            <i class="subnav-icon" data-feather="grid"></i>
                                            <span>Organizations</span>
                                        </a>
                                    </div>
                                </div>
                            </div>

                            <div class="nav-section earthX" style="display:none">
                                <div class="nav-item">
                                    <button class="nav-link" data-section="account" data-href="${teamPath}#account">
                                        <i class="nav-icon" data-feather="user"></i>
                                        <span class="nav-text">My Account</span>
                                        <i class="nav-arrow" data-feather="chevron-right"></i>
                                    </button>
                                    <div class="subnav">
                                        <a href="${teamPath}#account/preferences" class="subnav-link">
                                            <i class="subnav-icon" data-feather="sliders"></i>
                                            <span>Preferences</span>
                                        </a>
                                        <a href="${teamPath}#account/skills" class="subnav-link">
                                            <i class="subnav-icon" data-feather="award"></i>
                                            <span>Skills</span>
                                        </a>
                                        <a href="${teamPath}#account/interests" class="subnav-link">
                                            <i class="subnav-icon" data-feather="heart"></i>
                                            <span>Interests</span>
                                        </a>
                                    </div>
                                </div>
                            </div>

                            <div class="nav-section">
                                <div class="nav-item">
                                    <button class="nav-link" data-section="realitystream" data-href="${teamPath}projects/#list=all">
                                        <i class="nav-icon" data-feather="activity"></i>
                                        <span class="nav-text">Data Insights</span>
                                        <i class="nav-arrow" data-feather="chevron-right"></i>
                                    </button>
                                    <div class="subnav">
                                        
                                        <div style="display:none" class="earth">
                                        <a href="${rootPath}projects/about/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="bar-chart-2"></i>
                                            <span>About our Projects</span>
                                        </a>
                                        </div>

                                        <div style="display:none" class="earth">
                                        <a href="${rootPath}team/projects/#list=all" class="subnav-link">
                                            <i class="subnav-icon" data-feather="bar-chart-2"></i>
                                            <span>Dataset Analysis</span>
                                        </a>
                                        </div>

                                        <div style="display:none" class="geo">
                                        <a href="${teamPath}projects/map/#list=cities" class="subnav-link">
                                            <i class="subnav-icon" data-feather="map"></i>
                                            <span>Georgia Cities Map</span>
                                        </a>
                                        </div>

                                        <!-- Not all have images
                                        <div style="display:none" class="geo">
                                        <a href="${teamPath}projects/#list=cameraready" class="subnav-link">
                                            <i class="subnav-icon" data-feather="heart"></i>
                                            <span>Film Location Insights</span>
                                        </a>
                                        </div>
                                        -->

                                        <div style="display:none" class="geo">
                                        <a href="${teamPath}projects/#list=liaisons" class="subnav-link">
                                            <i class="subnav-icon" data-feather="film"></i>
                                            <span>Film Community Insights</span>
                                        </a>
                                        </div>
                                        <div style="display:none" class="geo">
                                        <a href="${rootPath}localsite/info/#state=GA" class="subnav-link">
                                            <i class="subnav-icon" data-feather="bar-chart-2"></i>
                                            <span>Industry Comparisons</span>
                                        </a>
                                        </div>
                                        <div style="display:none" class="earth">
                                        <a href="${rootPath}localsite/info/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="bar-chart-2"></i>
                                            <span>Industry Comparisons</span>
                                        </a>
                                        </div>
                                        <div style="display:none" class="earth">
                                        <a href="${rootPath}realitystream/models/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="trending-up"></i>
                                            <span>Forecasting Models</span>
                                        </a>
                                        </div>
                                    </div>
                                    
                                </div>
                            </div>
                            
                            <div class="nav-section">
                                <div class="nav-item">
                                    <button class="nav-link ${this.options.currentPage === 'admin' ? 'active' : ''}" data-section="admin" data-href="${teamPath}">
                                        <i class="nav-icon" data-feather="tool"></i>
                                        <span class="nav-text">Team Tools</span>
                                        <i class="nav-arrow" data-feather="chevron-right"></i>
                                    </button>
                                    <div class="subnav">
                                        <div style="display:none" class="earth">
                                        <a href="${teamPath}projects/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="users"></i>
                                            <span>Meetup Integration</span>
                                        </a>
                                        </div>
                                        <a href="${teamPath}admin/server/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="zap"></i>
                                            <span>Configure Server</span>
                                        </a>
                                        <a href="${teamPath}admin/sql/panel/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="database"></i>
                                            <span>Database Admin</span>
                                        </a>
                                        <a href="${teamPath}admin/import-data.html" class="subnav-link">
                                            <i class="subnav-icon" data-feather="upload"></i>
                                            <span>Data Import</span>
                                        </a>
                                        <a href="${teamPath}admin/log-output/" class="subnav-link">
                                            <i class="subnav-icon" data-feather="monitor"></i>
                                            <span>Log Monitor</span>
                                        </a>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div id="side-nav-footer">
                            <button class="sidebar-toggle" id="sidebar-toggle">
                                <i data-feather="chevrons-right"></i>
                            </button>
                        </div>
                    </div>
                    
                </div>
            </div>
            
            <div class="mobile-overlay" id="mobile-overlay"></div>
        `;
        
        waitForElm('#main-container').then((elm) => {
            $("body").addClass("sidebar-hidden");
            $("#main-container").prepend(navHTML);
            waitForElm('#legend-content').then((elm) => { // On timeline page
                 setTimeout(() => { // Temp until Leaflet load timing is resolved.
                    if (window._timelineLegendAllowSidebar) {
                        showNavColumn();
                    } else {
                        hideNavColumn();
                        return;
                    }
                    // First add header with toggle, then legend content after it
                    if (!$('#locations-header').length) {
                        $('#listLeft').prepend(`
                            <div id="locations-header">
                                <b><a href="#" onclick="toggleDiv('#locations-content');return false;">LOCATIONS</a></b>
                                <div id="locations-content">
                                    <div id="sidebar-view-toggle" class="legend-view-toggle">
                                        <button id="sidebar-locations-btn" class="view-toggle-btn active" title="Show flat list of locations">Locations</button>
                                        <button id="sidebar-continents-btn" class="view-toggle-btn" title="Group by continent">Continents</button>
                                    </div>
                                </div>
                            </div>
                        `);
                        // Setup toggle event handlers for sidebar
                        setupSidebarViewToggle();
                    }
                    // Insert legend content inside locations-content, after the toggle
                    $('#locations-content').append($('#legend-content'));
                    $('#legend-content').css('font-size', '12px');
                    $('#legend-content').css('line-height', '1em');
                    $('#floating-legend').hide(); // No effect since display: is on #floating-legend
                    $('#floating-legend').css('opacity', '0'); // Works, but might block clicks
                }, 1000);
            });
        });
    }
    
    // Update logo and favicon from support/site/config.yaml site.favicon, with JS global fallbacks
    async updateLogoFromConfig() {
        let siteFavicon = null;

        if (typeof window.loadWebrootYaml === 'function') {
            try {
                const { sites, default: defaultId } = await window.loadWebrootYaml();
                // Match site by page-only site or modelsite cookie first, then domain_contains, then default
                const modelsite = getModelsite();
                let matchedSite = null;
                if (modelsite && sites && sites[modelsite]) {
                    matchedSite = sites[modelsite];
                }
                if (!matchedSite && sites) {
                    for (const id in sites) {
                        const site = sites[id];
                        if (!site.domain_contains) continue;
                        const domains = site.domain_contains.split(',').map(d => d.trim()).filter(Boolean);
                        if (domains.some(d => ('.' + location.hostname + '.').indexOf('.' + d.toLowerCase() + '.') >= 0)) {
                            matchedSite = site; break;
                        }
                    }
                }
                const site = matchedSite || (defaultId && sites && sites[defaultId]);
                if (site && site.favicon) siteFavicon = typeof localsiteSiteUrl === 'function' ? localsiteSiteUrl(site.favicon) : site.favicon;
            } catch (e) {}
        }

        if (!siteFavicon && typeof SITE_FAVICON !== 'undefined' && SITE_FAVICON) {
            siteFavicon = SITE_FAVICON;
        }
        if (!siteFavicon && typeof window.config !== 'undefined' && window.config.SITE_FAVICON) {
            siteFavicon = window.config.SITE_FAVICON;
        }

        if (siteFavicon && siteFavicon !== this.currentFavicon) {
            const logoImg = document.getElementById('sidebar-logo');
            if (logoImg) logoImg.src = siteFavicon;
            try {
                await this.updatePageFavicon(siteFavicon);
                this.currentFavicon = siteFavicon;
            } catch (error) {
                console.warn('[FaviconManager] Failed to update page favicon:', error);
            }
        }
    }
    
    // Update the page favicon with validation
    async updatePageFavicon(faviconUrl) {
        return new Promise((resolve, reject) => {
            // Validate the image URL before setting it
            const testImg = new Image();
            
            testImg.onload = () => {
                // Image is valid, proceed with setting favicon
                this.applyPageFavicon(faviconUrl);
                console.log('Updated page favicon to:', faviconUrl);
                resolve();
            };
            
            testImg.onerror = () => {
                console.warn('Invalid favicon URL:', faviconUrl);
                reject(new Error('Invalid favicon URL'));
            };
            
            testImg.src = faviconUrl;
        });
    }
    
    // Apply the favicon to the page
    applyPageFavicon(faviconUrl) {
        // Remove existing favicon links
        const existingFavicons = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]');
        existingFavicons.forEach(favicon => favicon.remove());

        // Create new favicon link
        const favicon = document.createElement('link');
        favicon.rel = 'icon';
        favicon.type = 'image/png'; // Assume PNG, but browsers are flexible
        favicon.href = faviconUrl;

        // Add to document head
        document.head.appendChild(favicon);

        // For older browsers, also create a shortcut icon link
        const shortcutFavicon = document.createElement('link');
        shortcutFavicon.rel = 'shortcut icon';
        shortcutFavicon.type = 'image/png';
        shortcutFavicon.href = faviconUrl;
        document.head.appendChild(shortcutFavicon);
    }
    
    
    // Manual refresh method for external use
    async refreshFavicon() {
        console.log('Manual favicon refresh requested');
        try {
            await this.updateLogoFromConfig();
            return true;
        } catch (error) {
            console.warn('Manual favicon refresh failed:', error);
            return false;
        }
    }
    
    setupEventListeners() {
        // Sidebar toggle - use native event delegation for dynamic elements
        document.addEventListener('click', (e) => {
            if (e.target.closest('#sidebar-toggle')) {
                this.toggleSidebar();
            }
        });
        
        // Close button handler - use native event delegation for dynamic elements
        document.addEventListener('click', (e) => {
            // Handle the specific close button in #side-nav-content
            if (e.target.closest('#nav-close-btn')) {
                //alert("hideSidebar() 3");
                const sideNav = document.getElementById('side-nav');
                sideNav.classList.remove('expanded');
                sideNav.classList.add('collapsed');
                this.hideSidebar();
                if (window.updateOverlayLegendVisibility) window.updateOverlayLegendVisibility();
                return;
            }
            
            // Handle main nav close button
            const mainNavCloseBtn = e.target.closest('.main-nav-close-btn');
            if (mainNavCloseBtn) {
                console.log('Clicked .main-nav-close-btn in #main-nav');
                // Just hide #main-nav, keep #side-nav-content open
                document.getElementById('main-nav').style.display = 'none';
                document.body.classList.add('main-nav-hidden');
                $("#side-nav").removeClass("main-nav").removeClass("main-nav-full");

                // Exiting left-nav legend mode: restore "On Left" controls in all legend placements.
                window._timelineLegendAllowSidebar = false;
                if (typeof window.updateOnLeftButtonsVisibility === 'function') {
                    try { window.updateOnLeftButtonsVisibility(); } catch (e) {}
                }
                const wasInLeftNavLegend = $('#legend-content').length && $('#legend-content').closest('#locations-content').length > 0;
                const bottomLegendVisible = $('#bottom-legend').length && $('#bottom-legend').is(':visible');
                try {
                    const newPosition = wasInLeftNavLegend ? 'below' : (bottomLegendVisible ? 'below' : 'right');
                    localStorage.setItem('legendPosition', newPosition);
                    window._cachedLegendPosition = newPosition;
                    window._floatingLegendManuallyClosed = (newPosition === 'below');
                } catch (e) {}
                if (typeof window.updateOnRightButtonsVisibility === 'function') {
                    try { window.updateOnRightButtonsVisibility(); } catch (e) {}
                }

                // Move legend content back to floating legend if needed
                if ($('#legend-content').length && $('#floating-legend').length) {
                    if ($('#legend-content').parent().attr('id') !== 'floating-legend') {
                        $('#floating-legend').append($('#legend-content'));
                    }
                }

                // When left-nav legend is closed, switch to horizontal legend (keep floating hidden).
                if (wasInLeftNavLegend) {
                    $('#floating-legend').hide();
                    $('#floating-legend').css('opacity', '0');
                    $('#floating-legend').css('display', 'none');
                    const bottomLegend = document.getElementById('bottom-legend');
                    if (bottomLegend) {
                        bottomLegend.style.display = 'flex';
                        bottomLegend.setAttribute('aria-hidden', 'false');
                    }
                // Otherwise restore floating legend only when horizontal legend is not visible.
                } else if (!bottomLegendVisible) {
                    $('#floating-legend').show();
                    $('#floating-legend').css('opacity', '1');
                    $('#floating-legend').css('display', 'block');
                    if (typeof window.buildFloatingLegendFromChart === 'function') {
                        setTimeout(() => { try { window.buildFloatingLegendFromChart(); } catch(e) {} }, 100);
                    }
                } else {
                    $('#floating-legend').hide();
                    $('#floating-legend').css('opacity', '0');
                }
                
                // Mobile behavior: if browser is 600px or less and #side-nav-content is visible, 
                // replace collapsed class with expanded
                if (window.innerWidth <= 600) {
                    const sideNavContent = document.getElementById('side-nav-content');
                    const sideNav = document.getElementById('side-nav');
                    if (sideNavContent && sideNav && 
                        window.getComputedStyle(sideNavContent).display !== 'none') {
                        sideNav.classList.remove('collapsed');
                        sideNav.classList.add('expanded');
                    }
                }
                // Ensure overlay legends refresh visibility now that main-nav is closed.
                // Run immediately and once after a short delay to handle any DOM transitions.
                if (window.updateOverlayLegendVisibility) {
                    try { window.updateOverlayLegendVisibility(); } catch (err) { console.warn('updateOverlayLegendVisibility error', err); }
                    setTimeout(() => {
                        try { if (window.updateOverlayLegendVisibility) window.updateOverlayLegendVisibility(); } catch (e) { /* ignore */ }
                    }, 60);
                }
            }
        });

        // Navigation click handling - use native event delegation for dynamic elements
        document.addEventListener('click', (e) => {
            const link = e.target.closest('.nav-link');
            if (link) {
                if (e.target.closest('.nav-arrow') || e.target.classList.contains('nav-arrow')) {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    // For all nav arrows, toggle the subnav
                    this.toggleSubnav(link);
                } else {
                    // Handle main button clicks - check if already on target page
                    if (link.hasAttribute('data-href')) {
                        e.preventDefault();
                        e.stopPropagation();
                        
                        const href = link.getAttribute('data-href');
                        const hashMatch = href.match(/#([^']+)/);
                        
                        if (hashMatch) {
                            const targetHash = hashMatch[1];
                            const currentHash = window.location.hash.substring(1);
                            
                            // Check if we're on the root index.html page AND the href is for hash navigation only (not a different page)
                            const isRootPage = window.location.pathname === '/' || 
                                             window.location.pathname.endsWith('/index.html') ||
                                             window.location.pathname.endsWith('/team/') ||
                                             window.location.pathname.endsWith('/team/index.html') ||
                                             window.location.pathname.endsWith('/codechat/');
                            
                            // Check if href is for same page hash navigation (starts with # or has no path before #)
                            const isSamePageHash = href.startsWith('#') || !href.includes('/');
                            
                            if (isRootPage && isSamePageHash) {
                                // On root page with same-page hash, use hash navigation only
                                window.location.hash = targetHash;
                            } else {
                                // Different page or not root page, use full href navigation
                                window.location.href = href;
                            }
                        } else {
                            // Direct navigation (like admin path)
                            window.location.href = href;
                        }
                    }
                }
            }
        });
        

        // Tooltip handlers for collapsed nav - use native event delegation
        /*
        document.addEventListener('mouseenter', (e) => {
            //alert("mouseenter")
            // Check if target has closest method (Element nodes only)
            if (!e.target || typeof e.target.closest !== 'function') return;
            
            const link = e.target.closest('.nav-link');
            if (link && self.isCollapsed && self.isLocked) {
                self.showTooltip(e, link);
            }
        }, true);
        
        document.addEventListener('mouseleave', (e) => {
            // Check if target has closest method (Element nodes only)
            if (!e.target || typeof e.target.closest !== 'function') return;
            
            if (e.target.closest('.nav-link') && self.isCollapsed && self.isLocked) {
                // Add a small delay to allow moving to the tooltip
                setTimeout(() => {
                    const tooltip = document.getElementById('nav-tooltip');
                    if (tooltip && !tooltip.matches(':hover')) {
                        self.hideTooltip();
                    }
                }, 100);
            }
        }, true);
        */

        // Global click handler for mobile menu
        const globalClickHandler = (e) => {
            if (this.isMobile && this.mobileOpen) {
                const sidenav = document.getElementById('side-nav');
                if (sidenav && !sidenav.contains(e.target)) {
                    this.closeMobileMenu();
                }
            }
        };
        
        document.addEventListener('click', globalClickHandler);
        this.eventListeners.push({ element: document, event: 'click', handler: globalClickHandler });
        
        // Click handler for side-nav-content area to expand when collapsed or collapse when expanded
        // Use native event delegation to handle dynamically inserted elements
        document.addEventListener('click', (e) => {
            if (e.target.closest('#side-nav-content')) {
                // Check if click is not on interactive elements
                const isInteractiveElement = e.target.closest('.nav-link, .subnav-link, button, a, input, select, textarea');
                
                if (!isInteractiveElement && !this.isMobile) {
                    if (this.isCollapsed) {
                        console.log('CONTENT CLICK: Expanding sidebar from content area click');
                        this.toggleSidebar();
                    } else {
                        console.log('CONTENT CLICK: Collapsing sidebar from content area click');
                        this.toggleSidebar();
                    }
                }
            }
        });
        
        // Tooltip link click handling - use native event delegation for dynamic tooltips
        document.addEventListener('click', (e) => {
            const tooltipLink = e.target.closest('.tooltip-link');
            if (tooltipLink) {
                e.preventDefault();
                e.stopPropagation();
                
                const href = tooltipLink.getAttribute('data-href');
                if (href) {
                    const hashMatch = href.match(/#([^']+)/);
                    
                    if (hashMatch) {
                        const targetHash = hashMatch[1];
                        const currentHash = window.location.hash.substring(1);
                        
                        // Check if we're on the root index.html page
                        const isRootPage = window.location.pathname === '/' || 
                                         window.location.pathname.endsWith('/index.html') ||
                                         window.location.pathname.endsWith('/team/') ||
                                         window.location.pathname.endsWith('/team/index.html') ||
                                         window.location.pathname.endsWith('/codechat/');
                        
                        if (isRootPage) {
                            // On root page, use hash navigation only
                            window.location.hash = targetHash;
                        } else {
                            // On other pages, use full href navigation
                            window.location.href = href;
                        }
                    } else {
                        // Direct navigation (like admin path)
                        window.location.href = href;
                    }
                }
            }
        });
    }
    
    setupMobileHandlers() {
        // Mobile menu toggle button - use native event delegation for dynamic elements
        document.addEventListener('click', (e) => {
            if (e.target.closest('#mobile-menu-toggle')) {
                this.toggleMobileMenu();
            }
        });
        
        // Overlay click to close - use native event delegation for dynamic elements
        document.addEventListener('click', (e) => {
            if (e.target.closest('#mobile-overlay')) {
                this.closeMobileMenu();
            }
        });
    }
    
    toggleSidebar() {
        
        const sidenav = document.getElementById('side-nav');
        if (sidenav) {
            if (this.isCollapsed) {
                // Expanding - add expanded class
                this.isCollapsed = false;
                this.isLocked = false;
                sidenav.classList.remove('collapsed', 'locked', 'hovered');
                sidenav.classList.add('expanded');
                // Update body class for headerbar positioning
                //// document.body.classList.remove('sidenav-collapsed');
                //// document.body.classList.add('sidenav-expanded');
            } else {
                // Collapsing - remove expanded class and lock it collapsed
                this.isCollapsed = true;
                this.isLocked = true;
                sidenav.classList.remove('expanded', 'hovered');
                sidenav.classList.add('collapsed', 'locked');
                // Update body class for headerbar positioning
                //// document.body.classList.remove('sidenav-expanded');
                //// document.body.classList.add('sidenav-collapsed');
            }
            
            // Update toggle icon with debouncing
            this.debouncedUpdateToggleIcon();
            
            
            // Store state in localStorage
            localStorage.setItem('standaloneNavCollapsed', this.isCollapsed);
            localStorage.setItem('standaloneNavLocked', this.isLocked);
            // Update overlay legend visibility (timeline listens for this function)
            if (window.updateOverlayLegendVisibility) window.updateOverlayLegendVisibility();
        }
    }
    
    unlockSidebar() {
        const sidenav = document.getElementById('side-nav');
        if (sidenav) {
            this.isCollapsed = false;
            this.isLocked = false;
            sidenav.classList.remove('collapsed', 'locked', 'hovered');
            sidenav.classList.add('expanded');
            // Update body class for headerbar positioning
            //// document.body.classList.remove('sidenav-collapsed');
            //// document.body.classList.add('sidenav-expanded');
            
            // Update toggle icon with debouncing
            this.debouncedUpdateToggleIcon();
            
            // Store state in localStorage
            localStorage.setItem('standaloneNavCollapsed', this.isCollapsed);
            localStorage.setItem('standaloneNavLocked', this.isLocked);
        }
    }
    
    // .sideBar contains both
    hideSidebar(whichNav) {

        console.log('hideSidebar called, isMobile:', this.isMobile, 'windowWidth:', window.innerWidth);
        const sidenavcontent = document.getElementById('side-nav-content');
        const mainNav = document.getElementById('main-nav');
        const isNarrowScreen = window.innerWidth <= 600;
        
        if (sidenavcontent) {
            console.log('Hiding sidebar...');
            // Hide the sidenavcontent icon sidebar
            sidenavcontent.style.display = 'none';
            $("#side-nav").removeClass("main-nav-full");
            
            // Check if main-nav is visible and handle accordingly
            const mainNavVisible = mainNav && $("#main-nav").is(":visible");
            
            if (mainNavVisible) {
                // Keep #main-nav visible and #side-nav open
                $("#side-nav").addClass("main-nav");
                console.log('Keeping main-nav visible, only hiding side-nav-content');
                
                // On narrow screens (≤600px), when main-nav is visible, 
                // do NOT add sidebar-hidden class - just hide side-nav-content
                if (isNarrowScreen) {
                    console.log('Narrow screen: main-nav visible, NOT adding sidebar-hidden class');
                    return; // Don't set isHidden or add sidebar-hidden class
                } else {
                    // Wide screen: keep existing behavior
                    return; // Don't set isHidden or add sidebar-hidden class
                }
            } else {
                // No main-nav visible, close entire sidebar
                console.log('No main-nav visible, closing entire sidebar');
                document.body.classList.add('sidebar-hidden');
                // Update internal state
                this.isHidden = true;
                
                // Store hidden state (but don't persist mobile state to localStorage on narrow screens)
                if (!isNarrowScreen) {
                    localStorage.setItem('standaloneNavHidden', 'true');
                }
            }
            
            document.body.classList.remove('sidenav-collapsed', 'sidenav-expanded');
            console.log('Body classes updated');
            console.log('Sidebar hidden successfully');
        } else {
            console.log('Cannot hide sidebar - not found');
        }
    }
    
    showSidebar() {
        const sidenav = document.getElementById('side-nav');
        if (sidenav) {
            // Explicitly remove any display:none and show the sidebar
            sidenav.style.removeProperty('display');
            sidenav.style.display = '';  // Clear any inline display first
            sidenav.style.display = 'flex';  // Then set to flex
            
            // Remove hidden class and restore previous state
            document.body.classList.remove('sidebar-hidden');
            
            // Check if sidebar has neither collapsed nor expanded class and add collapsed if needed
            if (!sidenav.classList.contains('collapsed') && !sidenav.classList.contains('expanded')) {
                sidenav.classList.add('collapsed');
                this.isCollapsed = true;
            }
            
            // Restore previous collapsed/expanded state
            if (this.isCollapsed) {
                //// document.body.classList.add('sidenav-collapsed');
            } else {
                //// document.body.classList.add('sidenav-expanded');
            }
            
            // Clear hidden state
            localStorage.removeItem('standaloneNavHidden');
            this.isHidden = false;
            // Update overlay legend visibility after showing the sidebar
            if (window.updateOverlayLegendVisibility) window.updateOverlayLegendVisibility();
        }
    }
    
    handleNavigationToggle() {
        const sidenav = document.getElementById('side-nav');
        const mainNav = document.getElementById('main-nav');
        const body = document.body;
        const isNarrowScreen = window.innerWidth <= 600;
        const isCurrentlyHidden = body.classList.contains('sidebar-hidden');
        
        console.log('🔍 handleNavigationToggle:', {
            windowWidth: window.innerWidth,
            isNarrowScreen,
            currentBodyClasses: body.className,
            isExpanded: sidenav?.classList.contains('expanded'),
            mainNavVisible: mainNav ? window.getComputedStyle(mainNav).display !== 'none' : false,
            isCurrentlyHidden
        });
        
        // FIRST: If sidebar is not hidden, always add .sidebar-hidden and return
        if (!isCurrentlyHidden) {
            console.log('🔍 DEBUG: Adding .sidebar-hidden to body - early return');
            body.classList.add('sidebar-hidden');
            // On mobile (600px and less), don't set display:none on #side-nav
            if (sidenav && !isNarrowScreen) sidenav.style.display = 'none';
            if (mainNav) mainNav.style.display = 'none';
            this.isHidden = true;
            
            // Store hidden state (but don't persist mobile state to localStorage on narrow screens)
            if (!isNarrowScreen) {
                localStorage.setItem('standaloneNavHidden', 'true');
            }
            
            console.log('🔍 DEBUG: Body classes after adding:', body.className);
            // Recompute overlay visibility after hiding
            if (window.updateOverlayLegendVisibility) window.updateOverlayLegendVisibility();
            return; // Exit early - no additional navigation changes
        }
        
        // SECOND: Only proceed here if sidebar is currently hidden
        console.log('🔍 DEBUG: Sidebar currently hidden - showing navigation');
        
        if (isNarrowScreen) {
            // Narrow screen behavior - show both navigations
            body.classList.remove('sidebar-hidden');
            
            // Show #side-nav-content with .collapsed
            if (sidenav) {
                sidenav.style.removeProperty('display');
                sidenav.style.display = 'flex';
                this.setSidebarState(sidenav, 'collapsed');
                this.isCollapsed = true;
                this.isLocked = true;
            }
            
            // Show #main-nav
            if (mainNav) {
                mainNav.style.removeProperty('display');
                mainNav.style.display = 'block';
            }
            
            this.isHidden = false;
            // update overlay visibility after showing
            if (window.updateOverlayLegendVisibility) window.updateOverlayLegendVisibility();
        } else {
            // Wide screen behavior - show sidebar in collapsed state
            this.showSidebar();
            // Set to collapsed state initially
            if (sidenav) {
                this.setSidebarState(sidenav, 'collapsed');
                this.isCollapsed = true;
                this.isLocked = true;
            }
            // update overlay visibility after showing
            if (window.updateOverlayLegendVisibility) window.updateOverlayLegendVisibility();
        }
    }
    
    
    // Debounced icon update to prevent excessive DOM manipulation
    debouncedUpdateToggleIcon() {
        if (this.featherTimeout) {
            clearTimeout(this.featherTimeout);
        }
        
        this.featherTimeout = setTimeout(() => {
            this.updateToggleIcon();
        }, 50);
    }
    
    updateToggleIcon() {
        const sidebarToggle = document.getElementById('sidebar-toggle');
        if (!sidebarToggle) return;
        
        // Check actual sidenav state from DOM
        const sidenav = document.getElementById('side-nav');
        const actuallyCollapsed = sidenav?.classList.contains('collapsed') || false;
        const mobileOpen = sidenav?.classList.contains('mobile-open') || false;
        const actuallyExpanded = sidenav?.classList.contains('expanded') || false;
        
        // Sync the class property with actual DOM state
        this.isCollapsed = actuallyCollapsed;
        
        // Target icon based on state - consider both collapsed state and mobile-open/expanded
        let targetIcon;
        if (this.isMobile) {
            // On mobile: right arrow when collapsed, left arrow when mobile-open OR expanded
            targetIcon = (mobileOpen || actuallyExpanded) ? 'chevrons-left' : 'chevrons-right';
        } else {
            // On desktop: right arrow when collapsed, left arrow when expanded
            targetIcon = this.isCollapsed ? 'chevrons-right' : 'chevrons-left';
        }
        
        console.log('UPDATE ICON: collapsed:', this.isCollapsed, 'mobileOpen:', mobileOpen, 'isMobile:', this.isMobile, 'targetIcon:', targetIcon);
        
        // Clear all existing icons (both <i> and <svg> elements)
        sidebarToggle.innerHTML = '';
        
        // Create new icon element
        const icon = document.createElement('i');
        icon.setAttribute('data-feather', targetIcon);
        sidebarToggle.appendChild(icon);
        
        // Debounced feather icon refresh
        this.refreshFeatherIcons();
    }
    
    toggleMobileMenu() {
        const sidenav = document.getElementById('side-nav');
        const overlay = document.getElementById('mobile-overlay');
        
        this.mobileOpen = !this.mobileOpen;
        
        console.log('TOGGLE MOBILE: mobileOpen:', this.mobileOpen);
        
        sidenav?.classList.toggle('mobile-open', this.mobileOpen);
        overlay?.classList.toggle('active', this.mobileOpen);
        
        // Update toggle icon to reflect new state
        this.debouncedUpdateToggleIcon();
    }
    
    closeMobileMenu() {
        const sidenav = document.getElementById('side-nav');
        const overlay = document.getElementById('mobile-overlay');
        
        this.mobileOpen = false;
        
        sidenav?.classList.remove('mobile-open');
        overlay?.classList.remove('active');
    }
    
    toggleSubnav(navLink) {
        const subnav = navLink.parentElement?.querySelector('.subnav');
        const arrow = navLink.querySelector('.nav-arrow');
        
        if (subnav && arrow) {
            const isExpanded = subnav.classList.contains('expanded');
            
            subnav.classList.toggle('expanded', !isExpanded);
            arrow.classList.toggle('expanded', !isExpanded);
        }
    }
    
    navigateToRoot(hash = '') {
        const basePath = this.options.basePath;
        const rootPath = basePath ? `${basePath}/index.html` : './index.html';
        window.location.href = rootPath + hash;
    }
    
    navigateToAdmin() {
        const basePath = this.options.basePath;
        const adminPath = basePath ? `${basePath}/admin/` : './admin/';
        window.location.href = adminPath;
    }
    
    // Initialize feather icons with 22px size
    initializeNavFeatherIcons() {
        if (typeof feather !== 'undefined') {
            feather.replace({
                width: 22,
                height: 22
            });
        }
    }

    // Load feather icons script if not already loaded
    loadFeatherIcons() {
        if (typeof feather !== 'undefined') {
            // Already loaded
            return;
        }
        
        // Check if script is already in the DOM
        const existingScript = document.querySelector('script[src*="feather-icons"]');
        if (existingScript) {
            return;
        }
        
        // Load feather icons script
        const script = document.createElement('script');
        script.src = 'https://unpkg.com/feather-icons';
        script.onload = () => {
            this.initializeNavFeatherIcons();
        };
        document.head.appendChild(script);
    }

    // Debounced feather icon refresh
    refreshFeatherIcons() {
        if (this.featherTimeout) {
            clearTimeout(this.featherTimeout);
        }
        
        this.featherTimeout = setTimeout(() => {
            this.initializeNavFeatherIcons();
        }, 100);
    }
    
    // Public method to force immediate feather icon refresh
    replaceFeatherIcons() {
        this.initializeNavFeatherIcons();
    }
    
    
    // Update tooltip for the sidebar toggle button based on current state
    updateExpanderTooltip() {
        const sidebarToggle = document.getElementById('sidebar-toggle');
        if (!sidebarToggle) return;
        
        // Check actual sidenav state from DOM
        const sidenav = document.getElementById('side-nav');
        const actuallyCollapsed = sidenav?.classList.contains('collapsed') || false;
        const mobileOpen = sidenav?.classList.contains('mobile-open') || false;
        
        // Set appropriate tooltip text based on current state
        if (this.isMobile) {
            // On mobile, the button opens/closes the mobile menu
            const tooltipText = mobileOpen ? 'Close navigation' : 'Open navigation';
            sidebarToggle.setAttribute('title', tooltipText);
        } else {
            // On desktop, the button expands/collapses the sidebar
            const tooltipText = actuallyCollapsed ? 'Expand navigation' : 'Collapse navigation';
            sidebarToggle.setAttribute('title', tooltipText);
        }
    }
    
    // Initialize state after DOM is ready (no longer changes state, just updates UI)
    restoreState() {
        // Update expander tooltip based on current state
        this.updateExpanderTooltip();
        
        // Update icon to match current state
        this.debouncedUpdateToggleIcon();
    }
    
    // Invoked by .nav-link circle hover
    // Allow .tooltip-link button to transend edge of absolute.

    // Switching to rollover instead
    showTooltip(event, navLink) {
        //alert("showTooltip")
        // Remove existing tooltip
        this.hideTooltip();
        
        // Get the nav text content
        const navText = navLink.querySelector('.nav-text');
        if (!navText) return;
        
        const tooltipText = navText.textContent.trim();
        if (!tooltipText) return;
        
        // Get the nav icon
        const navIcon = navLink.querySelector('.nav-icon');
        if (!navIcon) return;
        
        // Create tooltip element
        const tooltip = document.createElement('div');
        tooltip.className = 'nav-tooltip show';
        tooltip.id = 'nav-tooltip';
        
        // Create clickable link wrapper
        const tooltipLink = document.createElement('button');
        tooltipLink.className = 'tooltip-link';
        
        // Copy the navigation functionality from the main nav button
        const href = navLink.getAttribute('data-href');
        if (href) {
            // Store href in data attribute for event delegation
            tooltipLink.setAttribute('data-href', href);
        }
        
        // Clone the icon and create tooltip content
        const iconClone = navIcon.cloneNode(true);
        
        // Handle both <i> and <svg> elements properly
        if (iconClone.tagName === 'svg') {
            iconClone.classList.add('tooltip-icon');
        } else {
            iconClone.className = 'tooltip-icon';
        }
        
        const textSpan = document.createElement('span');
        textSpan.className = 'tooltip-text';
        textSpan.textContent = tooltipText;
        
        // Add icon and text to tooltip link
        tooltipLink.appendChild(iconClone);
        tooltipLink.appendChild(textSpan);
        
        // Add link to tooltip
        tooltip.appendChild(tooltipLink);
        
        // Add tooltip event handlers to keep it visible when hovering
        const tooltipMouseEnterHandler = () => {
            tooltip.classList.add('show');
        };
        
        const tooltipMouseLeaveHandler = () => {
            this.hideTooltip();
        };
        
        tooltip.addEventListener('mouseenter', tooltipMouseEnterHandler);
        tooltip.addEventListener('mouseleave', tooltipMouseLeaveHandler);
        
        // Store handlers for cleanup
        tooltip._enterHandler = tooltipMouseEnterHandler;
        tooltip._leaveHandler = tooltipMouseLeaveHandler;
        
        // Add to body
        document.body.appendChild(tooltip);
        
        // Initialize feather icons for the cloned icon
        this.initializeNavFeatherIcons();
        
        // Position tooltip
        const rect = navLink.getBoundingClientRect();
        const tooltipRect = tooltip.getBoundingClientRect();
        
        // Position tooltip so the icon aligns with the original nav circle
        const left = rect.left;
        const top = rect.top + (rect.height / 2) - (tooltipRect.height / 2);
        
        tooltip.style.left = left + 'px';
        tooltip.style.top = top + 'px';
    }
    
    hideTooltip() {
        const existingTooltip = document.getElementById('nav-tooltip');
        if (existingTooltip) {
            // Clean up event listeners
            if (existingTooltip._enterHandler) {
                existingTooltip.removeEventListener('mouseenter', existingTooltip._enterHandler);
            }
            if (existingTooltip._leaveHandler) {
                existingTooltip.removeEventListener('mouseleave', existingTooltip._leaveHandler);
            }
            existingTooltip.remove();
        }
    }
    
    // Clean up event listeners to prevent memory leaks
    destroy() {
        // Clear all timeouts and intervals
        if (this.featherTimeout) {
            clearTimeout(this.featherTimeout);
        }
        if (this.resizeTimeout) {
            clearTimeout(this.resizeTimeout);
        }
        // Remove any tooltips
        this.hideTooltip();
        
        // Remove all event listeners
        this.eventListeners.forEach(({ element, event, handler }) => {
            element.removeEventListener(event, handler);
        });
        
        this.eventListeners = [];
        
        // Clear singleton instance
        //StandaloneNavigation.instance = null;
    }
}

var navParam = (typeof navParam !== 'undefined') ? navParam : getNavParam();
//const testParam = getNavParam('https://example.com?features.path=dashboard&user.name=john#features.story=onboarding&user.age=25&features.path=old-dashboard');
//console.log(JSON.stringify(testParam, null, 2));
//alert(testParam.features.story);

// Static property for singleton pattern
StandaloneNavigation.instance = null;

// Global instance
var standaloneNav;

// Initialize navigation function
function initializeStandaloneNav() {

    //alert("initializeStandaloneNav")
    //let hash = getHash();
    const defaultToGeo = (navParam.list == "geo" || window.location.hostname.includes('geo') || window.location.hostname.includes('location'));
    if (defaultToGeo) {
        //return; // Return for maps with Add City Visit
    }
    console.log('[StandaloneNav] initializeStandaloneNav called, existing instance:', !!StandaloneNavigation.instance);
    
    // Clean up existing instance if it exists
    if (standaloneNav) {
        console.log('[StandaloneNav] Destroying existing navigation instance');
        standaloneNav.destroy();
    }
    
    // Clear singleton instance to force recreation
    StandaloneNavigation.instance = null;
    
    // Determine base path based on current location
    const currentPath = window.location.pathname;
    const pathSegments = currentPath.split('/').filter(segment => segment && !segment.endsWith('.html'));
    let basePath = '';
    let repoFolderName = null;
    let isWebrootContainer = false;
    let isExternalSite = false;
    
    // Auto-detect repository folder name by checking for known files
    // Look for typical repo files to identify the repository folder
    const knownRepoFiles = ['Cargo.toml', 'package.json', 'README.md', 'CLAUDE.md'];
    let detectedRepoName = null;
    
    // Check if we're being called from an external site or within a webroot container
    if (detectedRepoName && pathSegments.includes(detectedRepoName)) {
        // We're inside the repository folder
        repoFolderName = detectedRepoName;
        isWebrootContainer = true;
        const repoIndex = pathSegments.indexOf(detectedRepoName);
        const segmentsAfterRepo = pathSegments.slice(repoIndex + 1);
        
        if (segmentsAfterRepo.length > 0) {
            basePath = '../'.repeat(segmentsAfterRepo.length);
            basePath = basePath.replace(/\/$/, '');
        }
    } else if (pathSegments.length > 0 && detectedRepoName) {
        // We're in a different site in the webroot, need to reference detected repo folder
        isExternalSite = true;
        repoFolderName = detectedRepoName;
        basePath = `/${detectedRepoName}`;
    } else if (pathSegments.length === 0) {
        // We're at root level - check if it's actually direct repo serving
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            // Local development - likely direct repo serving
            isExternalSite = false;
            basePath = './';
        } else {
            // External site at root - use fallback name
            isExternalSite = true;
            repoFolderName = 'explore'; // Default fallback
            basePath = '/explore';
        }
    } else {
        // Direct repo serving (legacy behavior)
        if (pathSegments.length > 1) {
            basePath = '../'.repeat(pathSegments.length - 1);
            basePath = basePath.replace(/\/$/, '');
        }
    }
    
    // Determine current page
    let currentPage = 'home';
    if (currentPath.includes('/admin/')) {
        currentPage = 'admin';
    }
    
    // Initialize standalone navigation
    standaloneNav = new StandaloneNavigation({
        basePath: basePath,
        currentPage: currentPage,
        isWebrootContainer: isWebrootContainer,
        repoFolderName: repoFolderName,
        isExternalSite: isExternalSite
    });
    
    // Make instance globally accessible
    window.standaloneNav = standaloneNav;
    
    // Restore state after initialization
    setTimeout(() => {
        //standaloneNav.restoreState();
    }, 100);
}


function getNavParam(url = window.location.href) {
  const urlObj = new URL(url);
  const quickNavParam = {};
  
  // Helper function to set nested object properties using dot notation
  function setNestedProperty(obj, path, value) {
    const keys = path.split('.');
    let current = obj;
    
    // Navigate to the parent object, creating nested objects as needed
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!(key in current) || typeof current[key] !== 'object' || current[key] === null) {
        current[key] = {};
      }
      current = current[key];
    }
    
    // Set the final property
    const finalKey = keys[keys.length - 1];
    current[finalKey] = value;
  }
  
  // Parse hash parameters first (lower priority)
  const hashParams = new URLSearchParams(urlObj.hash.substring(1));
  for (const [key, value] of hashParams.entries()) {
    setNestedProperty(quickNavParam, key, value);
  }
  
  // Parse query parameters second (higher priority - will override hash params)
  const queryParams = urlObj.searchParams;
  for (const [key, value] of queryParams.entries()) {
    setNestedProperty(quickNavParam, key, value);
  }
  
  return quickNavParam;
}

initializeStandaloneNav();

// Clean up on page unload
window.addEventListener('beforeunload', () => {
    if (standaloneNav) {
        standaloneNav.destroy();
    }
});

// Global function for manual favicon refresh
window.refreshFavicon = function() {
    if (standaloneNav && standaloneNav.refreshFavicon) {
        return standaloneNav.refreshFavicon();
    } else {
        console.warn('[FaviconManager] Navigation not initialized yet');
        return Promise.resolve(false);
    }
};

// Hides the side nav for a site in support/site/config.yaml that has sideNavLive: false (sideNavLocal on localhost,
// which falls back to sideNavLive when not set). The style is added right away so the nav doesn't flash,
// then removed if the site's config doesn't hide it. Called again with another site key, it re-checks.
window.hideSideNavForSite = function(siteKey) {
    var isLocalhost = location.host.indexOf('localhost') >= 0;
    if (!document.getElementById('site-side-nav-hidden')) {
        var hiddenStyle = document.createElement('style');
        hiddenStyle.id = 'site-side-nav-hidden';
        hiddenStyle.textContent = '#side-nav-content { display: none !important } #side-nav.expanded #main-nav { display: block !important } .main-nav-full { width: 189px !important } .listcolumn:not(.listcolumnOnly) { left: 189px !important }';
        document.head.appendChild(hiddenStyle);
    }
    waitForElm('#side-nav-content').then(function() {
        window.loadWebrootYaml && window.loadWebrootYaml().then(function(cfg) {
            var site = cfg.sites && cfg.sites[siteKey];
            var sideNavValue = site && ((isLocalhost && site.sideNavLocal !== undefined) ? site.sideNavLocal : site.sideNavLive);
            if (sideNavValue !== 'false') {
                var s = document.getElementById('site-side-nav-hidden');
                if (s) s.remove();
            }
        });
    });
};


/// Navigation.js

var stateFromCountryAndStateNumber = stateFromCountryAndStateNumber || {
  "US01": "AL", "US02": "AK", "US04": "AZ", "US05": "AR", "US06": "CA",
  "US08": "CO", "US09": "CT", "US10": "DE", "US11": "DC", "US12": "FL",
  "US13": "GA", "US15": "HI", "US16": "ID", "US17": "IL", "US18": "IN",
  "US19": "IA", "US20": "KS", "US21": "KY", "US22": "LA", "US23": "ME",
  "US24": "MD", "US25": "MA", "US26": "MI", "US27": "MN", "US28": "MS",
  "US29": "MO", "US30": "MT", "US31": "NE", "US32": "NV", "US33": "NH",
  "US34": "NJ", "US35": "NM", "US36": "NY", "US37": "NC", "US38": "ND",
  "US39": "OH", "US40": "OK", "US41": "OR", "US42": "PA", "US44": "RI",
  "US45": "SC", "US46": "SD", "US47": "TN", "US48": "TX", "US49": "UT",
  "US50": "VT", "US51": "VA", "US53": "WA", "US54": "WV", "US55": "WI",
  "US56": "WY", "US60": "AS", "US66": "GU", "US69": "MP", "US72": "PR",
  "US78": "VI"
};

function getUniqueStateAbbreviations(geo) {
  const fipsCodes = geo.split(',');
  const stateAbbreviations = new Set();

  fipsCodes.forEach(code => {
    const countryState = code.slice(0, 4);
    if (stateFromCountryAndStateNumber[countryState]) {
      stateAbbreviations.add(stateFromCountryAndStateNumber[countryState]);
    }
  });
  return Array.from(stateAbbreviations).join(',');
}

function hideSide(which) {
    console.log("hideSide");
    if (which == "list") {
        $("#main-nav").hide();
        $("#side-nav").removeClass("main-nav");
        $("#side-nav").removeClass("main-nav-full");

        $("#listcolumn").hide();
        if ($("#listcolumnList").text().trim().length > 0) {
            $("#showListInBar").show();
        }
        $("#showSideFromBar").show();
        if (!$("#side-nav-content").is(":visible")) {
            $('body').addClass("sidebar-hidden");
        }
    } else {
        $("#main-nav").hide();
        $("#side-nav").hide();
        $("#side-nav").removeClass("main-nav");
        $("#side-nav").removeClass("main-nav-full");
        $('body').removeClass('bodyLeftMarginFull');
        if ($("#main-content > .datascape").is(":visible")) { // When NOT embedded
            if ($("#listcolumn").is(':visible')) {
                $('#listcolumn').addClass('listcolumnOnly');
                console.log("addClass bodyLeftMarginList");
                $('body').addClass('bodyLeftMarginList');
            }
        }
    }
    if ($("#map1").text().trim().length > 1) {
        if (map1) {
            map1.invalidateSize(); // Refresh map tiles.
        }
    }
    if ($("#map2").text().trim().length > 1) {
        if (map2) {
            map2.invalidateSize(); // Refresh map tiles.
        }
    }

}
function popAdvanced() {
    waitForElm('#geoview_container').then((elm) => {
        console.log("popAdvanced");
        closeSideTabs();
        $("#filterClickLocation").removeClass("filterClickActive");
        // Move #geoview_container into the popup. The marker holds its origin for returnGeoviewContainer().
        if (!$("#geoview_container_origin").length) {
            $("<div id='geoview_container_origin' style='display:none'></div>").insertBefore($("#geoview_container"));
        }
        $("#geoview_container").appendTo($("#locationFilterPop")).show();
        $("#draggableSearch").show();
    });
}
// Returns #geoview_container from the #draggableSearch popup to its origin
function returnGeoviewContainer() {
    if (!$("#geoview_container_origin").length) {
        return;
    }
    $("#geoview_container").insertAfter($("#geoview_container_origin")).hide();
    $("#geoview_container_origin").remove();
    if (typeof closeGeoviewList === 'function') {
        closeGeoviewList(); // Resets the geoview menu arrows and aria-expanded
    }
}
function showSideTabs() {
    consoleLog("showSideTabs() in navigation.js");
    waitForElm('#rightSideTabs').then((elm) => {
        let hash = getHash();

        if (hash.sidetab) {
            $("#showSideTabs").hide();
            $('body').addClass('bodyRightMargin'); // Creates margin on right for fixed rightSideTabs.
            $('body').addClass('mobileView');
            $(".rightTopMenuInner div").removeClass("active");
            $(".menuExpanded").hide(); // Hide any open
            if (hash.sidetab == "sections") {
                $(".showSections").addClass("active");
                $("#sectionsPanel").show();
            } else if (hash.sidetab == "resources") {
                $(".showResources").addClass("active");
                $("#resourcesPanel").show();
            } else if (hash.sidetab == "seasons") {
                $(".showSeasons").addClass("active");
                $("#seasonsPanel").show();
            } else if (hash.sidetab == "topics") {
                showTopics();
            } else if (hash.sidetab == "locale") {
                showLocale();
            } else if (hash.sidetab == "settings") {
                $(".showSettings").addClass("active");
                $(".settingsPanel").show();
            } else if (hash.sidetab == "home") {
                $(".showDesktop").addClass("active");
                $("#desktopPanel").show();
            } else if (hash.sidetab == "account") {
                $(".showAccount").addClass("active");
                $("#accountPanel").show();
                $("#accountPanel .menuExpandedScroll").show();
            } else {
                //$("#rightSideTabs").show();
            }
            $("#rightSideTabs").show();
        } else {
            $("#showSideTabs").show();
            $('body').removeClass('bodyRightMargin'); // Creates margin on right for fixed rightSideTabs.
            $('body').removeClass('mobileView');
            //updateHash({"sidetab":""}); // Commented out since we're checking the hash above.
            $("#rightSideTabs").hide();
        }
    });
}
function populateFieldsFromHash() {
    let hash = getHash();
    waitForElm('#keywordsTB').then((elm) => {
        $("#keywordsTB").val(String(hash.q || "").replace(/\+/g, " ")); // updateHash (URLSearchParams) writes spaces as +
    });
    if (hash.cat) {
        var catString = hash.cat.replace(/_/g, ' ');
        consoleLog("#catSearch val: " + catString);
        $("#catSearch").val(catString);
        waitForElm('#catItem-' + hash.cat).then(function() {
            $('.catList > div').removeClass('catListSelected');
            $('#catItem-' + hash.cat).addClass('catListSelected');
        });
    } else {
        waitForElm('#catItem-all').then(function() {
            $('.catList > div').removeClass('catListSelected');
            $('#catItem-all').addClass('catListSelected');
        });
    }
    /*
    // This occurs in showList when checkboxes are added.
    if (param["search"]) {
        //$(".selected_col").prop('checked', false);
        alert("deselect")
        let search = param["search"].split(",");
        for(var i = 0 ; i < search.length ; i++) {
            if($("#" + search[i]).length) {
                alert(search[i]);
                //$("#" + search[i]).prop('checked', true);
                $("#items").prop('checked', true);
            }
        }
    }
    */
    $("#productCodes").val(hash.hs);
    if (hash.region) {
        if (hash.show) {
            $(".regiontitle").val(hash.region + " - " + showTopicTitle(hash.show));
        } else {
            $(".regiontitle").val(hash.region);
        }
    }
}

// INIT
//$(".showSearch").css("display","inline-block");
//$(".showSearch").removeClass("local");

catArray = [];

// TO DO: Wait for other elements in page for several $(document).ready here
//$(document).ready(function() {

// Avoid since does not work when localsite.js loads navigation.js.
/////document.addEventListener('DOMContentLoaded', function() { // $(document).ready

if (typeof $ !== 'undefined') {
    // Gets overwritten
    if (param && param.state) {
        $("#state_select").val(param.state.split(",")[0]);
    }
    
    // This can be reactivated for international harmonized system.
    /*
    alert(local_app.localsite_root() + 'js/d3.v5.min.js'); // Using localsite_root() for proper path resolution
    loadScript(local_app.localsite_root() + 'js/d3.v5.min.js', function(results) {

        // This avoids cross domain CORS error      
        
            d3.text(local_app.community_data_root() + 'global/hs/harmonized-system.txt').then(function(data) {
                if(location.host.indexOf('localhost') >= 0) {
                    console.log("Loaded Harmonized System (HS) codes - harmonized-system.txt");
                }
                let catLines = d3.csvParseRows(data);
                //alert(catLines.length)
                for(var i = 0; i < catLines.length; i++) {
                    catArray.push([catLines[i][0], catLines[i][1]]);
                }

                //catLines.forEach(function(element) {
                //  //catArray.push([element.substr(0,4), element.substr(5)]);
                //  catArray.push([element[0], element.[1]]);
                //});
                ////$('#mainCats > div:nth-child(11)').trigger("click"); // Specific category

                productList("01","99","Harmonized System (HS) Product Categories")

            });
        

        // Would this be usable? Old, find newer perhaps
        // https://github.com/FengJun-dev/harmonized-system
    });
    */


    /*
    // cross domain CORS error
    $.get(local_app.community_data_root() + 'global/hs/harmonized-system.txt', function(data) {

        var catLines = data.split("\n");
        
        catLines.forEach(function(element) {
          // 
          catArray.push([element.substr(0,4), element.substr(5)]);
        });
        //$('#mainCats > div:nth-child(11)').trigger("click"); // Specific category
        productList("01","99","Harmonized System (HS) Product Categories")
    }, 'text');
    */

    $("#productCodes").css('width','200px');
    $('#catListHolderShow').click(function () {
        if ($('#catsMobile').css('display') == 'none') {
            $('#catsMobile').show();
            $('#catListHolderShow').text('Hide Categories');
            $('#tableSide').removeClass('hideCatsMobile');
        } else {
            $('#catsMobile').hide();
            $('#catListHolderShow').text('Product Categories');
            $('#tableSide').addClass('hideCatsMobile');
        }
    });

    
    $(document).on("click", "#headerLogoholder", function(event) {
        const headerbarWidth = $("#headerbar").width();
        if (headerbarWidth && headerbarWidth <= 600) {
            if ($("#main-nav").is(':hidden')) {
                showNavColumn();
            } else {
                hideNavColumn();
            }
            event.stopPropagation();
            event.preventDefault();
        }
    });
    $(document).on("click", "#show_county_colors", function(event) {
        let hash = getHash();
        let layerName = "";
        if (hash.state) {
            layerName = hash.state.split(",")[0].toUpperCase() + " Counties";
        } else {
            console.log("State needed")
        }
        d3.csv(webrootPath("/community/start/maps/counties/topo/GA_county_regions.csv")).then(function(detail_data) {
            // Similar to aside
            let dp = {
              numColumns: ["county_num","economic_region","wia_region","io_region"], // Omit "name" since not number.
              valueColumn: "io_region",
              //scaleType: "scaleQuantile",
              scaleType: "scaleOrdinal",
            }
            dp.name = "Regions"; // For top of legend. Differs from name column.
            dp.data = readCsvData(detail_data, dp.numColumns, dp.valueColumn); // This automatically includes all columns, even those not listed in numColumns.
            dp.scale = getScale(dp.data, dp.scaleType, dp.valueColumn); // Was used by addLegend. Returns a domain and range
            console.log("dp.scale");
            console.log(dp.scale);
        });

        geoOverlays[layerName].eachLayer(function (layer) {  
            if(layer.feature.properties.COUNTYFP == '037' || layer.feature.properties.COUNTYFP == '121') { // Los Angeles or Fulton Counties
              // Instead, we'll just make the border:3
              layer.setStyle({fillColor :'blue', fillOpacity:.5 }) 
              alert("blue")
              // Or call a function:
              // layer.setStyle(function...)
            }
        });
        //alert("done"); // Occurs before layers above appear.
    });

    $('#hsCatList > div').click(function () {
        //consoleLog('.menuRectLink click ' + $(this).attr("data-section").toLowerCase());
        $('#hsCatList > div').css('border', 'solid 1px #fff');
        //$('#mainCats > div:first-child').css('background-color', '#3B99FC');
        $(this).css('border', 'solid 1px #aaa');

        var attr = $(this).attr("range");
        if (typeof attr !== typeof undefined && attr !== false) {
            //productList($(this).html().substr(0,2), $(this).html().substr(3,2), $(this).html().substr(6));
            // + " (HS " + $(this).attr("range").replace("-","00 to ") + "00)"
            productList($(this).attr("range").substr(0,2), $(this).attr("range").substr(3,2), $(this).html());

            $('#topPanel').show();
            $('#allProductCats').show();
        }
        event.stopPropagation();
    });
    $('#allProductCats, #subcatHeader').click(function () {
        $('#hsCatList').show();
        $('#allProductCats').hide();
        $("#subcatHeader").html("Harmonized System (HS) Product Categories");
        $('#hsCatList > div').css('border', 'solid 1px #fff');
        productList("01","99","Harmonized System (HS) Product Categories");
    });
    $('#botButton').click(function () {
        if ($('#botPanel').css('display') === 'none') {
            $('#botPanel').show();
        } else {
            $('#botPanel').hide();
        }
        //$(".fieldSelector").hide();
        event.stopPropagation();
    });
    $(document).on("click", "#mapButton", function(event) {
        if ($('#mapPanel').css('display') === 'none') {
            $('#mapPanel').show();
        } else {
            $('#mapPanel').hide();
        }
        $("#introText").hide();
        event.stopPropagation();
    });
    $(document).on("click", "#topPanel", function(event) {
        event.stopPropagation(); // Allows HS codes to remain visible when clicking in panel.
    });

    $('#mainCats > div').each(function(index) { // Initial load
        $(this).attr("text", $(this).text());
    });
    $(document).on("click", "#catSearch", function(event) {
        //alert("#catSearch click - #toppanel has been deactivated and moved to map/index-categories.html")
        if ($('#topPanel').css('display') === 'none') {
            
            $('#productSubcats').css("max-height","300px");
            $('#topPanelFooter').show();
            $('#topPanel').show();
            $('#introText').hide();
            $('#mainCats > div').each(function(index) {
                if ($(this).attr("range")) {
                    $(this).html($(this).attr("text") + ' (' + $(this).attr("range") + ')');
                }
            });
        } else {
            $('#topPanel').hide();
            $('#mainCats > div').each(function(index) {
                if ($(this).attr("range")) {
                    $(this).html($(this).attr("text"));
                }
            });
        }
        $(".fieldSelector").hide();
        event.stopPropagation();
    });

    $('#productCodes').click(function () {
        // Needs to be changed after replacing/moving with #catSearch above.
        if ($('#topPanel').css('display') === 'none') {
            $('#productSubcats').css("max-height","300px");
            $('#topPanelFooter').show();
            $('#topPanel').show();
            $('#introText').hide();
            $('#mainCats > div').each(function(index) {
                if ($(this).attr("range")) {
                    $(this).html($(this).attr("text") + ' (' + $(this).attr("range") + ')');
                }
            });

        } else {
            //$('#topPanel').hide();
            $('#mainCats > div').each(function(index) {
                if ($(this).attr("range")) {
                    $(this).html($(this).attr("text"));
                }
            });
        }
        $(".fieldSelector").hide();
        event.stopPropagation();
    });

    
    /*
    $(".filterUL li").click(function(e) {
        //$(".filterBubbleHolder").hide();
        e.preventDefault();
        $(".filterUL li").removeClass("selected");
        $(this).addClass("selected");
        //$(".locationTabText").html($(this).text() + '<i class="entypo-down-open" style="font-size:13pt"></i>');
        $("#filterClickLocation .locationTabText").html($(this).text()).data('selected', $(this).data('id'));
        $("#locationDD option[value='" + $(this).data('id') + "']").prop("selected", true).trigger("change");
        
        $("#locationStatus").hide();
        //alert($(this).data('id'));
        consoleLog("Call locationFilterChange from .filterUL li click: " + $(this).data('id'));
        locationFilterChange($(this).data('id'),$(this).attr('geo'));
        goHash({"filter":$(this).data('id'),"geo":$(this).attr('geo')}, false);

        //$(".fieldSelector").hide(); // Close loc menu
        e.stopPropagation(); // Prevents click on containing #filterClickLocation.
     });
    */
    $('#topPanelFooter').click(function () {
        $('#productSubcats').css("max-height","none");
        $('#topPanelFooter').hide();
        event.stopPropagation();
    });

    $('#searchloc').click(function () {
        event.stopPropagation();
    });
    function getGeoviewLabel(value) {
        if (value == "country") {
            return "United States";
        }
        if (value == "none" || !value) {
            return "Geoview...";
        }
        return value.charAt(0).toUpperCase() + value.slice(1);
    }
    function getGeoviewOptions() {
        return $("#geoview_select_list .geoviewSelectOption");
    }
    function setGeoviewSelect(value) {
        const allowedValues = ["none", "state", "country", "countries", "county", "zip", "city", "earth"];
        const safeValue = allowedValues.includes(value) ? value : "none";
        const stateValue = $("#state_select").val();
        if (safeValue == "state" && stateValue) {
            const stateText = $("#state_select").find(":selected").text();
            $("#geoview_select_text")
                .text(stateText)
                .data("value", safeValue);
            updateCountiesTabText();
        } else {
            $("#geoview_select_text")
                .text(getGeoviewLabel(safeValue))
                .data("value", safeValue);
        }
        updateGeoviewSelectText();
        const options = getGeoviewOptions();
        options.removeClass("selected").attr("aria-selected", "false");
        options.filter("[data-value='" + safeValue + "']").addClass("selected").attr("aria-selected", "true");
    }
    function setGeoviewTitleFromState() {
        waitForElm('#state_select').then((elm) => {
            waitForElm('#geoview_select_text').then((elm) => {
                const stateValue = $("#state_select").val();
                if (stateValue) {
                    const stateText = $("#state_select").find(":selected").text();
                    $("#geoview_select_text").text(stateText);
                }
            });
        });
    }
    function getActiveFilterSection() {
        const hash = getHash();
        if (!hash.geoview) {
            return "";
        }
        if (hash.geoview === "country") {
            return "state";
        }
        return hash.geoview;
    }
    function setFilterToggleIcon(iconName) {
        const holders = $("#filterFieldToggleHolder, #filterFieldToggleInHeader");
        if (!holders.length) {
            return;
        }
        holders.each(function() {
            const $holder = $(this);
            const $toggleIcon = $holder.find(".filter-field-toggle-icon");
            if (!$toggleIcon.length) {
                return;
            }
            $toggleIcon.attr("data-icon", iconName || "custom-dots");
        });
    }
    function refreshFilterToggleIcon() {
        if (!$("#filterFieldToggleHolder, #filterFieldToggleInHeader").length) {
            return;
        }
        setFilterToggleIcon("more_horiz");
    }
    function updateFilterMenuState() {
        const hash = getHash();
        const activeSection = getActiveFilterSection();
        const hasGeoview = !!activeSection;
        const hasEarthView = hash.geoview === "earth";
        const hasVisibleEarthDisplay = $(".earthDisplay").filter(":visible").length > 0;
        const hasEarthDisplay = $(".earthDisplay").length > 0;
        const hasAppview = !!hash.appview;
        $("#filterFieldMenuCloseEarth")
            .toggle(hasEarthView || hasEarthDisplay)
            .text(hasVisibleEarthDisplay ? "Close Earth View" : "Open Earth View");
        $("#filterFieldMenuClose").toggle(hasGeoview && !hasEarthView);
        // A page's own map with the map controls stack (initMapControls() in localsite.js) closes and opens here too
        const pageMap = typeof window.pageMapState === "function" ? window.pageMapState() : { has: false };
        $("#filterFieldMenuPageMap")
            .toggle(pageMap.has && !hasGeoview)
            .text(pageMap.closed ? "Open Map View" : "Close Map View");
        $("#filterFieldMenuCloseApps").toggle(hasAppview);
        // While the bar is hidden (its toggle then in the map's controls, localsite.js placeFilterToggle()), this brings it back
        const barShown = typeof window.filterBarShown === "function" ? window.filterBarShown() : $("#filterFieldsHolder").is(":visible");
        $("#filterFieldMenuHide").text(barShown ? "Hide Filter Bar" : "Show Filter Bar");
        // The first divider sits below "Close Map View" and should only show when a close action is visible.
        $("#filterFieldMenu .menuToggleDivider").first().toggle(hasGeoview || hasAppview || hasEarthDisplay || pageMap.has);
        $("#filterFieldMenu .menuToggleItem[data-action='county']").toggle(!!hash.state);
        $("#filterFieldMenu .menuToggleItem[data-action]").each(function() {
            const action = $(this).data("action");
            const isActive = (action === "earth" && hasVisibleEarthDisplay) || (action === activeSection) || (action === "topics" && hasAppview);
            $(this).toggleClass("is-active", isActive);
        });
    }
    function applyGeoviewSelection(value) {
        if (value == "space") {
            window.location.href = webrootPath("/space/");
            return;
        }
        if (value == "earth" && $("#mainEarthDisplay").is(":visible")) {
            hiddenhash.state = "";
            goHash({"geoview":"","state":""});
            setGeoviewSelect(value); // Its first call, before the click's goHash, still saw the state
            return;
        }
        if (value == "earth" || value == "country" || value == "state") {
            window.scrollTo({top: 0, behavior: "instant"}); // Jump up to the map rather than animating the scroll
        }
        if (value == "country" && getHash().geoview == "country") { // "United States" already selected, so unselect its states
            hiddenhash.state = "";
            goHash({"geoview":"us","state":""});
            setGeoviewSelect(value);
        } else if (value == "country") { // "United States". getHash() reads geoview=us as country.
            goHash({"geoview":"us"});
        } else if (value == "countries" || value == "earth") {
            hiddenhash.state = "";
            goHash({"geoview":value,"state":"",});
        } else if (value == "state" && !getHash().state) {
            const cachedState = getCachedState();
            if (cachedState) {
                goHash({"geoview":value,"state":cachedState});
            } else {
                goHash({"geoview":value});
            }
        } else {
            goHash({"geoview":value});
        }
    }
    function openGeoviewList() {
        $("#geoview_container").show();
        $("#geoview_select").attr("aria-expanded", "true");
        $("#showLocations").show();
        $("#hideLocations").hide();
        $("#geoview_select_open").show();
        $("#geoview_select_text").hide();
        const options = getGeoviewOptions();
        let focused = options.filter(".selected");
        if (!focused.length) {
            focused = options.first();
        }
        options.removeClass("focused");
        focused.addClass("focused");
        $("#geoview_select_list").data("focusIndex", options.index(focused));
        showGeoviewSideList(focused.data("value"));
        refreshFilterToggleIcon();
    }
    function closeGeoviewList() {
        if (!$("#geoview_container").closest("#locationFilterPop").length) { // Stays open within the popup
            $("#geoview_container").hide();
        }
        $("#geoview_select").attr("aria-expanded", "false");
        $("#showLocations").hide();
        $("#hideLocations").show();
        $("#geoview_select_open").hide();
        $("#geoview_select_text").show();
        getGeoviewOptions().removeClass("focused");
        refreshFilterToggleIcon();
    }
    function moveGeoviewFocus(direction) {
        const options = getGeoviewOptions();
        if (!options.length) {
            return;
        }
        let index = $("#geoview_select_list").data("focusIndex");
        if (typeof index !== "number" || index < 0) {
            index = 0;
        }
        index = (index + direction + options.length) % options.length;
        options.removeClass("focused");
        options.eq(index).addClass("focused");
        $("#geoview_select_list").data("focusIndex", index);
        showGeoviewSideList(options.eq(index).data("value"));
    }
    function selectFocusedGeoview() {
        const options = getGeoviewOptions();
        let index = $("#geoview_select_list").data("focusIndex");
        if (typeof index !== "number" || index < 0) {
            index = 0;
        }
        const option = options.eq(index);
        if (option.length) {
            const value = option.data("value");
            setGeoviewSelect(value);
            applyGeoviewSelection(value);
        }
        closeGeoviewList();
    }
    $(document).on("click", "#geoview_select", function(event) {
        if ($("#geoview_container").is(":visible")) {
            closeGeoviewList();
        } else {
            openGeoviewList();
        }
        event.stopPropagation();
    });
    $(document).on("click", "#geoview_select_list .geoviewSelectOption", function(event) {
        const value = $(this).data("value");
        setGeoviewSelect(value);
        applyGeoviewSelection(value);
        closeGeoviewList();
        event.stopPropagation();
    });
    $(document).on("keydown", "#geoview_select", function(event) {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            if (!$("#geoview_container").is(":visible")) {
                openGeoviewList();
            }
            moveGeoviewFocus(1);
        } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (!$("#geoview_container").is(":visible")) {
                openGeoviewList();
            }
            moveGeoviewFocus(-1);
        } else if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if ($("#geoview_container").is(":visible")) {
                selectFocusedGeoview();
            } else {
                openGeoviewList();
            }
        } else if (event.key === "Escape") {
            if ($("#geoview_container").is(":visible")) {
                event.preventDefault();
                closeGeoviewList();
            }
        }
    });

    $(document).on("click", "#filterFieldToggleHolder, #filterFieldToggleInHeader", function(event) {
        $("#filterFieldMenu").toggle();
        updateFilterMenuState();
        refreshFilterToggleIcon();
        event.stopPropagation();
    });
    $(document).on("click", "#filterFieldsDropdownToggle", function(event) {
        if (!$("#filteFieldsDropdowns").length) {
            return;
        }
        const isOpen = $("#filteFieldsDropdowns").toggleClass("auto-hide-narrow").hasClass("auto-hide-narrow") === false;
        $(this).attr("aria-expanded", isOpen ? "true" : "false");
        event.stopPropagation();
    });
    waitForElm("#filterFieldsDropdownToggle").then(() => {
        if ($("#headerIcons").length) {
            $("#filterFieldsDropdownToggle").prependTo("#headerIcons");
            if ($("#filterFieldToggleHolder").length && !$("#filterFieldToggleInHeader").length) {
                const headerToggle = $("#filterFieldToggleHolder").clone();
                headerToggle.attr("id", "filterFieldToggleInHeader");
                headerToggle.find("#filterFieldToggleIcon").attr("id", "filterFieldToggleIconInHeader");
                headerToggle.prependTo("#headerIcons");
                refreshFilterToggleIcon();
            }
        }
    });

    $(document).on("click", "#filterFieldMenu .menuToggleItem", function(event) {
        const action = $(this).data("action");
        if (!action) {
            return;
        }
        const hash = getHash();
        const activeSection = getActiveFilterSection();
        $("#filterFieldMenu").hide();
        if (action === "aboutfilters") {
            window.location = localsitePath("info/data/map-filters/");
            refreshFilterToggleIcon();
            event.stopPropagation();
            return;
        }
        if (action === "hidefilters") {
            if (typeof showSearchFilter === "function") {
                showSearchFilter();
            } else {
                $(".showSearch").trigger("click");
            }
            refreshFilterToggleIcon();
            event.stopPropagation();
            return;
        }
        if (action === activeSection) {
            if (hash.appview) {
                goHash({"appview":""});
            } else {
                goHash({"geoview":""});
            }
            refreshFilterToggleIcon();
            event.stopPropagation();
            return;
        }
        if (action === "topics") {
            showApps("#sceneMenu");
            refreshFilterToggleIcon();
            event.stopPropagation();
            return;
        }
        if (typeof setGeoviewSelect === "function") {
            setGeoviewSelect(action);
        }
        if (typeof applyGeoviewSelection === "function") {
            applyGeoviewSelection(action);
        }
        refreshFilterToggleIcon();
        event.stopPropagation();
    });
    $(document).on("click", "#filterFieldMenu .menuToggleLink", function() {
        $("#filterFieldMenu").hide();
        refreshFilterToggleIcon();
    });
    $(document).on("click", "#filterFieldMenuClose", function(event) {
        const scrollTop = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
        $("#filterFieldMenu").hide();
        goHash({"geoview":""});
        refreshFilterToggleIcon();
        requestAnimationFrame(() => {
            window.scrollTo(0, scrollTop);
        });
        event.stopPropagation();
    });
    $(document).on("click", "#filterFieldMenuPageMap", function(event) {
        $("#filterFieldMenu").hide();
        if (typeof window.togglePageMap === "function") {
            window.togglePageMap();
        }
        refreshFilterToggleIcon();
        event.stopPropagation();
    });
    $(document).on("click", "#filterFieldMenuCloseEarth", function(event) {
        const scrollTop = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
        const hasVisibleEarthDisplay = $(".earthDisplay").filter(":visible").length > 0;
        $("#filterFieldMenu").hide();
        $("#filterFieldMenu .menuToggleItem[data-action='earth']").removeClass("is-active");
        if (hasVisibleEarthDisplay) {
            if (typeof window.closeEarthMapView === "function") {
                window.closeEarthMapView();
            } else {
                if (typeof window.stopEarthSliderPlayback === "function") {
                    window.stopEarthSliderPlayback();
                }
                goHash({"geoview":""});
            }
        } else {
            // The Earth map goes in #fullscreen, which "Close Map View" may have closed with the page's map (profile/footprint/)
            const fullscreen = document.getElementById("fullscreen");
            if (fullscreen && fullscreen.closest(".mapViewClosed") && typeof window.togglePageMap === "function" && window.pageMapState().closed) {
                window.togglePageMap();
            }
            if (typeof window.openEarthMapView === "function") {
                window.openEarthMapView();
            } else if (typeof showEarth === "function") {
                showEarth("show");
            }
        }
        updateFilterMenuState();
        refreshFilterToggleIcon();
        requestAnimationFrame(() => {
            window.scrollTo(0, scrollTop);
        });
        event.stopPropagation();
    });
    $(document).on("click", "#filterFieldMenuCloseApps", function(event) {
        $("#filterFieldMenu").hide();
        goHash({"appview":""});
        refreshFilterToggleIcon();
        event.stopPropagation();
    });

    $(document).on("click", function(event) {
        if (!$(event.target).closest("#filterFieldMenu, #filterFieldToggleHolder").length) {
            $("#filterFieldMenu").hide();
            refreshFilterToggleIcon();
        }
    });

    function getWidgetSectionElement(sectionId) {
        if (!sectionId) {
            return $();
        }
        if (sectionId === "sectors") {
            if ($("#sectors").length) {
                return $("#sectors");
            }
            return $("#sector");
        }
        return $("#" + sectionId);
    }

    function widgetSectionIsHidden(sectionId) {
        const target = getWidgetSectionElement(sectionId);
        if (!target.length) {
            return false;
        }
        return !target.is(":visible");
    }

    function updateWidgetMenuState() {
        if (!$("#widgetList").length) {
            return;
        }
        let anyHidden = false;
        $("#widgetList .menuToggleItem[data-section]").each(function() {
            const sectionId = $(this).data("section");
            const isHidden = widgetSectionIsHidden(sectionId);
            $(this).toggleClass("is-active", !isHidden);
            if (isHidden) {
                anyHidden = true;
            }
        });
        $("#widgetListShowAll").toggle(anyHidden);
    }

    $(document).on("click", "#widgetToggleHolder", function(event) {
        $("#widgetList").toggle();
        updateWidgetMenuState();
        event.stopPropagation();
    });

    $(document).on("click", "#widgetList .menuToggleItem", function(event) {
        const action = $(this).data("action");
        const sectionId = $(this).data("section");
        if (action === "show-all") {
            $("#widgetList .menuToggleItem[data-section]").each(function() {
                const targetSection = $(this).data("section");
                const target = getWidgetSectionElement(targetSection);
                if (target.length) {
                    target.show();
                }
            });
            updateWidgetMenuState();
            $("#widgetList").hide();
            event.stopPropagation();
            return;
        }
        if (!sectionId) {
            return;
        }
        const target = getWidgetSectionElement(sectionId);
        if (target.length) {
            if (target.is(":visible")) {
                target.hide();
            } else {
                target.show();
            }
        }
        updateWidgetMenuState();
        $("#widgetList").hide();
        event.stopPropagation();
    });

    $(document).on("click", function(event) {
        if (!$(event.target).closest("#widgetList, #widgetToggleHolder").length) {
            $("#widgetList").hide();
        }
    });

    document.addEventListener('hashChangeEvent', function () {
        updateWidgetMenuState();
    });
    if (typeof waitForElm === "function") {
        waitForElm('#widgetToggleIcon').then(() => {
            updateWidgetMenuState();
        });
    }

    document.addEventListener('hashChangeEvent', function () {
        updateFilterMenuState();
        refreshFilterToggleIcon();
    });
    waitForElm('#filterFieldToggleIcon').then(() => {
        updateFilterMenuState();
        refreshFilterToggleIcon();
    });

    waitForElm('#geoview_statelist').then((elm) => {
        if ($("#state_select_holder").length) {
            $("#state_select_holder").appendTo("#geoview_statelist").show();
        }

        // Build state quick-list below the dropdown
        waitForElm('#state_select').then(() => {
            if (document.getElementById('state_quick_list')) return;

            if (!document.getElementById('state-quick-list-css')) {
                const style = document.createElement('style');
                style.id = 'state-quick-list-css';
                style.textContent = [
                    '#state_select_holder #state_select { display: none; }',
                    '#state_quick_list {',
                    '  clear: both;', // Below the floated #state_select_holder (#usregion_holder and #state_select)
                    '  margin-top: 4px;',
                    '  max-height: 350px;',
                    '  overflow-y: scroll;',
                    '  min-width: 200px;',
                    '}',
                    '#state_quick_list .state-list-item, #country_quick_list .state-list-item {',
                    '  padding: 7px 16px;',
                    '  cursor: pointer;',
                    '  color: #1A1A1A;',
                    '  border-bottom: 1px solid var(--border-light, #E5E7EB);',
                    '  transition: background 0.12s;',
                    '  font-size: 14px;',
                    '  line-height: 1.4;',
                    '  margin-right: 10px;',
                    '}',
                    '#state_quick_list .state-list-item:first-child, #country_quick_list .state-list-item:first-child {',
                    '  border-top: 1px solid var(--border-light, #E5E7EB);',
                    '}',
                    '#state_quick_list .state-list-item:hover, #country_quick_list .state-list-item:hover {',
                    '  background: rgba(0,0,0,0.07);',
                    '}',
                    '#state_quick_list .state-list-item.active, #country_quick_list .state-list-item.active {',
                    '  font-weight: 600;',
                    '}',
                    '.dark #state_quick_list {',
                    '  background: var(--bg-primary, #222);',
                    '}',
                    '.dark #state_quick_list .state-list-item, .dark #country_quick_list .state-list-item {',
                    '  color: #eee;',
                    '  border-bottom-color: #444;',
                    '}',
                    '.dark #state_quick_list .state-list-item:first-child, .dark #country_quick_list .state-list-item:first-child {',
                    '  border-top-color: #444;',
                    '}',
                    '.dark #state_quick_list .state-list-item:hover, .dark #country_quick_list .state-list-item:hover {',
                    '  background: rgba(255,255,255,0.1);',
                    '}',
                    // About twice the usual scroll bar thickness (Chrome, Safari, Edge)
                    '#state_quick_list::-webkit-scrollbar {',
                    '  width: 20px;',
                    '}',
                    '#state_quick_list::-webkit-scrollbar-track {',
                    '  background: #f1f1f1;',
                    '}',
                    '#state_quick_list::-webkit-scrollbar-thumb {',
                    '  background: #bbb;',
                    '  border-radius: 7px; /* 3px on the visible handle, inside the 4px border */',
                    '  border: 4px solid #f1f1f1;',
                    '}',
                    '#state_quick_list::-webkit-scrollbar-thumb:hover {',
                    '  background: #999;',
                    '}',
                    '.dark #state_quick_list::-webkit-scrollbar-track {',
                    '  background: #2a2a2a;',
                    '}',
                    '.dark #state_quick_list::-webkit-scrollbar-thumb {',
                    '  background: #666;',
                    '  border-color: #2a2a2a;',
                    '}',
                    '.dark #state_quick_list::-webkit-scrollbar-thumb:hover {',
                    '  background: #888;',
                    '}'
                ].join('\n');
                document.head.appendChild(style);
            }

            const list = document.createElement('div');
            list.id = 'state_quick_list';

            document.querySelectorAll('#state_select option').forEach(function(opt) {
                if (!opt.value) return;
                if (opt.style.display === 'none') return;
                const item = document.createElement('div');
                item.className = 'state-list-item';
                item.dataset.value = opt.value;
                item.dataset.usregion = (opt.getAttribute('usregion') || '').replace(/\s/g, ''); // For filterStateQuickList
                item.textContent = opt.text;
                item.setAttribute('role', 'option');
                item.setAttribute('tabindex', '0');
                item.addEventListener('click', function() {
                    const sel = document.getElementById('state_select');
                    sel.value = this.dataset.value;
                    stateQuickListClick = true; // #state_select may reside in the hero
                    $(sel).trigger('change');
                    stateQuickListClick = false;
                });
                item.addEventListener('keydown', function(e) {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.click(); }
                });
                list.appendChild(item);
            });

            elm.appendChild(list);
            filterStateQuickList();

            function syncActiveState() {
                const val = (document.getElementById('state_select') || {}).value || '';
                document.querySelectorAll('#state_quick_list .state-list-item').forEach(function(el) {
                    el.classList.toggle('active', el.dataset.value === val);
                });
            }

            $(document).on('change', '#state_select', syncActiveState);
            document.addEventListener('hashChangeEvent', syncActiveState);
            document.addEventListener('hashChangeEvent', function() { filterStateQuickList(); });
        });
    });

    // Countries a page lists beside the "Countries" option, in place of the state list, as the state list sits
    // beside "United States". The page sets window.geoviewCountries to two-letter codes before localsite loads its
    // menus, or calls setGeoviewCountries(codes) after, e.g. the countries with Exiobase data on profile/footprint.
    // Names from loadCountryNames() in localsite.js. Choosing one sets geoview=countries and country= in the hash.
    // Uses #state_quick_list's item styles.
    window.setGeoviewCountries = function(codes) {
        window.geoviewCountries = codes;
        if (document.getElementById('geoview_statelist')) buildGeoviewCountryList(document.getElementById('geoview_statelist'));
    };
    waitForElm('#geoview_statelist').then(buildGeoviewCountryList);
    function buildGeoviewCountryList(stateList) {
        const codes = Array.isArray(window.geoviewCountries) ? window.geoviewCountries : [];
        if (!codes.length || document.getElementById('geoview_countrylist') || typeof loadCountryNames !== 'function') return;
        loadCountryNames().then(names => {
            if (document.getElementById('geoview_countrylist')) return;
            const holder = document.createElement('div');
            holder.id = 'geoview_countrylist';
            holder.style.display = 'none';
            holder.innerHTML = '<b style="line-height:normal;display:block">Countries</b>';
            const list = document.createElement('div');
            list.id = 'country_quick_list';
            list.setAttribute('role', 'listbox');
            list.setAttribute('aria-label', 'Countries');
            codes.map(code => ({ code: String(code).toUpperCase(), name: names.get(String(code).toUpperCase()) || code }))
                .sort((a, b) => a.name.localeCompare(b.name))
                .forEach(({ code, name }) => {
                    const item = document.createElement('div');
                    item.className = 'state-list-item';
                    item.dataset.value = code;
                    item.textContent = name;
                    item.setAttribute('role', 'option');
                    item.setAttribute('tabindex', '0');
                    item.addEventListener('click', function(event) {
                        hiddenhash.state = "";
                        goHash({"geoview": "countries", "country": code, "state": ""});
                        closeGeoviewList();
                        event.stopPropagation();
                    });
                    item.addEventListener('keydown', function(e) {
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.click(); }
                    });
                    list.appendChild(item);
                });
            holder.appendChild(list);
            stateList.after(holder);
            syncGeoviewCountry();
            showGeoviewSideList(getGeoviewOptions().filter(".focused, .selected").first().data("value"));
            document.addEventListener('hashChangeEvent', syncGeoviewCountry);
        }).catch(error => console.warn('Geoview countries: ' + error.message));
    }
    // Marks the hash's first country in the list beside "Countries"
    function syncGeoviewCountry() {
        const country = String(getHash().country || "").split(",")[0].toUpperCase();
        document.querySelectorAll('#country_quick_list .state-list-item').forEach(function(el) {
            el.classList.toggle('active', el.dataset.value === country);
        });
    }
    // Beside the geoview options: the country list for "Countries" (when the page has one), else the state list
    function showGeoviewSideList(value) {
        const countries = document.getElementById('geoview_countrylist');
        if (!countries) return;
        const showCountries = value === "countries";
        countries.style.display = showCountries ? "" : "none";
        $("#geoview_statelist").toggle(!showCountries);
    }
    $(document).on("mouseenter", "#geoview_select_list .geoviewSelectOption", function() {
        showGeoviewSideList($(this).data("value"));
    });

    // Move state select to relocatedStateMenu if it exists
    if ($("#relocatedStateMenu").length) {
        waitForElm('#state_select').then((elm) => {
            $("#state_select").appendTo("#relocatedStateMenu").show();
            placeUsRegionSelect();
            $("#relocatedStateMenu").parent().show();
        });
    }

    // Watch for state_select_holder visibility and move state_select between locations
    waitForElm('#state_select_holder').then((holderElm) => {
        function checkAndMove() {
            const holderVisible = $("#state_select_holder").is(':visible');
            const stateSelectParent = $("#state_select").closest('#state_select_holder, #relocatedStateMenu').attr('id'); // Its parent is #usregion_holder

            if (holderVisible && stateSelectParent !== 'state_select_holder') {
                // Move to holder and hide relocatedStateMenu parent
                $("#state_select").appendTo("#state_select_holder");
                placeUsRegionSelect();
                if ($("#relocatedStateMenu").length) {
                    $("#relocatedStateMenu").parent().hide();
                }
            } else if (!holderVisible && $("#relocatedStateMenu").length && stateSelectParent !== 'relocatedStateMenu') {
                // Move to relocatedStateMenu and show its parent
                $("#state_select").appendTo("#relocatedStateMenu").show();
                placeUsRegionSelect();
                $("#relocatedStateMenu").parent().show();
            }
        }

        // Initial check
        checkAndMove();

        // Watch for visibility changes
        const stateSelectObserver = new MutationObserver(checkAndMove);

        // Observe the holder and its parent containers
        stateSelectObserver.observe(holderElm, {
            attributes: true,
            attributeFilter: ['style', 'class']
        });

        // Also observe parent elements for visibility changes
        let parent = holderElm.parentElement;
        while (parent && parent !== document.body) {
            stateSelectObserver.observe(parent, {
                attributes: true,
                attributeFilter: ['style', 'class']
            });
            parent = parent.parentElement;
        }
    });

    $(document).on("change", "#selectScope", function(event) {
        goHash({"scope":this.value});
    });
    //$('.selected_state').on('change', function() {
    $(document).on("change", ".selected_state", function(event) {
        $("#state_select").val(this.getAttribute("id"));
        goHash({'name':'','state':this.getAttribute("id")}); // triggers renderGeomapShapes("geomap", hash); // County select map
    });
    $(document).on("change", "#region_select", function(event) {
        regionSelect(this)
    });

    /*
    <li><a onClick="goHash({
    'regiontitle':'West+Central+Georgia',
    'geo':'US13045,US13077,US13143,US13145,US13149,US13199,US13223,US13233,US13263,US13285,US01111,US01017', 
    'lat':'33.0362',
    'lon':'-85.0322'
    }); $('.fieldSelector').hide(); return false;" href="#regiontitle=West+Central+Georgia&geo=US13045,US13077,US13143,US13145,US13149,US13199,US13223,US13233,US13263,US13285,US01111,US01017">West&nbsp;Central</a></li>
    <!-- Smaller region: US13077,US13145,US13149,US13199,US13263,US13285 -->

    <li><a onClick="goHash({
    'regiontitle':'Central+Georgia',
    'geo':'US13023,US13043,US13091,US13109,US13167,US13175,US13209,US13267,US13271,US13279,US13283,US13309,US13315,US13107,US13235', 
    'lat':'33.0362',
    'lon':'-85.0322'
    }); $('.fieldSelector').hide(); return false;" href="#regiontitle=Central+Georgia&geo=US13023,US13043,US13091,US13109,US13167,US13175,US13209,US13267,US13271,US13279,US13283,US13309,US13315,US13107,US13235">Central</a></li>

    <li><a onClick="goHash({
    'regiontitle':'Southeast+Coastal+Georgia',
    'geo':'US13001,US13005,US13127,US13161,US13229,US13305', 
    'lat':'31.1891',
    'lon':'-81.4979'
    }); $('.fieldSelector').hide(); return false;" href="#regiontitle=Southeast+Coastal+Georgia&geo=US13001,US13005,US13127,US13161,US13229,US13305&lat=31.1891&lon=-81.4980">Southeast Coastal</a></li>
    */
    
    $(document).click(function(event) { // Hide open menus
        console.log("document click -  Hide open menus (not active)")
        if ( !$(event.target).closest( "#goSearch" ).length ) {
            // BUGBUG - Reactivate after omitting clicks within location selects
            //$(".fieldSelector").hide(); // Avoid since this occurs when typing text in search field.
        }
        $('#keywordFields').hide();
        $('#topPanel').hide();
    });
    $(document).on("click", "body", function(event) {
        // Might revise this to hide right

        /*
        if ($("#main-nav").is(":visible") && window.innerWidth < 1200) { 
            $("#main-nav").hide();
            $("#showNavColumn").show();$("#showSideFromBar").hide();
            $("#sideIcons").show();
            //////$('body').removeClass('bodyLeftMargin');
            //////$('body').removeClass('bodyLeftMarginList');
            //////$('body').removeClass('bodyLeftMarginFull');
            //////$('body').removeClass('bodyLeftMarginNone'); // For DS side over hero
            if (!$('body').hasClass('bodyRightMargin')) {
                $('body').removeClass('mobileView');
            }
            $('#listcolumn').addClass('listcolumnOnly');
        }
        */
    });

    function regionSelect(selectMenu) {
        if(location.host.indexOf('localhost') >= 0) {
            //alert("localhost: #region_select change")
        }
        let hash = getHash();
        //alert($(selectMenu).attr("geo"))
        //goHash({'regiontitle':selectMenu.value,'lat':selectMenu.options[selectMenu.selectedIndex].getAttribute('lat'),'lon':selectMenu.options[selectMenu.selectedIndex].getAttribute('lon'),'geo':selectMenu.options[selectMenu.selectedIndex].getAttribute('geo')});
        //hiddenhash.geo = selectMenu.options[selectMenu.selectedIndex].getAttribute('geo');
        //console.log("hiddenhash.geo " + hiddenhash.geo);
        delete hash.geo;
        delete param.geo;
        /*
        try {
            delete params.geo; // Used by old naics.js
        } catch(e) {
            console.log("Remove params.geo after upgrading naics.js " + e);
        }
        */

        //params.geo = hiddenhash.geo; // Used by naics.js
        local_app.latitude = selectMenu.options[selectMenu.selectedIndex].getAttribute('lat');
        local_app.longitude = selectMenu.options[selectMenu.selectedIndex].getAttribute('lon');

        // Infinite loop - locks up the browser
        // BUGBUG: Map quickly gets progressively darker
        console.log("regionSelect() goHash was previously disabled due to possible map update loop.")
        //goHash({'state':hash.state, 'regiontitle':selectMenu.value,'geo':''});
        
        // Try this instead
        updateHash({'regiontitle':selectMenu.value,'geo':''});
    }
    function hideNonListPanels() {
        goHash({"geoview":""});
        $(".fieldSelector").hide(); // Avoid since this occurs when typing text in search field.
        $('#topPanel').hide();
        $("#introText").hide();
        $("#mapPanel").hide(); $("#filterClickLocation").removeClass("filterClickActive");
        if(location.host.indexOf('localhost') >= 0) {
            $('#mapButton').show();
        }
    }
    $(document).on("click", "#goSearch", function(event) {
        console.log("goSearch")
        let hash = getHash();
        let searchQuery = $('#keywordsTB').val();
        console.log("Search for " + searchQuery);
        let search = $('.selected_col:checked').map(function() {return this.id;}).get().join(',');
        // TODO: set search to empty array if all search boxes are checked.
        if(!hash.show && location.href.indexOf('/localsite/info/') < 0) {
            updateHash({"q":searchQuery,"geoview":""}); // Keeps the search term for the info page
            window.location = localsitePath("info/") + location.hash;
            return;
        }
        goHash({"q":searchQuery,"search":search,"geoview":""}); // triggers hash change event.
        //event.stopPropagation(); // Avoid so search checkboxes are hidden.
    });

    $(document).on("click", "#keywordsTB", function(event) {
        closeGeoviewList();
        if ($("#keywordFields").is(':visible')) {
            $("#keywordFields").hide();
        } else {
            $("#filterLocations").hide();
            if (!$("#selected_col_checkboxes").is(':empty')) {
             $("#keywordFields").show();
            }
        }
        event.stopPropagation();
    });
    $("#findWhat, #productCodeHolder").click(function() { /* Stop drilldown */
        event.stopPropagation();
    });
    $("#hideCatPanel").click(function() {
        $("#mainCats").hide();
        //$("#hideCatPanel").hide();
        $("#showCatPanel").show();
        event.stopPropagation();
    });
    $("#showCatPanel").click(function() {
        $("#showCatPanel").hide();
        $("#mainCats").show();
        event.stopPropagation();
    });
    $("#hideBotPanel").click(function() {
        $("#botPanel").hide();
        event.stopPropagation();
    });
    $("#hideTopPanel").click(function() {
        $("#topPanel").hide();
    });
    $("#hideMapPanel").click(function() {
        $("#mapPanel").hide();
        $("#mapButton").show();
        event.stopPropagation();
    });

    
    $(".showLocMenu").click(function() {
        $(".locMenu").show();
    });
    $("#hideSidemap").click(function() {
        $("#sidemapCard").hide();
        $("#detaillist > .detail").css("border","none");
    });

    function clearFields() {
        $(".eWidget").show();
        hideNonListPanels();
        //$('#industryCatList > div').removeClass('catListSelected');
        $("#keywordsTB").val("");
        $("#catSearch").val("");
        $("#productCodes").val("");
        $("#productCatTitle").html("");
        $("#eTable_alert").hide();
        $("#mainframe").hide();
        $("#filterClickLocation").removeClass("filterClickActive");
        $(".output_table input").prop('checked',false); // geo counties
        $("input[name='hs']").prop('checked',false);
        $("input[name='in']").prop('checked',true);
    }
    clearButtonClick = function () { // Allow return false to be passed back.
        clearFields();
        clearHash("cat,search,q,geo,name"); // Avoids triggering hash change
        //dataObject.geos = null; // Loaded when geo is in hash on init, to avoid time to place hidden checkboxes.
        //history.pushState("", document.title, window.location.pathname);
        //loadHtmlTable(true); // New list

        let hash = getHash();
        goHash(hash); // Now trigger the hash change
        return false; // Deactivates a href
    }
    $("#clearButton").click(function() {
        clearButtonClick();
    });
    $("#botGo").click(function() {
        alert("Chat Bot under development.");
    });
    
    $('showMap').click(function () {

    });
    $('#toggleList').click(function () {
        if ($('#mainList').css('display') != 'none') {
            $('#dataGrid').show();
            $('#mainList').hide();
        } else {
            $('#mainList').show();
            $('#dataGrid').hide();
        }
        //event.stopPropagation();
    });

    //DELETE
    //function replaceAll(str, find, replace) {
    //    return str.replace(new RegExp(escapeRegExp(find), 'g'), replace);
    //}
//});
} // end if (typeof $ !== 'undefined')

function readCsvData(_data, columnsNum, valueCol) {
  if (typeof columnsNum !== "undefined") {
    _data.forEach( function (row) {
      //row = removeWhiteSpaces(row);
      convertToNumber(row, columnsNum);
    });
  }
  console.log(_data);
  return _data;
}
function convertToNumber(d, _columnsNum) {
  for (var perm in d) {
    if (_columnsNum.indexOf(perm) > -1)
      if (Object.prototype.hasOwnProperty.call(d, perm)) {
        d[perm] = +d[perm];
      }
    }  
  return d;
} 
function getScale(data, scaleType, valueCol) {
  // Also see: http://d3indepth.com/scales/
  var scale;
  if (scaleType === "scaleThreshold") {
    var min = d3.min(data, function(d) { return d[valueCol]; });
    var max = d3.max(data, function(d) { return d[valueCol]; });
    var d = (max-min)/7;
    scale = d3.scaleThreshold()
      .domain([min+1*d,min+2*d,min+3*d,min+4*d,min+5*d,min+6*d])
      .range(['#ffffe0','#ffd59b','#ffa474','#f47461','#db4551','#b81b34','#8b0000']);
  } else if (scaleType === "scaleQuantize") {
    scale = d3.scaleQuantize()
      .domain(d3.extent(data, function(d) { return d[valueCol]; }))
      .range(['#ffffe0','#ffd59b','#ffa474','#f47461','#db4551','#b81b34','#8b0000']);
  } else if (scaleType === "scaleQuantile") {
    scale = d3.scaleQuantile()
      .domain(data.map(function(d) { return d[valueCol]; }).sort(function(a, b){return a-b}))
      .range(['#ffffe0','#ffd59b','#ffa474','#f47461','#db4551','#b81b34','#8b0000']);            
  } else if (scaleType === "scaleOrdinal") {
    scale = d3.scaleOrdinal()
      //.domain(data.map(function(d) { return d[valueCol]; }))
      .domain(data.map(function(d) { return d[valueCol]; }).sort(function(a, b){return a-b}))
      .range(d3.schemePaired);
  }
  return scale;
}

function productList(startRange, endRange, text) {
    // Displays Harmonized System (HS) subcategories
    // To Do: Lazyload file when initially requested - when #catSearch is clicked.

    // BUGBUG - called twice, sometimes without catArray.
    //alert("catArray.length " + catArray.length)

    if (!$("#productCodes").length) {
        return;
    }
    $("#productSubcats").html("");
    $("#productCatTitle").html("");
    console.log("productList " + startRange + ' to ' + endRange + " " + text);
    $("#subcatHeader").html(text);

    console.log("pcodes: " + $("#productCodes").val())
    var productcodes = $("#productCodes").val().replace(";",",");
    var productcode_array = productcodes.split(/\s*,\s*/); // Removes space when splitting on comma
    //alert("productcode_array " + productcode_array[0].length);

    if (catArray.length > 0) {
        $("#catRowCount").html(catArray.length);
        $("#botWelcome").show();
    }
    //console.log("catArray " + catArray)
    var checkProductBox;
    catArray.forEach(function(entry) {
        checkProductBox = false;
        for(var i = 0; i < productcode_array.length; i++) {
            if (productcode_array[i].length > 0) {
                if (isInt(productcode_array[i])) { // Int
                        // Reduce to four digits
                        productcode_truncated = productcode_array[i].substring(0,4);
                        //console.log("Does " + entry[0] + " start with " + productcode_truncated);

                        if (entry[0].startsWith(productcode_truncated)) { // If columns values start with search values.
                            $("#productCatTitle").append(entry[0] + " - " + entry[1] + "<br>");
                            checkProductBox = true;
                            // To activate on list of HS types is displayed.
                            $("#catSearchHolder").removeClass("localonly");
                        } else {
                            //console.log("Not Found");
                        }
                    
                } else {
                    console.log("Alert: productcode " + productcode_array[i] + " not integer.")
                    //productMatchFound++;
                }
            }
        }

        if (entry[0] > (startRange*100) && entry[0] < (endRange*100+99)) {
            //console.log(entry[0]);
            var ischecked = "";
            if (checkProductBox) {
                ischecked = "checked";
            }
            $("#productSubcats").append( "<div><div><input name='hs' type='checkbox' " + ischecked + " value='" + entry[0] + "'> " + entry[0] + "</div><div>" + entry[1] + "</div></div>" );
        }
    });
    if ($(window).width() < 600) {
        //$('#mainCats').hide();
    }
    
    $('#productSubcats > div').click(function () {
        $(this).find('input[type=checkbox]').prop("checked", !$(this).find('input[type=checkbox]').prop("checked")); // toggle
        let hsCodes = $('#productSubcats input:checked').map(function() {return this.value;}).get().join(','); // Note use of value instead of id.
        updateHash({"hs":hsCodes});
        event.stopPropagation();
    });

    //$('#productSubcats > div:first-child').click(function () {
    //  $('#mainCats').show();
    //  $('.backArrow').hide();
    //    event.stopPropagation();
    //});
}
function renderGeomapShapes(whichmap, hash, geoview, attempts) {
  console.log("renderGeomapShapes() state: " + hash.state + " attempts: " + attempts);
  // local_app.topojson_root() + 
  loadScript(local_app.localsite_root() + 'js/topojson-client.min.js', function(results) {
    renderMapShapeAfterPromise(whichmap, hash, attempts);
  });
}

function getStateAbbreviation(stateID) {
  const stateIDs = localObject.us_stateIDs;
  for (const [abbreviation, id] of Object.entries(stateIDs)) {
    if (id.toString() === stateID.toString()) {
      return abbreviation;
    }
  }
  return null; // Return null if no match is found
}

// A state saved in the browser (localStorage.state, two letters), used as the default state when the hash has none
function getCachedState() {
    try {
        const state = String(localStorage.getItem("state") || "").trim().toUpperCase();
        return /^[A-Z]{2}$/.test(state) ? state : "";
    } catch (e) {
        return "";
    }
}

//var geojsonLayer; // Hold the prior letter. We can use an array or object instead.
var geoOverlays = {};
function renderMapShapeAfterPromise(whichmap, hash, geoview, attempts) {
  // Called for each state in URL hash. Arrives as hash.state with one state each time.
  let stateAbbr = "";
  //alert("hash.state " + hash.state);
  if (hash.state) {
              hash.state = hash.state.split(",").filter(s => s.length === 2).join(","); // Remove if not 2-char, including state=all
        stateAbbr = hash.state.split(",")[0].toUpperCase();
  }
  if (stateAbbr == "DC") {
    console.log("TOPOJSON IS NOT AVAILABLE FOR DC");
    return
  }

 includeCSS3(theroot + 'css/leaflet.css',theroot);
  loadScript(theroot + 'js/leaflet.js', function(results) {

    waitForVariable('L', function() { // Wait for Leaflet

    // Occurs twice in page
    let modelsite = getModelsite(); // Includes a #site= in the URL (getHashsite, localsite.js)

    // Without a state in the hash, only a state saved in the browser is the default (not the site, e.g. model.georgia)
    if (!stateAbbr) {
        stateAbbr = getCachedState();
    }

    // In addition, the state could also be derived from the county geo value(s).
    var stateCount = typeof hash.state !== "undefined" ? hash.state.split(",").length : 0;
    if (stateCount > 1 && hash.geoview != "country") {
      console.log("Call renderMapShapeAfterPromise for each state in " + hash.state);
      let reversedStr = hash.state.split(",").reverse().join(",");
      console.log("TO DO: Figure out why ony last state is retained on map")
      reversedStr.split(",").forEach(function(state) { // Loop through each state
        hashclone = $.extend(true, [], hash); // Clone/copy object without entanglement
        hashclone.state = state.toUpperCase(); // One state at a time
        renderMapShapeAfterPromise(whichmap, hashclone, 0); // Using clone since hash could be modified mid-loop by another widget,
      });
      return;
    }
    console.log("renderMapShapeAfterPromise " + whichmap + " state: " + stateAbbr);

    if (stateAbbr == "GA") { // TO DO: Add regions for all states
      $(".regionFilter").show();
    } else {
      $(".regionFilter").hide();
    }
    $("#state_select").val(stateAbbr); // Used for lat lon fetch

    // local_app.topojson_root() + 
    loadScript(local_app.localsite_root() + 'js/topojson-client.min.js', function(results) {
    console.log("topoJsonReady loaded from " + local_app.topojson_root());
    //waitForVariable('topoJsonReady', function () {
    //console.log("topoJsonReady " + topoJsonReady);
    //window.topojson = require('topojson-client');
    //topojson = topojson-client;
    waitForElm('#' + whichmap).then((elm) => {

        if (hash.geoview == "earth") {
          $("#geoPicker").hide();
          return;
        }
        $("#geoPicker").show();
        $('#' + whichmap).show();
        if (!$("#" + whichmap).is(":visible")) {
          // Oddly, this is needed when using 3-keys to reload: Cmd-shift-R
          $("#filterLocations").show();$("#locationFilterHolder").show();$("#imagineBar").show(); 

          consoleLog("Caution: #" + whichmap + " not visible. May effect tile loading.");
          //return; // Prevents incomplete tiles
        }

        var req = new XMLHttpRequest();
        //const whichGeoRegion = hash.geomap;

        // Topo data source
        //https://github.com/deldersveld/topojson/tree/master/countries/us-states

        updateGeoFilter(hash.geo); // Checks and unchecks geo (counties) when backing up.

        // BUGBUG - Shouldn't need to fetch counties.json every time.

        // TOPO Files: https://github.com/modelearth/topojson/countries/us-states/AL-01-alabama-counties.json";

        // US:
        let stateIDs = {AL:1,AK:2,AZ:4,AR:5,CA:6,CO:8,CT:9,DE:10,FL:12,GA:13,HI:15,ID:16,IL:17,IN:18,IA:19,KS:20,KY:21,LA:22,ME:23,MD:24,MA:25,MI:26,MN:27,MS:28,MO:29,MT:30,NE:31,NV:32,NH:33,NJ:34,NM:35,NY:36,NC:37,ND:38,OH:39,OK:40,OR:41,PA:42,RI:44,SC:45,SD:46,TN:47,TX:48,UT:49,VT:50,VA:51,WA:53,WV:54,WI:55,WY:56,AS:60,GU:66,MP:69,PR:72,VI:78};
        let state2char = ('0'+stateIDs[stateAbbr]).slice(-2);
        //let stateNameLowercase = $("#state_select option:selected").text().toLowerCase();

        let map;
        // MAPS FROM TOPOJSON

        //alert($("#state_select option:selected").attr("stateid"));
        //alert($("#state_select option:selected").val()); // works

        // $("#state_select").find(":selected").text();

        //if(location.host.indexOf('localhost') >= 0) {
        //if (param.geo == "US01" || param.state == "AL") { // Bug, change to get state from string, also below.
        // https://github.com/modelearth/topojson/blob/master/countries/us-states/AL-01-alabama-counties.json

        //var url = local_app.custom_data_root() + '/counties/GA-13-georgia-counties.json';
        
        var lat = 32.69;
        var lon = -20; // -83.2;
        let zoom = 2;
        let theState = $("#state_select").find(":selected").val();

        var url;
        let topoObjName = "";
        var layerName = "Map Layer";

            let allowedStates = [];
            if (hash.state) {
                allowedStates = hash.state.split(",").map(function(state){
                    return state.trim().toUpperCase();
                }).filter(Boolean);
            } else if (theState) {
                allowedStates = [theState.toUpperCase()];
            }
            let missingStates = allowedStates.filter(function(stateAbbr){
                const stateID = localObject.us_stateIDs[stateAbbr];
                if (!stateID) {
                    return false;
                }
                const stateGeo = "US" + ('0' + stateID).slice(-2);
                return localObject.stateCountiesLoaded.indexOf(stateGeo) === -1;
            });

            if (hash.geoview == "zip") {
          layerName = "Zipcodes";
          if (stateAbbr) {
            url = local_app.web_root() + "/community-forecasting/map/zcta/states/" + getState(stateAbbr) + ".topo.json";
          } else {
            url = local_app.web_root() + "/community-forecasting/map/zip/topo/zips_us_topo.json";
          }
          topoObjName = "topoob.objects.data";
        }  else if (hash.geoview == "country") { // USA  && stateAbbr.length != 2
          layerName = "States";
          url = localsitePath("map/topo/states-10m.json"); // name parameter is full state name
          topoObjName = "topoob.objects.states";
        } else if (stateAbbr && stateAbbr.length <= 2 && hash.geoview != "countries") { // COUNTIES
          layerName = stateAbbr + " Counties";
          let stateNameLowercase = getStateNameFromID(stateAbbr).toLowerCase();
          let countyFileTerm = "-counties.json";
          let countyTopoTerm = "_county_20m";
          if (stateNameLowercase == "louisiana") {
            countyFileTerm = "-parishes.json";
            countyTopoTerm = "_parish_20m";
          }
          // Contains topo shape, plus STATEFP and COUNTYFP and GEOID (which combines both)
          url = local_app.topojson_root() + "/topojson/countries/us-states/" + stateAbbr + "-" + state2char + "-" + stateNameLowercase.replace(/\s+/g, '-') + countyFileTerm;
          topoObjName = "topoob.objects.cb_2015_" + stateNameLowercase.replace(/\s+/g, '_') + countyTopoTerm;

          //url = local_app.topojson_root_root() + "/topojson/countries/us-states/GA-13-georgia-counties.json";
        } else { // ALL COUNTRIES
          layerName = "Countries";
          url = local_app.topojson_root() + "/topojson/world-countries-sans-antarctica.json";
          topoObjName = "topoob.objects.countries1";
        }
        console.log("Loading topojson url: " + url);
        console.log("State parameter: " + (hash.state || 'undefined'));
        console.log("geoview parameter: " + (hash.geoview || 'undefined'));

        req.open('GET', url, true);
        req.onreadystatechange = handler;
        req.send();

        var topoob = {};
        var topodata = {};
        var neighbors = {};
        function handler(){

        if(req.readyState === XMLHttpRequest.DONE) {

            // Offline (onlinemode false), topojson_root() is "", so the shapes load from a local clone of the topojson repo.
            // Without that clone the server returns its HTML 404 page, so show a message in the map div instead.
            let mapDiv = document.getElementById(whichmap);
            let oldMessage = mapDiv && mapDiv.querySelector(".geomapMessage");
            if (oldMessage) oldMessage.remove();
            let topoText = req.responseText || "";
            let topoMissing = req.status !== 200 || topoText.trim().charAt(0) === "<";
            if (!topoMissing) {
                try {
                    topoob = JSON.parse(topoText);
                } catch (e) {
                    topoMissing = true;
                }
            }
            if (topoMissing) {
                let offlineTopo = url.indexOf("/topojson/") === 0;
                let message = offlineTopo
                    ? "You are currently in Offline Mode and " + url.substring(1) + " is not available locally. Clone ModelEarth/topojson into the webroot, or go online."
                    : "Map shapes could not be loaded (" + req.status + "): " + url;
                consoleLog(message);
                waitForElm('#logText').then((logText) => { // The Console Log, shown in offline mode
                    logText.textContent += message + "\n";
                });
                if (mapDiv) {
                    let messageDiv = document.createElement("div");
                    messageDiv.className = "geomapMessage";
                    // Its own font-size, since #datascape has font-size 0 (base.css). Placed 40px down, below the close-X and toggles, so they stay clickable.
                    messageDiv.style.cssText = "position:absolute; top:40px; left:0; right:0; z-index:1000; padding:16px 20px; font-size:15px; line-height:1.4; white-space:pre-line;";
                    if (offlineTopo) {
                        // Go Online: the same as choosing Online in Settings (#onlinemode), then the map loads its shapes from model.earth
                        let goOnline = document.createElement("button");
                        goOnline.type = "button";
                        goOnline.className = "btn btn-primary";
                        goOnline.style.cssText = "display:block; margin-bottom:12px; font-size:14px;";
                        goOnline.textContent = "Go Online";
                        goOnline.addEventListener("click", function() {
                            Cookies.set('onlinemode', 'true');
                            $("#onlinemode").val('true');
                            setOnlinemode('true');
                            messageDiv.remove();
                            let currentHash = getHash();
                            renderGeomapShapes(whichmap, currentHash, currentHash.geoview, 1);
                        });
                        messageDiv.appendChild(goOnline);
                    }
                    messageDiv.appendChild(document.createTextNode(message.replace(". Clone ", ".\n\nClone "))); // A blank line before the second sentence
                    mapDiv.appendChild(messageDiv);
                }
                return;
            }
            
            // Check if topojson library is loaded
            if (typeof topojson === 'undefined') {
                console.log('topojson library not loaded. Loading it now...');
                
                // Check if we're already in the process of loading topojson
                if (window.topojsonLoading) {
                    console.log('topojson already loading, waiting...');
                    setTimeout(function() {
                        handler(); // Retry the entire handler
                    }, 200);
                    return;
                }
                
                window.topojsonLoading = true;
                
                // Instead of fighting the existing script loading system, 
                // work with it by forcing a reload of the global object
                console.log('Forcing topojson global creation...');
                
                // Check if the script content is already loaded but global not created
                const existingScript = document.querySelector('script[src*="topojson"]');
                if (existingScript) {
                    
                    // Try to manually execute the UMD pattern
                    try {
                        // Create a new script element that forces global execution
                        const forceScript = document.createElement('script');
                        forceScript.textContent = `
                            // Force topojson global creation
                            if (typeof window.topojson === 'undefined') {
                                // Load and execute the topojson script content directly
                                var script = document.createElement('script');
                                script.src = local_app.localsite_root() + 'js/topojson-client310.min.js';
                                script.onload = function() {
                                    setTimeout(function() {
                                        if (typeof topojson !== 'undefined' && topojson.feature) {
                                            console.log('topojson global successfully created');
                                            window.topojsonLoading = false;
                                            // Trigger the continuation
                                            window.dispatchEvent(new CustomEvent('topojsonReady'));
                                        }
                                    }, 50);
                                };
                                document.head.appendChild(script);
                            }
                        `;
                        document.head.appendChild(forceScript);
                        
                        // Listen for the ready event
                        window.addEventListener('topojsonReady', function() {
                            if (typeof topojson !== 'undefined' && topojson.feature) {
                                topodata = topojson.feature(topoob, eval(topoObjName));
                                continueHandler();
                            }
                        }, { once: true });
                        
                        // Also set a timeout fallback
                        setTimeout(function() {
                            if (typeof topojson !== 'undefined' && topojson.feature) {
                                console.log('topojson available via timeout fallback');
                                window.topojsonLoading = false;
                                topodata = topojson.feature(topoob, eval(topoObjName));
                                continueHandler();
                            } else {
                                console.error('topojson still not available after force loading');
                                window.topojsonLoading = false;
                            }
                        }, 300);
                        
                    } catch (e) {
                        console.error('Failed to force topojson loading:', e);
                        window.topojsonLoading = false;
                    }
                } else {
                    // No existing script, load it fresh
                    const script = document.createElement('script');
                    script.src = local_app.localsite_root() + 'js/topojson-client310.min.js';
                    script.onload = function() {
                        setTimeout(function() {
                            if (typeof topojson !== 'undefined' && topojson.feature) {
                                console.log('topojson library loaded successfully');
                                window.topojsonLoading = false;
                                topodata = topojson.feature(topoob, eval(topoObjName));
                                continueHandler();
                            }
                        }, 100);
                    };
                    document.head.appendChild(script);
                }
                return;
            }
            
            topodata = topojson.feature(topoob, eval(topoObjName));
            continueHandler();
        }
        }
        
        function continueHandler() {
            //console.log("topodata")
            //console.log(topodata)
              
              
              if (hash.geoview == "earth" && theState == "") {
                zoom = 2
                lat = "25"
                lon = "0"
              } else if (hash.geoview == "country") {
                zoom = 4
                lat = "39.5"
                lon = "-96"
              } else if (hash.geoview == "countries") {
                zoom = 2
                lat = "25"
                lon = "0"
              } else if ($("#state_select").find(":selected").attr("lat")) {
                let kilometers_wide = $("#state_select").find(":selected").attr("km");
                zoom = zoomFromKm(kilometers_wide,theState);
                lat = $("#state_select").find(":selected").attr("lat");
                //alert("lat " + lat)
                lon = $("#state_select").find(":selected").attr("lon");
              }
              var mapCenter = [lat,lon];

              // Mapbox tiles need window.mapboxAccessToken, which isn't set, so Esri tiles (no key) are used for satellite and streets.
              var esriImageryAttr = '<a href="https://neighborhood.org">Neighborhood.org</a> | Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community';
              var satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: esriImageryAttr}),
                  streets = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
                      maxZoom: 19, attribution: '<a href="https://neighborhood.org">Neighborhood.org</a> | Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  });

              // Despite its name, OpenStreetMap_BlackAndWhite is CARTO's light_all (Positron) style built from OpenStreetMap data, not an openstreetmap.org tile.
              // CARTO when window.cartoApiKey works, otherwise Esri Light Gray Canvas plus its labels. See cartoOrEsri in localsite.js.
              var OpenStreetMap_BlackAndWhite = cartoOrEsri('light_all', ['World_Light_Gray_Base', 'World_Light_Gray_Reference']);

              //let dataParameters = {}; // Temp

              if (document.querySelector('#' + whichmap)) {
                //alert("Recall existing map: " + whichmap);
                map = document.querySelector('#' + whichmap)._leaflet_map; // Recall existing map
              }
              var container = L.DomUtil.get(map);
              //if (container == null || map == undefined || map == null) { // Does not work

                // Don't add, breaks /info
                // && $('#' + whichmap).html()
                //if ($('#' + whichmap) && $('#' + whichmap).html().length == 0) { // Note: Avoid putting loading icon within map div.
                      //alert("set " + whichmap)

                 //var container = L.DomUtil.get(map);
                 //alert(container)
                 if (container == null) { // Initialize map
                    //alert("container null")
                    // Line above does not work, so we remove map:

                    var basemaps1 = {
                  // OpenStreetMap_BlackAndWhite:
                  // CARTO light_all (place names built in) when window.cartoApiKey works, otherwise Esri Light Gray Canvas plus its labels.
                  'Grayscale' : cartoOrEsri('light_all', ['World_Light_Gray_Base', 'World_Light_Gray_Reference'], {attributionPrefix: '<a href="https://neighborhood.org">Neighborhood.org</a> | '}),
                  // OpenStreetMap
                  'Street Map' : L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                      zIndex: MAP_BACKGROUND_ZINDEX,
                      maxZoom: 19, attribution: '<a href="https://neighborhood.org">Neighborhood.org</a> | <a href="http://openstreetmap.org">OpenStreetMap</a> | <a href="https://creativecommons.org/licenses/by-sa/2.0/">CC-BY-SA</a>',
                  }),
                  'Satellite' : L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, zIndex: MAP_BACKGROUND_ZINDEX, attribution: esriImageryAttr}),
                  ...darkBasemaps('<a href="https://neighborhood.org">Neighborhood.org</a> | '), // Dark Mode and Darker Mode, see localsite.js
                }


                container = L.DomUtil.get(whichmap);
                if(container != null) {
                  container._leaflet_id = null; // Prevents error: Map container is already initialized.
                }

                // Try commenting this out
                /*
                try { // Traps the first to avoid error when changing from US to state, or adding state.
                  //map.off();
                  map.remove(); // removes the previous map element using Leaflet's library (instead of jquery's).


                } catch(e) {

                }        
                */
                if(!map) {
                  map = L.map(whichmap, {
                    center: new L.LatLng(lat,lon),
                    scrollWheelZoom: false,
                    zoom: zoom,
                    dragging: !L.Browser.mobile, 
                    tap: !L.Browser.mobile
                  });

                  //L.tileLayer('http://{s}.tile.osm.org/{z}/{x}/{y}.png', {
                  //    attribution: '&copy; <a href="http://osm.org/copyright">OpenStreetMap</a> contributors'
                  //}).addTo(map);
                }
                
                // Add
                geoOverlays[layerName] = L.geoJson(topodata, {style:styleShape, onEachFeature: onEachFeature}).addTo(map); // Called within addTo(map)
            
                layerControls[whichmap] = createLayersControl(basemaps1, geoOverlays, {position: 'bottomleft'}).addTo(map); // Push multple layers. Map style button (localsite.js)
                if (onlineApp) {
                    // Grayscale unless the viewer chose another. Remembered per map, and follows light/dark mode like map1 (see trackBasemap in localsite.js).
                    basemaps1[basemapForSitelook(basemaps1, 'localsiteBasemap_' + whichmap)].addTo(map);
                    trackBasemap(map, basemaps1, 'localsiteBasemap_' + whichmap);
                }
                trackLocalsiteMapTitles(map, layerControls[whichmap], false); // Map Titles checkbox (localsite.js)

            //} else if (geojsonLayer) { // INDICATES TOPO WAS ALREADY LOADED
            } else if (map.hasLayer(geoOverlays[layerName])) {

                // Add 
                  //geojsonLayer = L.geoJson(topodata, {style:styleShape, onEachFeature: onEachFeature}).addTo(map); // Called within addTo(map)
                
                  //map.removeLayer(geoOverlays[layerName]);

                  if (geoOverlays[layerName]) {
                    map.removeLayer(geoOverlays[layerName]); // Remove overlay but not checkbox.
                  }
                  //map.removeOverlay(geoOverlays[layerName]);

                  //layerControls[whichmap].addOverlay(geoOverlays[layerName], layerName); // Sorta works - use to add a duplicate check box
                  
                  //layerControls[whichmap].removeOverlay(layerName);
                  //layerControls[whichmap].removeOverlay(geoOverlays[layerName], layerName);

                  geoOverlays[layerName] = L.geoJson(topodata, {
                        style: styleShape, 
                        onEachFeature: onEachFeature
                  }).addTo(map);

                  /*
                  var geojsonLayer = L.geoJson(topodata, {
                        style: styleShape, 
                        onEachFeature: onEachFeature
                  }).addTo(map);
                  geoOverlays[layerName] = geojsonLayer;
                  */


                  //console.log("DISABLE REMOVE - Remove the prior topo layer")
                  //alert("Remove prior, has geojsonLayer")


                  /*
                  // Prevent drawing on top of 
              
                // Causes error in /map : leaflet.js:5 Uncaught TypeError: Cannot read property '_removePath' of undefined
                //if(map.hasLayer(geojsonLayer)) {
                
                  alert("HAS PRIOR LAYER, REMOVE")
                  //alert("Need to check if already exists: " + layerName);
                  // Need to use name of prior layer.
                  //map.removeLayer(geojsonLayer); // Prevents overlapping by removing the prior topo layer
                  ////map.geojsonLayer.clearLayers();

                  //alert(geoOverlays[layerName])
                  geoOverlays[layerName].remove(); // Prevent thick overlapping colors
                  //geoOverlays[layerName].clearLayers();
                  map.removeLayer(geoOverlays[layerName]);
                
                //map.geojsonLayer.clearLayers(); // Clear prior
                */

                map.setView(mapCenter,zoom);
              

            } else { // Add the new state

                geoOverlays[layerName] = L.geoJson(topodata, {
                    style: styleShape, 
                    onEachFeature: onEachFeature
                }).addTo(map);

                map.setView(mapCenter,zoom);
            }
            if (geomapChoroplethShown()) {
                showGeomapChoroplethLegend(whichmap); // Data sent before the shapes loaded
            }

            console.log("zoom: " + zoom + " mapCenter: ");
            console.log(mapCenter);

            if (!map) {
              console.log("WARNING - map not available from _leaflet_map")
            }

            var baseLayers = {
              "Grayscale": OpenStreetMap_BlackAndWhite,
              "Streets": streets,
              "Satellite": satellite
            };
            
              //dataParameters.forEach(function(ele) {
                //geoOverlays[ele.name] = ele.group; // Allows for use of dp.name with removeLayer and addLayer
                //console.log("Layer added: " + ele.name);
              //})

              //if(layerControls[whichmap] === false) { // First time, add new layer
                // Add the layers control to the map
              //  layerControl_CountyMap = L.control.layers(baseLayers, geoOverlays).addTo(map);
              //}

              if (typeof layerControls != "undefined") {
                console.log("layerControls is available to map.");

                // layerControls object is declared in map.js. Contains element for each map.
                if (layerControls[whichmap] != undefined) {
                  if (geoOverlays[stateAbbr + " Counties"]) {
                    // Reached on county click, but shapes are not removed.
                    //console.log("geoOverlays: ");
                    //console.log(geoOverlays);
                    
                    //resetHighlight(layerControls[whichmap].);
                    // No effect
                    //layerControls[whichmap].removeLayer(geoOverlays["Counties"]);

                    //geojsonLayer.remove();

                    // Might work a little

                    //alert("Remove the prior topo layer")
                    //map.removeLayer(geojsonLayer); // Remove the prior topo layer
                  }
                }

                // layerControls wasn't yet available in loading sequence.
                // Could require localsite/js/map.js load first, but top maps might not always be loaded.
                // Or only declare layerControls object if not yet declared.
                //alert("map.length " + map.length);
                if (map.length) { // was just map until {} added
                  //alert("map " + map);
                    if (1==2 && layerControls[whichmap] == undefined) { //NEW MAP
                      //TESTING
                      //alert("NEW MAP " + whichmap)

                      //geoOverlays = {
                      //  [layerName]: geojsonLayer
                      //};
                      //geoOverlays[layerName] = geojsonLayer;


                      //layerControls[whichmap] = L.control.layers(basemaps1, geoOverlays).addTo(map); // Push multple layers
                      //basemaps1["Grayscale"].addTo(map);



                      // layerControls[whichmap]
                  
                      /*
                      // create the master layer group
                      var masterLayerGroup = L.layerGroup().addTo(map);

                      // create layer groups
                      var aLayerGroup = L.layerGroup([
                        // create a bunch of layers
                      ]);

                      masterLayerGroup.addLayer(aLayerGroup);
                      */

                    //} else if (!geoOverlays[layerName]) {
                    } else if (!map.hasLayer(geoOverlays[layerName])) { // LAYER NOT ADDED YET

                      alert("hasLayer false - LAYER NOT ADDED YET");
                      // Error: Cannot read property 'on' of undefined
                      //layerControls[whichmap].addOverlay(layerGroup, dp.dataTitle); // Appends to existing layers
                      //alert("Existing " + whichmap + " has no overlay for: " + layerName)

                      

                      //if(map.hasLayer(geojsonLayer)) {
                        //alert("HAS LAYER")
                        //map.removeLayer(geojsonLayer); // Remove the prior topo layer - BUGBUG this hid the new layer.
                        ////map.geojsonLayer.clearLayers();
                      //}

                      //geoOverlays[layerName] = geojsonLayer; // Add element to existing geoOverlays object.

                      //geoOverlays[layerName] = stateAbbr + " Counties";

                      // Add dup
                      //layerControls[whichmap].addOverlay(geojsonLayer, stateAbbr + " Counties");


                      //layerControls[whichmap].addLayer(stateAbbr + " Counties");
                      //layerControls[whichmap].addOverlay(geojsonLayer, geoOverlays);

                      //layerControls[whichmap].addOverlay(basemaps1, geoOverlays); // Appends to existing layers
                      //layerControls[whichmap] = L.control.layers(basemaps1, geoOverlays).addTo(map); 
                    } else {
                        //alert("DELETE ALL OF THIS PART layer already exists2: " + layerName);
                        //geoOverlays[layerName].remove(); // Also above
                      
                        //map.removeLayer(geoOverlays[layerName]);
                        //layerControls[whichmap].removeOverlay(geoOverlays[layerName]);

                        console.log("getgeoOverlays");
                        console.log(layerControls[whichmap].getgeoOverlays());
                        if (location.host.indexOf('localhost') >= 0) {
                            alert("Local only layerString");
                            let layerString = "";
                            Object.keys(layerControls[whichmap].getgeoOverlays()).forEach(key => {
                              layerString += key;
                              if (layerControls[whichmap].getgeoOverlays()[key]) {
                                layerString += " - selected";
                              }
                              layerString += "<br>";
                            });

                            // Show map layers, to use later
                            //$("#layerStringDiv").remove();
                            //$("#locationFilterHolder").prepend("<div id='layerStringDiv' style='width:220px'>" + layerString + "<hr></div>");
                          
                        }
                    }
                }
            } // end layerControls

            // To add additional layers:
            //layerControls.addOverlay(layerGroup, dp.name); // Appends to existing layers


            /* Rollover effect */
            function highlightFeature(e){
              var layer = e.target;
              
              // Adds 3px border
              // Add blue by increasing fillOpacity
              // Avoiding toggling fillOpacity. Using just border so choropleth opacity is not modified.
              layer.setStyle({
                weight: 3,
                color: document.body.classList.contains('dark') ? '#fff' : '#665',
                dashArray: '',
                fillOpacityX: .7}
              )

              if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
                layer.bringToFront();
              }
              
              // Send text to side box
              info.update(layer.feature.properties, layer.feature);

            }
            // Rollout map shape (county)
            function resetHighlight(e){
              // Bug - Unselects recent colors, 
              // colors would need to reside in 
              //geoOverlays[layerName].resetStyle(e.target);

              // Alternative to restoring color
              // Bug - This deselects color
              var layer = e.target;
              // Choropleth shapes return to their own border, such as the outline around the top location
              const choroplethStyle = geomapChoroplethKey(layer.feature) !== null ? styleShape(layer.feature) : null;
              layer.setStyle({
                weight: choroplethStyle ? choroplethStyle.weight : 1,
                color: choroplethStyle ? choroplethStyle.color : 'rgb(51, 136, 255)',
                fillOpacityX: 0.05}
              )

              info.update(); // Used with either approach above.
            }

            function resetHighlightX(e){
                // Restores color prior to rollover
                /*
                if (geoOverlays[layerName]) {
                  //console.log("Rollout resetHighlight e.target ");
                  //console.log(e.target);
                  geoOverlays[layerName].resetStyle(e.target);
                  info.update();
                } else {
                    console.log("Found NO layerName: " + layerName);
                }
                */
            }

            function newPrimaryState(stateList, stateAbbr) {
                // Split the string into an array, without "all" (state=all becomes the clicked county's state)
                let states = hashStateList({state: stateList});
                if (!states.length) return stateAbbr;

                // Find the index of the stateAbbr in the array
                let index = states.indexOf(stateAbbr);

                // If stateAbbr is found, move it to the front
                if (index !== -1) {
                    states.splice(index, 1); // Remove the stateAbbr from its current position
                    states.unshift(stateAbbr); // Add it to the front
                }

                // Return the reorganized list as a string
                return states.join(',');
            }

            // CLICK SHAPE ON MAP
            function mapFeatureClick(e) {
              param = loadParams(location.search,location.hash); // param is declared in localsite.js
              var layer = e.target;

              //alert("mapFeatureClick")
              //map.fitBounds(e.target.getBounds()); // Zoom to boundary area clicked

              if (layer.feature.properties.COUNTYFP) { // From topo data, indicates a state
                //if (layer.feature.properties.CountyName) {
                consoleLog("Click state map");
                var fips = "US" + layer.feature.properties.STATEFP + layer.feature.properties.COUNTYFP;
                
                // Doesn't work for county click in state map
                //var fips = "US" + layer.feature.properties.State + layer.feature.properties.FIPS;
                
                //alert("mapFeatureClick fips: " + fips)
                //var fipsString = fips;
                if (!multipleChecked("counties")) {
                  param.geo = fips; // Only the latest county clicked
                } else if (param.geo && param.geo.split(",").includes(fips)) {
                  // Remove clicked fips from array, then convert back to string
                  param.geo = jQuery.grep(param.geo.split(","), function(value) {return value != fips;}).toString();
                  //fipsString = param.geo;
                } else if (param.geo && param.geo.split(",").length > 0) {
                  param.geo = param.geo + "," + fips;
                } else {
                  param.geo = fips;
                }

                let primaryState = getStateAbbreviation(layer.feature.properties.STATEFP);

                console.log("mapFeatureClick param.geo: " + param.geo + " state: " + primaryState);
                
                let stateList = newPrimaryState(hash.state, primaryState)
                goHash({'geo':param.geo, 'state':stateList});

              } else if (layer.feature.properties["Alpha-2"] && hash.geoview == "countries") {
                  let latestHash = getHash();
                  let countryCode = layer.feature.properties["Alpha-2"];
                  let countryList = latestHash.country ? latestHash.country.split(",").filter(Boolean) : [];
                  if (!multipleChecked("countries")) {
                      countryList = [countryCode]; // Only the latest country clicked
                  } else if (countryList.includes(countryCode)) {
                      countryList = countryList.filter(function(code){ return code !== countryCode; });
                  } else {
                      countryList.unshift(countryCode); // Newly clicked country goes first, as for states
                  }
                  goHash({'country':countryList.join(",")});
              } else if (layer.feature.properties.name) { // Full state name
                  //alert("layer.feature.properties.name: " + layer.feature.properties.name);
                  let hash = getHash();
                  let theStateID = getIDfromStateName(layer.feature.properties.name);
                  consoleLog("Click state map theStateID " + theStateID);
                  //console.log("hash.state " + hash.state);
                  if (!theStateID && layer.feature.properties.name == "United States of America") {
                    console.log("Click  " + layer.feature.properties.name);
                    goHash({'geoview':'country','geo':'','regiontitle':''});
                  } else {

                      hash.state = hashStateList(hash).join(","); // Drop "all"
                      const singleStateClick = !multipleStatesChecked();
                      if (singleStateClick) {
                        hash.state = theStateID; // Only the latest state clicked
                      } else if (hash.state) {
                        if (hash.state.includes(theStateID)) {
                            //if (hash.state.includes(",")) { // Assuming user is removing state.
                            //    hash.state = hash.state.replace(/&/g, '%26');
                            //}
                            let hashStateArray = hash.state.split(",");

                            hashStateArray = hashStateArray.filter(function(item) {
                                return item !== theStateID
                            })

                            console.log(hashStateArray);
                            hash.state = hashStateArray.toString();
                            console.log("After hash.state " + hash.state);

                          // BUGBUG returned F,L from state=FL,GA
                          //hash.state = jQuery.grep(hash.state.split(",")[0].toUpperCase(), function(value) {
                          //  return value != theStateID;
                          //}).toString();
                        } else {
                          hash.state = theStateID + "," + hash.state;
                        }
                      } else {
                        hash.state = theStateID;
                      }
                      var currentGeoview = getHash().geoview;
                      var nextGeoview = (currentGeoview == "country") ? "country" : "state";
                      if (singleStateClick) {
                        nextGeoview = geoviewAfterStateChoice(nextGeoview);
                      }
                      goHash({'state':hash.state,'geoview':nextGeoview});
                }
              }
            }
            // ROLLOVER SHAPE ON MAP
            function onEachFeature(feature, layer){
              layer.on({
                    mouseover: highlightFeature,
                    mouseout: resetHighlight, 
                    click: mapFeatureClick
              })
            }

            var info = L.control({position: 'bottomright'}); // Hover details for a county, state or country

            info.onAdd = function(map) {
              //alert("attempt")
              if ($(".info.leaflet-control").length) {
                $(".info.leaflet-control").remove(); // Prevent adding multiple times
              }
              this._div = L.DomUtil.create('div', 'info');
              this.update();
              return this._div;
            }

            info.update = function(props, feature){

                mapInfoHovering = !!props;
                if (!props) {
                  // Not hovering: show the selected location and the meaning of the choropleth colors, otherwise hide
                  const selected = selectedLocationText(getHash());
                  const colorsShown = geomapChoroplethShown();
                  if (selected || colorsShown) {
                    this._div.innerHTML = (selected ? "<b>" + selected + "</b>" : "")
                      + (selected && colorsShown ? "<br>" : "")
                      + (colorsShown ? "<span class='info-description'>" + geomapChoropleth.legendTitle
                        + (geomapChoropleth.description ? ": " + geomapChoropleth.description : "") + "</span>" : "");
                    $(this._div).show();
                  } else {
                    $(this._div).hide();
                  }
                  return;
                }
                $(this._div).show();
                // National
                // Hover over map
                //this._div.innerHTML = "<h4>Zip code</h4>" + (props ? props.zip + '<br>' + props.name + ' ' + props.state + '<br>' : "Select Locations")
                
                // CSS resides in map.css at .leaflet-control.info

                // Occurs when rolling over, otherwise "props" is not available.
                const choroplethKey = feature ? geomapChoroplethKey(feature) : null;
                if (choroplethKey !== null) { // Colored by setGeomapChoropleth()
                  const value = geomapChoropleth.values[choroplethKey];
                  this._div.innerHTML = "<b>" + (props.COUNTYFP ? props.NAME + " County" : props.name) + "</b><br>"
                    + geomapChoropleth.legendTitle + " " + (value === undefined ? "No data" : (geomapChoropleth.details[choroplethKey] || formatCell(value)));
                } else if (props && props.COUNTYFP) {
                  // GEOID is the same as STATEFP + COUNTYFP (all in topo file)
                  this._div.innerHTML = "" 
                  + (props ? "<b>" + props.NAME + " County</b><br>" : "Select Locations") 
                  // + (props ? "FIPS " + props.GEOID : "")
                  
                    const localObjectArray = localObject.geo; // Pass the array directly
                    const idColumn = "id";
                    const idToSearch = 'US' + props.GEOID;
                    const columnToRetrieve = 'CO2';

                    const value = getValueByIdAndColumn(localObjectArray, idColumn, idToSearch, columnToRetrieve);
                    //value = Number(value) * 1000;
                    //alert(value); // Outputs: '60' (if columnToRetrieve is 'pop') or null if not

                    this._div.innerHTML = this._div.innerHTML + "CO<sub>2</sub> " + formatCell(value);

                } else { // US
                  this._div.innerHTML = ""
                  + (props ? "<b>" + props.name + "</b><br>" : "Select Locations")

                  if (props) {
                      //console.log("props");
                      //console.log(props);

                      let localObjectArray = localObject["country-us"];
                      let idColumn = "StateName";
                      let idToSearch = props.name;
                      let columnToRetrieve = 'CO2';
                      //console.log("idToSearch " + idToSearch);
                      //console.log("localObject.country-us");
                      //console.log(localObject["country-us"]);
                      if (hash.geoview == "countries") {
                        localObjectArray = localObject["countries"];
                        idColumn = "CountryName";
                      }
                      const value = getValueByIdAndColumn(localObjectArray, idColumn, idToSearch, columnToRetrieve);                    
                      this._div.innerHTML = this._div.innerHTML + "CO<sub>2</sub> " + formatCell(value);
                  }
                }

                // To fix if using state - id is not defined
                // Also, other state files may need to have primary node renamed to "data"
                //this._div.innerHTML = "<h4>Zip code</h4>" + (1==1 ? id + '<br>' : "Hover over map")
            }
            mapInfoControl = info;
            if (!mapInfoListenerBound) { // The map can be rebuilt, so bind once
              mapInfoListenerBound = true;
              document.addEventListener('hashChangeEvent', function() {
                if (mapInfoControl && mapInfoControl._div && !mapInfoHovering) {
                  mapInfoControl.update(); // A newly selected location
                }
              });
            }
            if (map) {
              info.addTo(map);
            }
          }
        }); // end continueHandler
    }); // waitforElm # whichmap
    //}); // waitforVar
    });
  });
} 

function getValueByIdAndColumn(array, idColumn, id, column) {
    const row = array.find(obj => obj[idColumn] === id);
    return row ? row[column] : null; // Return the value of the specified column or null if not found
}



function updateGeoFilter(geo) {
  $(".geo").prop('checked', false);
  if (geo && geo.length > 0) {
    //locationFilterChange("counties");
    let sectors = geo.split(",");
      for(var i = 0 ; i < sectors.length ; i++) {
        $("#" + sectors[i]).prop('checked', true);
      }
    console.log('ALERT: Change to support multiple states as GEO. Current geo: ' + geo)
  }
  if (geo && geo.length > 4) // Then county or multiple states - Bug
  {
      $(".state-view").hide();
      $(".county-view").show();
      //$(".industry_filter_settings").show(); // temp
  } else {
      $(".county-view").hide();
      $(".state-view").show();
      //$(".industry_filter_settings").hide(); // temp
  }
}
function getStateNameFromID(stateID) {
  if (typeof stateID == "undefined" || stateID.length < 2) { return; }
  let stateName = ""; // Avoids error when made lowercase
  $("#state_select option").map(function(index) {
    if ($("#state_select option").get(index).value == stateID) {
      stateName = $("#state_select option").get(index).text;
    }
  });
  return(stateName);
}
function getIDfromStateName(stateName) {
  let theStateID;
  $("#state_select option").map(function(index) {
    if ($("#state_select option").get(index).text == stateName) {
      theStateID = $("#state_select option").get(index).value.toString();
    }
  });
  return(theStateID);
}
function zoomFromKm(kilometers_wide, theState) {
  //alert(kilometers_wide) // undefined for the 1st of 3.
  let zoom = 5;
  if (!kilometers_wide) return zoom;
  if (kilometers_wide > 1000000) { // Alaska
    zoom = 4
  } else if (kilometers_wide > 600000) { // Texas
    zoom = 5
  } else if (kilometers_wide > 105000) { // Hawaii and Idaho
    zoom = 6
  }
  if (theState == "AL" || theState == "AR" || theState == "GA" || theState == "CO" || theState == "IA") { // Zoom closer for some states
    zoom = zoom + 1;
  }
  if (theState == "HI" || theState == "IN") {
    zoom = zoom + 2;
  }
  if (theState == "DE" || theState == "RI" || theState == "MA") {
    zoom = zoom + 3;
  }
  return zoom;
}

function locationFilterChange(selectedValue,selectedGeo) {
    let hash = getHash();
    var useCookies = false; // Would need Cookies from explore repo.

    console.log("locationFilterChange: " + selectedValue + " " + selectedGeo);
    //$("#geoListHolder > div").hide();
    $(".geoListCounties").show();

    //showSearchFilter(); // Display filters

    //alert("reactivate these 2. " + selectedValue);
    // When to hide?
    //hideLocationFilters();
    //hideLocationsMenu();

    //$(".hideLocationsMenu").trigger("click");
    $('.countyTitleText').text(""); // Used by cities and counties
    removeCityFilter();
    $('.countyList').hide();

    
    $(".listHolder").hide();

    //hideCounties();
    $("#cityFields").hide();

    // Avoid always showing since some show values do not have searchable datasets, until we also search industries.
    //$(".keywordField").show(); // Since hidden by zip search

    //filterULSelect(selectedValue); // When from hash

    //$(".filterUL li").removeClass("selected");
        //$(this).addClass("selected");

        //$("#filterClickLocation .locationTabText").html($(this).text()).data('selected', $(this).data('id'));

    
    if (selectedValue == 'all' || selectedValue == 'state') { // its entire state
        // Reached by clicking "Entire State"
        if(useCookies) {
            //Cookies.set('searchParams', { 'useCurrent': null, 'locationDD': 'all' });
            Cookies.set('searchParams', { 'useCurrent': null, 'locationDD': 'all' });
        }
        //activateEntireState();
        $("#zip").val('');
        //$('.goSearch').trigger("click");
    }
    /*
    if (selectedValue == 'country') {
        $(".stateFilters").hide();
    } else {
        if (hash.state || hash.geo) {
            ///$("#geoPicker").show();
        }
        $(".stateFilters").show();
    }
    */
    if (selectedValue == 'nearby') { // My current location, set cookie useCurrent=1
        $("#distanceField").show();
        activateMyLocation(true);
        if(useCookies) {
            Cookies.set('searchParams', { 'useCurrent': '1', 'centerlat': $(".mylat").val(), 'centerlon': $(".mylon").val(), 'locationDD': selectedValue });
        }
        //geoSelected();
    }

    if (selectedValue == 'latlon') { // Other location, set cookie useCurrent=0
        $("#coordFields").show();
        $("#distanceField").show();
        //$('#latLonFields').show();
        if(useCookies) {
            Cookies.set('searchParams', { 'useCurrent': '0', 'centerlat': $("#lat").val(), 'centerlon': $("#lon").val(), 'locationDD': selectedValue });
        }
        //geoSelected();
    }

    if (selectedValue == 'zip') {
        $("#coordFields").hide();
        $("#distanceField").hide();
        $("#distanceField").show();
        $("#zipFields").show();
        $("#zip").focus();

        if(useCookies) {
            var cookieParam = Cookies.set('searchParams');
            if (typeof (cookieParam) != 'undefined' && typeof (cookieParam.zip) != 'undefined') {
                $("#zip").val(cookieParam.zip);
            }
            Cookies.set('searchParams', { 'useCurrent': '0', 'centerlat': $("#lat").val(), 'centerlon': $("#lon").val(), 'locationDD': 'zip' });
        }
    }
    if (selectedValue == 'city') {
        $("#distanceField").show();
        $("#cityFields").show();
        //$('.currentCities').show();
        //$(".detailsPanel").hide();
        //$(".listPanelInner").hide();
        //$(".listPanelSideBkgd").hide(); // Alphabet
        $(".cityList").show();
        $(".listPanelRows").show();
        
        populateCityList(function(results) { // Returns asynchronous results. Waits for city cvs to load.
            if (results) {
                // Reached when changing location dropdown, if cityList not yet loaded.
            }
            else {
                consoleLog('No cities results found');
            }
        });

        $(".listHolder").show();

        if(useCookies) {
            //var cookieParam = Cookies.set('searchParams');
            var cookieParam = Cookies.get('searchParams');
            if (cookieParam && typeof (cookieParam.city) != 'undefined') {
                consoleLog(cookieParam.city);
                $("#cities").val(cookieParam.city.split(','))
            }
            //alert("City lat: " + $("#lat").val());
            //Cookies.set('searchParams', { 'useCurrent': '0', 'centerlat': $("#lat").val(), 'centerlon': $("#lon").val(), 'locationDD': 'city' });
           Cookies.set('searchParams', { 'useCurrent': '0', 'centerlat': $("#lat").val(), 'centerlon': $("#lon").val(), 'locationDD': 'city' });
        }
    }
}
/*
function locClick(which) {
    let geo = $('.geo:checked').map(function() {return this.id;}).get().join(',');
    $(".regiontitle").text(""); //Clear
    let regiontitle = ""; // Remove from hash. Later associate existing regions.
    goHash({"geo":geo,"regiontitle":regiontitle});
}
*/
// Data as values, not objects.
//let geoCountyTable = []; // Array of arrays


function loadStateCounties(attempts) { // To avoid broken tiles, this won't be executed if the #geomap div is not visible.
    consoleLog("loadStateCounties " + attempts);
    loadScript(theroot + 'js/d3.v5.min.js', function(results) {
        if (typeof d3 !== 'undefined') {

            // Switching to: http://tabulator.info/examples/5.0
            let element = {};
            element.scope = "geo";

            let hash = getHash();
            let theState = param.state; // From navigation.js
            let theStateSelect = $("#state_select").find(":selected").val();
            if (theStateSelect) {
                theState = theStateSelect;
            }
            if (hash.state) {
                theState = hash.state.split(",")[0].toUpperCase();
            }
            if (theState && theState.length > 2) {
                theState = theState.substring(0,2);
            }
            if ($(".output_table > table").length) {
                if (theState == priorHash.state || (theState == "GA" && !priorHash.state)) {
                    console.log("cancel loadStateCounties: " + theState + " prior: " + priorHash.state);
                    return; // Avoid reloading
                }
                $(".output_table").html(""); // Clear prior state
            }

            
            //Load in contents of CSV file for Tabulator (separate from map county shapes)
            if (theState && theState.length == 2) {
                consoleLog("loadStateCounties tabulator for state: " + theState);

                // This was the source of COUNTYFP
                //let csvFilePath = local_app.community_data_root() + "us/state/" + theState + "/" + theState + "counties.csv";
                
                // All states in one file
                let csvFilePath = localsitePath("info/data/map-filters/us-counties-full.csv");
                if (hash.geoview == "zip") {
                    csvFilePath = local_app.community_data_root() + "us/zipcodes/zipcodes6.csv";
                } else if (hash.show == "cameraready" && hash.state == "GA") {
                    csvFilePath = localsitePath("info/data/map-filters/state-county-sections-ga.csv");
                }
                //alert("csvFilePath " + csvFilePath)
                let allowedStates = [];
                if (hash.state) {
                    allowedStates = hash.state.split(",").map(function(state){
                        return state.trim().toUpperCase();
                    }).filter(Boolean);
                } else if (theState) {
                    allowedStates = [theState.toUpperCase()];
                }
                let missingStates = allowedStates.filter(function(stateAbbr){
                    const stateID = localObject.us_stateIDs[stateAbbr];
                    if (!stateID) {
                        return false;
                    }
                    const stateGeo = "US" + ('0' + stateID).slice(-2);
                    return localObject.stateCountiesLoaded.indexOf(stateGeo) === -1;
                });
                d3.csv(csvFilePath).then(function(myData,error) {
                //d3.csv(csvFilePath, function(myData) {
                //d3.csv(csvFilePath).then(function(error,myData) {

                    if (error) { // Wasn't reached. Will delete this. Now reaches error message at bottom of ds.csv function instead.
                        //alert("error")
                        if (location.host.indexOf('localhost') >= 0) {
                            alert("Error loading file. " + error);
                        } else {
                           console.log("Error loading file. " + error);
                        }
                    }

                    if (hash.geoview == "zip") {

                    } else { // Counties
                        if (missingStates.length > 0) {
                            //alert($("#county-table").length());
                            // No effect
                            //$("#county-table").empty(); // Clear previous state. geo is retained in URL hash.
                            //$("#county-table").text("")
                            //alert($("#county-table").length());

                            // Add a new variable, to make it easier to do a color scale.
                            // Alternately, you could extract these values with a map function.
                            let allDifferences = [];

                            // geo is country, state/province, county

                            let statesLoadedThisPass = new Set();

                            //alert("theStateGeo: " + theStateGeo + " theState: " + theState);
                            //console.log("myData");
                            //console.log(myData);

                            // myData contains counties for all states/territories
                            myData.forEach(function(d, i) {

                                d.difference =  d.US_2007_Demand_$;

                                // OBJECTID,STATEFP10,COUNTYFP10,GEOID10,NAME10,NAMELSAD10,totalpop18,Reg_Comm,Acres,sq_miles,Label,lat,lon
                                //d.name = ;
                                d.idname = "US" + d.GEOID + "-" + d.NAME + " County, " + theState;

                                //d.perMile = Math.round(d.totalpop18 / d.sq_miles).toLocaleString(); // Breaks sort
                                d.perMile = Math.round(d.totalpop18 / d.sq_miles);

                                //console.log("d.sq_miles " + d.sq_miles);

                                //d.sq_miles = Number(Math.round(d.sq_miles).toLocaleString());

                                d.sq_miles = Math.round(d.sq_miles).toLocaleString();

                                // Add an array to the empty array with the values of each:
                                // d.difference, 
                                // , d.sq_miles
                                //geoCountyTable.push([d.idname, d.totalpop18, d.perMile]);

                                const stateAbbr = (d.State || "").toUpperCase();
                                if (missingStates.length && !missingStates.includes(stateAbbr)) {
                                    return;
                                }
                                const stateID = localObject.us_stateIDs[stateAbbr];
                                if (!stateID) {
                                    return;
                                }
                                const stateGeo = "US" + ('0' + stateID).slice(-2);
                                // Save to localObject so counties in multiple states can be selected
                                if (localObject.stateCountiesLoaded.indexOf(stateGeo)==-1) { // Just add first time

                                    //BUGBUG - Also need to check that state was not already added.
                                    let geoElement = {};

                                    //geoElement.id = "US" + d.GEOID;

                                    if (d.FIPS.length == 4) {
                                        geoElement.id = "US0" + d.FIPS;
                                    } else {
                                        geoElement.id = "US" + d.FIPS;
                                    }
                                    geoElement.name = d.CountyName + " County, " + d.State;
                                    geoElement.pop = d.Population;
                                    geoElement.CO2 = d.CO2;
                                    if (d.CO2 && d.Population) {
                                        geoElement.co2percap = d.CO2/d.Population;
                                    }
                                    geoElement.methane = d.Methane;
                                    if (d.Methane && d.Population) {
                                        geoElement.methanepercap = d.Methane/d.Population;
                                    }
                                    geoElement.sqmiles = d.SqMiles;
                                    
                                    geoElement.county = d.NAME;
                                    geoElement.state = d.State;

                                    //geoElement.sqmiles = d.sq_miles;
                                    //geoElement.pop = d.totalpop18;
                                    //geoElement.permile = d.perMile;
                                    
                                    // For each county
                                    console.log("geoElement for each county selected. " + geoElement.state);
                                    console.log(geoElement);
                                    localObject.geo.push(geoElement); 
                                    statesLoadedThisPass.add(stateGeo);
                                 }

                                // this is just a convenience, another way would be to use a function to get the values in the d3 scale.
                                //alert("d.perMile " + d.perMile)

                                // Not working
                                //allDifferences.push(d.difference);
                                //allDifferences.push(d.perMile + 0);
                                allDifferences.push(d.perMile);
                            });

                            // Track the states that have been added to localObject.geo
                            statesLoadedThisPass.forEach(function(stateGeo){
                                if (localObject.stateCountiesLoaded.indexOf(stateGeo)==-1) {
                                    localObject.stateCountiesLoaded.push(stateGeo);
                                }
                            });
                            updateCountiesTabText(); // A single county's name is available now
                            if (mapInfoControl && mapInfoControl._div && !mapInfoHovering) {
                                mapInfoControl.update(); // County names for the map hover box
                            }
                            //console.log("geoCountyTable");
                            //console.log(geoCountyTable);
                        }
                    }
                    consoleLog(myData.length + " counties loaded.");
                    //console.log(myData);

                    //alert("showTabulatorList 1 loadStateCounties element.scope: " + element.scope + " (geo is counties)")
                    showTabulatorList(element);
                    $(".geoListCounties").show();
                }, function(error, rows) {
                    console.log("ERROR fetching csv file for TabulatorList (counties or zip). " + error);
                    $(".geoListCounties").hide();
                    //console.log(error);
                });
            }
        } else {
            attempts = attempts + 1;
              if (attempts < 500) {
                setTimeout( function() {
                  loadStateCounties(attempts);
                }, 20 );
              } else {
                console.log("ALERT: D3 javascript not available for loadStateCounties csv.");
              }
        }
    });
}

function makeRowValuesNumeric(_data, columnsNum, valueCol) {
  console.log("makeRowValuesNumeric");
  console.log(_data);
  
  // 'for of' loop is more efficient than forEach. 
  // Also works on objects. You can call it like this 'for let d of Object.entries(data){ }'

  // Might not need this, try removing
  if (typeof columnsNum !== "undefined") {
    _data.forEach( function (row) {
      //row = removeWhiteSpaces(row);
      convertToNumber(row, columnsNum);
    });
  }

  //console.log(_data); // Careful, this can overwhelm browser
  return _data;
}
function loadObjectData(element, attempts) {
    // We'll elminate this. Calling showTabulatorList directly instead. 
    // Need to update for US (country) when adding per capita columns.

    // Calls showTabulatorList - retains prior location data loads in localObject(element.scope)
    if (typeof d3 !== 'undefined') {
        //alert("loadObjectData element.scope: " + element.scope)
        if(typeof localObject[element.scope] == 'undefined') {
            // Holds countries, states, counties (geo)
            localObject[element.scope] = {}; 
        }

        // Only fetch from a file when page is loaded, otherwise recall from localObject.
        if (Object.keys(localObject[element.scope]).length <= 0) { // state, country (us), countries
            //alert("element.scope " + element.scope + " does not exist yet.");
            if (element.datasource.toLowerCase().endsWith(".csv")) {
                d3.csv(element.datasource).then(function(data) { // One row per line
                    if (element.key) {
                        data.forEach(function(d, i) {
                          // TO DO - might remove the key from the data
                          localObject[element.scope][d[element.key]] = data[i];
                        });
                    } else {
                        localObject[element.scope] = makeRowValuesNumeric(data, element.numColumns, element.valueColumn);
                    }
                    if (element.scope == "country-us" && geomapChoropleth) {
                        refreshGeomapChoropleth(geomapChoropleth.whichmap); // Per capita and per 1000 sq mi use Population and SqMiles
                    }
                    //alert("showTabulatorList from initial load off loadObjectData element.scope: " + element.scope)
                    console.log("initial loadObjectData for element.scope: " + element.scope)
                    showTabulatorList(element);
                })
            } else {
                d3.json(element.datasource).then(function(json,error) {

                    stateImpact = $.extend(true, [], json); // Clone/copy object without entanglement

                      /*
                      if (Array.isArray(json)) { // Other than DifBot - NASA when count included
                        for (a in json) {
                          fullHtml += "<div class='level1'><b>Product ID:</b> " + json[a].id + "</div>\n";
                          for (b in json[a]) {
                            fullHtml += formatRow(b,json[a][b],1); // Resides in localsite.js
                          }
                        }
                      } else {
                        alert("not array")
                        if (!json.data) {
                          //json.data = json; // For NASA
                        }
                      }
                      alert(fullHtml);
                      */

                      if (error) throw error;
                      //console.log("stateImpact");
                      //return(stateImpact);
                      
                      /*
                      let rowcount = 0;
                      //stateImpactArray = [];
                      $.each(stateImpact, function(key,val) {             
                          //alert(key+val);
                          if (val["jurisdiction"]) {
                            //stateImpactArray.push(val)

                            localObject.state.push(val)
                            rowcount++;
                          }
                      });
                      console.log("Loaded set of states. rowcount: " + rowcount)
                      */

                        // To Do: Remove from json:
                        // jurisdiction: "Alabama"

                        localObject[element.scope] = $.extend(true, [], json); // Clone/copy object without entanglement
                        console.log("localObject.state")
                        //console.log(localObject[element.scope])
                        console.log(localObject.state)
                        //alert("showTabulatorList 3")
                        showTabulatorList(element);
                });
            }

        } else { // Already loaded, reuse
            console.log("Reuse localObject element.scope: " + element.scope);
            //alert("showTabulatorList - From existing Object element.scope " + element.scope)
            showTabulatorList(element);
        }

    } else {
        loadScript(theroot + 'js/d3.v5.min.js', function(results) {
        });
        attempts = attempts + 1;
          if (attempts < 200) {
            setTimeout( function() {
              loadObjectData(element, attempts);
            }, 100 );
          } else {
            alert("D3 javascript not available for loadObjectData csv.")
          }
    }
}

var statetable = {};
var geotable = {};
var geotableLastSorters = [];
var mapColorLastSorters = [];
var geotableIsBuilt = false;
var showAlerts = false;
var geotableClickHandlerBound = false;
var geotableVisibilityForced = false;
var geotableInitState = "";
var geotableInitInProgress = false;
var geotablePendingSelection = null;
var geotablePendingDeselect = null;
var geotablePendingListener = false;

function testAlert(message) {
    if (showAlerts) {
        alert(message);
    }
}

function getGeoTableInstance() {
    if (geotable && typeof geotable.getRows === "function") {
        return geotable;
    }
    if (typeof Tabulator !== "undefined" && typeof Tabulator.findTable === "function") {
        const tables = Tabulator.findTable("#tabulator-geotable");
        if (tables && tables.length) {
            return tables[0];
        }
    }
    return null;
}
function getStateTableInstance() {
    if (statetable && typeof statetable.getRows === "function") {
        return statetable;
    }
    if (typeof Tabulator !== "undefined" && typeof Tabulator.findTable === "function") {
        const tables = Tabulator.findTable("#tabulator-statetable");
        if (tables && tables.length) {
            return tables[0];
        }
    }
    return null;
}
var currentRowIDs = [];
var currentCountryIDs = [];
var programmaticSelection = false; // Flag to prevent goHash() during programmatic selections

function showTabulatorList(element) {
    // currentRowIDs and currentCountryIDs are now global variables
    console.log("showTabulatorList scope: " + element.scope + ". Length: " + Object.keys(element).length);
    let hash = getHash();
    let theState = "";
    if (hash.state) {
        // apps/ev has the state hardcoded
        theState = hash.state.split(",")[0].toUpperCase();
    }
    if (element.state) {
        theState = element.state;
    }
    
    if(typeof param=='undefined'){ var param={}; } // In case navigation.js included before localsite.js
    loadTabulator().then(function() {
    if (typeof Tabulator !== 'undefined') {
        // Convert key-value object to a flat array (like a spreadsheet)
        let dataForTabulator = [];
        $.each(localObject[element.scope] , function(key,val) { // val is an object

          if (1==2 && element.scope == "state") {
            // Not used for states (country) now that json replaced with csv file.
            // Saving in case we have another json ke-value data source later.
            if (val["jurisdiction"]) { // 3 in the state json file don't have a jurisdiction value.
                dataForTabulator.push(val);
            } else {
                console.log("No jurisdiction value " + val["name"]);
            }
          } else { // countries
            dataForTabulator.push(val);
          }
          //console.log("Scope in Tabulator " + element.scope);
        });

        console.log("dataForTabulator: ");
        console.log(dataForTabulator);

        // For fixed header, also allows only visible rows to be loaded. See "Row Display Test" below.
        // maxHeight:"100%",

        // COUNTRY - LIST OF STATES
        // COUNTRIES - MAP OF WORLD

        
        // Both states and country. The countries list always goes here, also when the hash has a state
        // (#country=CA&geoview=countries&state=GA), which otherwise sent it to the county table (#tabulator-geotable).
        if (hash.geoview == "country" || element.scope == "countries" || (!theState && onlineApp )) {
            consoleLog("LOAD TABULATOR (country)");

            waitForElm('#tabulator-statetable').then((elm) => {
                $("#tabulator-geotable").hide();
                $("#tabulator-statetable").show();

                // Remove rows with blank population
                dataForTabulator = dataForTabulator
                  .filter(item => item.Population !== "" && item.Population !== null && item.Population !== undefined) 
                ;
                console.log("dataForTabulator");
                console.log(dataForTabulator);

                // Wait for the container to have layout dimensions before creating Tabulator
                waitForLayout(elm).then(function() {
                    const statetableIndex = (hash.geoview == "countries") ? "Country" : "State";
                    statetable = new Tabulator("#tabulator-statetable", {
                        data:dataForTabulator,    //load row data from array of objects
                        layout:"fitColumns",      //fit columns to width of table
                        responsiveLayout:"hide",  //hide columns that dont fit on the table
                        addRowPos:"top",          //when adding a new row, add it to the top of the table
                        history:true,             //allow undo and redo actions on the table
                        movableColumns:true,      //allow column order to be changed
                        resizableRows:true,       //allow row order to be changed
                        maxHeight:"520px",        // For frozenRows
                        paginationSize:10000,
                        index:statetableIndex,
                        columns:element.columns,
                        autoResize:false,         //disable auto resize to prevent infinite loop
                    });

                    // Manually redraw statetable after build since autoResize is disabled
                    statetable.on("tableBuilt", function() {
                        statetable.redraw(true); // Force full redraw
                    });

                    // The hash's states are checked when the table is built. Later hash changes: updateSelectedStateRows().
                    // Not on the countries list, where a state such as GA would check a country (Gabon)
                    if(hashHasSpecificState(hash) && element.scope != "countries") {
                        let currentStateIDs = hashStateList(hash); // Without "all"
                        statetable.on("tableBuilt", function() {
                            //alert("currentStateIDs " + currentStateIDs)
                            programmaticSelection = true;
                            statetable.selectRow(currentStateIDs);
                            programmaticSelection = false;
                        });
                    }
                    if (hash.country && hash.geoview == "countries") {
                        let currentCountryIDs = hash.country.split(',');
                        statetable.on("tableBuilt", function() {
                            programmaticSelection = true;
                            statetable.selectRow(currentCountryIDs);
                            programmaticSelection = false;
                        });
                    }

                    // Called for every box check when loading tabulator.
                    statetable.on("rowSelected", function(row) {
                        const rowData = row.getData();
                        const stateId = rowData.id || rowData.State || rowData.state;
                        console.log("statetable rowSelected " + stateId + " (programmatic: " + programmaticSelection + ")");
                        testAlert("statetable rowSelected " + stateId);
                        if (!programmaticSelection && hash.geoview == "country" && stateId && stateId.length === 2) {
                            let stateList = hashStateList(getHash()); // Without "all"
                            if (!stateList.includes(stateId)) {
                                stateList.unshift(stateId); // Newly checked state goes first
                            }
                            if (stateList.length > 1) {
                                setMultipleStates(true); // Second checkbox checked
                            }
                            goHash({'state':stateList.join(",")});
                            return;
                        }

                        //alert("statetable rowSelected " + row._row.data.id);
                        // Important: The incoming 2-char state is a column called "id"
                        if (stateId && !currentRowIDs.includes(stateId)) {
                            currentRowIDs.push(stateId);
                        }
                        //if(hash.geo) {
                            //hash.geo = hash.geo + "," + currentRowIDs.toString();
                        //  hash.geo = hash.geo + "," + row._row.data.id;
                        //} else {
                        
                        // Only trigger goHash if this is a user-initiated selection, not programmatic
                        if (!programmaticSelection) {
                            const latestHash = getHash();
                            if (!latestHash.geoview || latestHash.geoview == "state") { // Clicking on counties for a state
                                if (hash.geo != currentRowIDs.toString()) {
                                    hash.geo = currentRowIDs.toString();
                                    console.log("Got hash.geo " + hash.geo);
                                    goHash({'geo':hash.geo}); // Update URL hash with selected counties
                                }
                            } else if (latestHash.geoview == "countries") {
                                //alert("row._row.data.id " + row._row.data["Country Code"])
                                //let countryCode = convertCountry3to2char(row._row.data["Country Code"]);
                                
                                let countryCode = row._row.data["Country"];
                                if (countryCode) {
                                    let countryList = latestHash.country ? latestHash.country.split(",").filter(Boolean) : [];
                                    if (!countryList.includes(countryCode)) {
                                        countryList.unshift(countryCode); // Newly checked country goes first, as for states
                                    }
                                    if (countryList.length > 1) {
                                        setMultiple("countries", true); // Second checkbox checked
                                    }
                                    goHash({'country':countryList.join(",")});
                                }
                            }
                        }
                        
                        // Only trigger these goHash calls if user-initiated
                        if (!programmaticSelection) {
                            if (row._row.data["CountryName"] == "United States") {
                                goHash({'geoview':'country'});
                            } else if(row._row.data.id) {
                                hash.state = hashStateList(hash).join(","); // Drop "all"
                                if (hash.state) {
                                    // Prepend new state to existing hash.state.
                                    let statesArray = hash.state.split(',');
                                    if ($.inArray(row._row.data.id, statesArray) === -1) {
                                        //if (hash.state) {
                                            hash.state = row._row.data.id + ',' + hash.state;
                                        //} else {
                                        //    hash.state = row._row.data.id;
                                        //}
                                    }
                                } else {
                                    hash.state = row._row.data.id;
                                }
                                if (hash.state.includes(",")) {
                                    setMultipleStates(true); // Second checkbox checked
                                }
                                //goHash({'state':hash.state});

                                consoleLog("ALERT state checked - called for everybox checked")
                                // Don't clear naics parameter - preserve it for industry detail pages
                                //delete hiddenhash.naics;
                                goHash({'state':hash.state}); // Preserve other hash parameters like naics

                            } else if(!hash.geo && row._row.data.StateName) { // Or StateName?
                                if(row._row.data.statename == "Georgia") { // From state checkboxes
                                    // Temp, later we'll pull from data file or dropdown.
                                    row._row.data.state = "GA";
                                }
                                if (!row._row.data.state) {
                                    // TO DO: Get the 2-char abbrev here from the row._row.data.jurisdiction (statename). Better would be to update the source data to include 2-char state.
                                }
                                if (!row._row.data.state) {
                                    console.log('%cTO DO: add state abbreviation to data file. ', 'color: green; background: yellow; font-size: 14px');
                                    // This prevents backing up.
                                    goHash({'geoview':'state','geo':'','statename':row._row.data.jurisdiction});
                                } else {
                                    console.log('%cTO DO: add support for multiple states. ', 'color: green; background: yellow; font-size: 14px');
                                    goHash({'geoview':'state','geo':'','statename':'','state':row._row.data.state});
                                }
                            } else {
                                //console.log("ALERT: filteredArray wasn't available here.")
                                let filteredArray = currentRowIDs.filter(item => item !== row._row.data.id);
                                goHash({'state':filteredArray.toString()});
                                return;
                            }
                        }
                    })
                    statetable.on("rowDeselected", function(row) {
                        const rowData = row.getData();
                        const stateId = rowData.id || rowData.State || rowData.state;
                        console.log("statetable rowDeselected " + stateId + " (programmatic: " + programmaticSelection + ")");
                        testAlert("statetable rowDeselected " + stateId);
                        if (!programmaticSelection && hash.geoview == "country" && stateId && stateId.length === 2) {
                            let stateList = hashStateList(getHash()); // Without "all"
                            stateList = stateList.filter(function(stateAbbr){ return stateAbbr !== stateId; });
                            goHash({'state':stateList.join(",")});
                            return;
                        }
                        
                        // Only trigger goHash if this is a user-initiated deselection, not programmatic
                        if (!programmaticSelection) {
                            const latestHash = getHash();
                            let countryCode = row._row.data["Country"];
                            if (latestHash.geoview == "countries") {
                                let countryList = latestHash.country ? latestHash.country.split(",").filter(Boolean) : [];
                                countryList = countryList.filter(function(code){ return code !== countryCode; });
                                goHash({'country':countryList.join(",")});
                                return;
                            }

                            let filteredArray = currentRowIDs.filter(item => item !== row._row.data.id);
                            if (hash.state != filteredArray.toString()) {
                                //hash.geo = filteredArray.toString();
                                goHash({'state':filteredArray.toString()});
                                return;
                            }
                        }
                    })
                    statetable.on("dataSorted", function(sorters, rows){
                        //sorters - array of the sorters currently applied
                        //rows - array of row components in their new order
                        const currentSorters = Array.isArray(sorters) ? sorters : [];
                        mapColorLastSorters = currentSorters;
                        const isCO2Sort = currentSorters.some(function(sorter){
                            return sorter && (sorter.field === "CO2" || sorter.field === "co2percap");
                        });
                        if (isCO2Sort) {
                            updateMapColors("geomap");
                        } else {
                            refreshSelectedGeoStyles("geomap");
                        }
                    });
                    function checkStateTableCheckbox(row, check) {
                        if (typeof row.getCell !== "function") {
                            console.warn("Invalid row object passed:", row);
                            return;
                        }

                        const cell = row.getCell(0);
                        if (!cell) {
                            console.warn("Cell not found in the first column of the row:", row);
                            return;
                        }

                        const cellElement = cell.getElement();
                        const checkbox = cellElement.querySelector("input[type='checkbox']");
                        if (checkbox) {
                            checkbox.checked = check;
                        }
                    }
                    statetable.on("rowClick", function(e, row) {
                        const hash = getHash();
                        if (hash.geoview == "countries") {
                            if (e.target.type === 'checkbox') {
                                e.stopPropagation();
                                return;
                            }
                            const countryCell = e.target.closest ? e.target.closest('.tabulator-cell') : null;
                            if (countryCell && countryCell.querySelector("input[type='checkbox']")) {
                                row.toggleSelect(); // Beside the checkbox: adds or removes, like the checkbox
                                checkStateTableCheckbox(row, row.isSelected());
                                return;
                            }
                            // Clicking the row selects only that country, as for states. The checkboxes add more.
                            const countryCode = row.getData()["Country"];
                            if (countryCode) {
                                setMultiple("countries", false);
                                const priorRows = statetable.getSelectedRows();
                                programmaticSelection = true;
                                statetable.deselectRow();
                                row.select();
                                programmaticSelection = false;
                                priorRows.concat([row]).forEach(r => checkStateTableCheckbox(r, r.isSelected())); // Only rows that changed
                                goHash({'country':countryCode});
                            }
                            return;
                        }
                        // The checkbox column adds states (rowSelected above), so clicks there are not row clicks.
                        // A click in that cell beside the checkbox toggles the checkbox.
                        if (e.target.type === 'checkbox') {
                            return;
                        }
                        const clickedCell = e.target.closest ? e.target.closest('.tabulator-cell') : null;
                        if (clickedCell && clickedCell.querySelector("input[type='checkbox']")) {
                            row.toggleSelect();
                            checkStateTableCheckbox(row, row.isSelected());
                            return;
                        }
                        const rowData = row.getData();
                        const stateId = rowData.id || rowData.State || rowData.state;
                        testAlert("statetable row clicked " + stateId);
                        if (stateId && stateId.length === 2) {
                            // Clicking the row selects only that state. The checkboxes add multiple states (rowSelected above).
                            setMultipleStates(false);
                            let rowHash = {'state':stateId};
                            if (geoviewAfterStateChoice(hash.geoview) !== hash.geoview) {
                                rowHash.geoview = ""; // Narrow: drop geoview=country
                            }
                            goHash(rowHash);
                        }
                    });
                }); // End waitForLayout
            }); // End wait for element #tabulator-statetable

        } else if (theState) { // EACH STATE'S COUNTIES

            consoleLog("LOAD TABULATOR (state counties) " + theState);

            waitForElm('#tabulator-geotable').then((elm) => {
                console.log("#tabulator-geotable available. State: " + hash.state + " element.scope: " + element.scope);
                const stateKey = theState.toUpperCase();
                if (geotableInitInProgress && geotableInitState === stateKey) {
                    return;
                }
                if (geotableIsBuilt && geotableInitState === stateKey) {
                    $("#tabulator-statetable").hide(); // Returning from the states or countries list
                    $("#tabulator-geotable").show();
                    return;
                }
                geotableInitInProgress = true;
                geotableInitState = stateKey;

                $("#tabulator-statetable").hide();
                $("#tabulator-geotable").show();

                // Wait for the container to have layout dimensions before creating Tabulator
                waitForLayout(elm).then(function() {

                // Prevented up-down scrolling:
                // maxHeight:"100%",

                // More filter samples
                // https://stackoverflow.com/questions/2722159/how-to-filter-object-array-based-on-attributes

                var columnArray;
                var rowData;
                // omitting titleFormatter:"rowSelection" in both of the following because browser gets overwhelmed.
                if (hash.geoview == "zip") {
                    columnArray = [
                        {formatter:"rowSelection", hozAlign:"center", headerHozAlign:"center", width:10, headerSort:false,
                            cellClick:function(e, cell){
                                testAlert("checkbox clicked");
                                e.stopPropagation();
                            }
                        },
                        {title:"ZIPCODE", field:"name"}
                    ];
                } else { // Counties
                    rowData = localObject.geo.filter(function(el){return el.state == theState.split(",")[0].toUpperCase();}); // load row data from array of objects
                    columnArray = [
                        {formatter:"rowSelection", hozAlign:"center", headerHozAlign:"center", width:10, headerSort:false,
                            cellClick:function(e, cell){
                                testAlert("checkbox clicked");
                                e.stopPropagation();
                            }
                        },
                        // See geoElement.pop etc above
                        {title:"County", field:"name", minWidth:140},
                        {title:"Pop", field:"pop", minWidth:50, hozAlign:"right", headerHozAlign: "right", headerSortStartingDir:"desc", sorter:"number", formatter:"money", formatterParams:{precision:false},formatter: function(cell, 
                        formatterParams) {
                            let value = formatCell(cell.getValue());
                            return value;
                        }},
                        {title:"CO<sub>2</sub>", field:"CO2", minWidth:80, hozAlign:"right", headerHozAlign: "right", sorter:"number", formatter: function(cell, formatterParams) {
                            if (cell.getValue() === '') {return}
                            let value = formatCell(cell.getValue());
                            return value;
                        }},
                        {title:"Per Person", field:"co2percap", minWidth:70, hozAlign:"right", headerHozAlign: "right", sorter:"number", formatter: function(cell, formatterParams) {
                            const rawValue = Number(cell.getValue());
                            if (isNaN(rawValue)) {return}
                            let value = rawValue.toFixed(2);
                            return value + " tons";
                        }},
                        {title:"Methane", field:"methane", minWidth:90, hozAlign:"right", headerHozAlign: "right", sorter:"number", formatter: function(cell, formatterParams) {
                            if (cell.getValue() === '') {return}
                            let value = formatCell(cell.getValue());
                            return value;
                        }},
                        {title:"Per Capita", field:"methanepercap", minWidth:90, hozAlign:"right", headerHozAlign: "right", sorter:"number", formatter: function(cell, formatterParams) {
                            const rawValue = Number(cell.getValue());
                            if (isNaN(rawValue)) {return}
                            return rawValue.toFixed(2);
                        }},
                        {title:"Sq Miles", field:"sqmiles", minWidth:90, hozAlign:"right", headerHozAlign: "right", sorter:"number", formatter: function(cell, formatterParams) {
                            let value = formatCell(cell.getValue());
                            return value;
                        }},
                    ];
                }
                currentRowIDs = [];
                if(hash.geo) {
                    currentRowIDs = hash.geo.split(',');
                }

                // Confirms rowData is available.
                console.log("showTabulatorList rowData: ");
                //alert(JSON.stringify(rowData, null, 2));
                console.log(rowData);
                if (location.host.indexOf('localhost') >= 0 && (!rowData || rowData.length === 0)) {
                    testAlert("geotable rowData is empty for state: " + theState);
                }

                // TO DO: Avoid this line to select counties throughout country.
                // Reduce to the current state
                rowData = rowData.filter(item => item.state === theState);
                //const rowData2 = rowData.filter(item => item.state.trim().toUpperCase() === "GA");
                //alert(JSON.stringify(rowData2, null, 2));

                geotableIsBuilt = false;
                const geotableInstance = new Tabulator("#tabulator-geotable", {
                    data:rowData,
                    layout:"fitColumns",      //fit columns to width of table
                    responsiveLayout:"hide",  //hide columns that dont fit on the table
                    //tooltips:true,          //show tool tips on cells
                    addRowPos:"top",          //when adding a new row, add it to the top of the table
                    history:true,             //allow undo and redo actions on the table
                    movableColumns:true,      //allow column order to be changed
                    resizableRows:true,       //allow row order to be changed
                    initialSort:[             //set the initial sort order of the data - NOT WORKING
                        {column:"pop", dir:"desc"},
                    ],
                    maxHeight:"500px", // For frozenRows
                    paginationSize:10000,
                    columns:columnArray,
                    movableRows:true,
                    autoResize:false,         //disable auto resize to prevent infinite loop
                });
                geotable = geotableInstance;

                geotableInstance.on("dataSorted", function(sorters, rows){
                    geotableLastSorters = Array.isArray(sorters) ? sorters : [];
                    mapColorLastSorters = geotableLastSorters;
                    testAlert("columns sorted");
                    //sorters - array of the sorters currently applied
                    //rows - array of row components in their new order
                    const isCO2Sort = geotableLastSorters.some(function(sorter){
                        return sorter && (sorter.field === "CO2" || sorter.field === "co2percap");
                    });
                    if (isCO2Sort) {
                        updateMapColors("geomap");
                    } else {
                        refreshSelectedGeoStyles("geomap");
                    }
                });

                /*
                geotable.on("rowSelected", function(row){
                    console.log("rowSelected " + row._row.data.id);
                    if (!currentRowIDs.includes(row._row.data.id)) {
                     currentRowIDs.push(row._row.data.id);
                    }
                    //if(hash.geo) {
                        //hash.geo = hash.geo + "," + currentRowIDs.toString();
                    //  hash.geo = hash.geo + "," + row._row.data.id;
                    //} else {
                    if (hash.geo != currentRowIDs.toString()) {
                        hash.geo = currentRowIDs.toString();
                        console.log("goHash rowSelected")
                        goHash({'geo':hash.geo});
                    }
                })
                geotable.on("rowDeselected", function(row){
                    currentRowIDs = currentRowIDs.filter(item => item !== row._row.data.id);
                    if (hash.geo != currentRowIDs.toString()) {
                        hash.geo = currentRowIDs.toString();
                        console.log("rowDeselected hash.geo " + hash.geo);
                        goHash({'geo':hash.geo});
                    }
                })
                */

                function checkFirstColumnCheckbox(row, check) {
                    if (typeof row.getCell !== "function") {
                        console.warn("Invalid row object passed:", row);
                        return;
                    }

                    const cell = row.getCell(0); // Access the first column cell
                    if (!cell) {
                        console.warn("Cell not found in the first column of the row:", row);
                        return;
                    }

                    const cellElement = cell.getElement(); // Access the cell's DOM element
                    const checkbox = cellElement.querySelector("input[type='checkbox']");
                    if (checkbox) {
                        checkbox.checked = check; // Set to true to check, false to uncheck
                        if(location.host.indexOf('localhost') >= 0) {
                            testAlert("Localhost - just used checkFirstColumnCheckbox");
                        }
                    } else {
                        console.warn("Checkbox not found in the first column cell:", cellElement);
                    }
                }

                // Scope click alerts to #tabulator-geotable only (bind once)
                if (!geotableClickHandlerBound) {
                    geotableClickHandlerBound = true;
                    $(document).on("click", "#tabulator-geotable", function(e){
                        const checkbox = e.target.closest("input[type='checkbox']");
                        if (checkbox) {
                            testAlert("checkbox clicked");
                            e.stopPropagation();
                            return;
                        }
                        const rowElement = e.target.closest(".tabulator-row");
                        if (rowElement) {
                            testAlert("row clicked");
                        }
                    });
                }

                geotableInstance.on("rowClick", function(e, row){
                    if (e.target.type === 'checkbox') {
                        if(location.host.indexOf('localhost') >= 0) {
                            testAlert("checkbox via rowClick - never gets called so probably okay to delete");
                        }
                        // Stop the row click event if the checkbox was directly clicked
                        e.stopPropagation();
                        //toggleCheckbox(row);
                    } else {
                        const countyCell = e.target.closest ? e.target.closest('.tabulator-cell') : null;
                        const countyId = row.getData().id;
                        if ((countyCell && countyCell.querySelector("input[type='checkbox']")) || !countyId) {
                            // Beside the checkbox: adds or removes, like the checkbox
                            row.toggleSelect();
                            checkFirstColumnCheckbox(row, row.isSelected());
                        } else {
                            // Clicking the row selects only that county, as for states. The checkboxes add more.
                            setMultiple("counties", false);
                            const priorRows = geotableInstance.getSelectedRows();
                            programmaticSelection = true;
                            geotableInstance.deselectRow();
                            row.select();
                            programmaticSelection = false;
                            priorRows.concat([row]).forEach(r => checkFirstColumnCheckbox(r, r.isSelected())); // Only rows that changed
                            currentRowIDs = [countyId];
                            hash.geo = countyId;
                            goHash({'geo':countyId});
                        }
                    }

                    // rowClick is called at end of sequence, so triggering updateMapColors
                    const isCO2Sort = geotableLastSorters.some(function(sorter){
                        return sorter && (sorter.field === "CO2" || sorter.field === "co2percap");
                    });
                    if (isCO2Sort) {
                        updateMapColors("geomap");
                    }
                });

                // Function to toggle checkbox and update row selection
                function toggleCheckbox(row) {
                    if (row.isSelected()) {
                        row.deselect();
                    } else {
                        row.select();
                    }
                }

                // Row selection handler
                geotableInstance.on("rowSelected", function(row){
                    console.log("geotable rowSelected " + row._row.data.id + " (programmatic: " + programmaticSelection + ")");
                    if (!currentRowIDs.includes(row._row.data.id)) {
                        //alert("Add to geo in url hash: " + row._row.data.id)
                        // Updates geo in url hash
                        currentRowIDs.push(row._row.data.id);
                    }
                    
                    if (!programmaticSelection && currentRowIDs.length > 1) {
                        setMultiple("counties", true); // Second checkbox checked
                    }
                    // Only trigger goHash if this is a user-initiated selection, not programmatic
                    if (!programmaticSelection && hash.geo != currentRowIDs.toString()) {
                        hash.geo = currentRowIDs.toString();
                        //alert("goHash rowSelected " + hash.geo);
                        //alert("rowSelected currentRowIDs call goHash " + currentRowIDs.toString());
                        goHash({'geo':hash.geo});
                    }
                });

                // Row deselection handler
                geotableInstance.on("rowDeselected", function(row){
                    currentRowIDs = currentRowIDs.filter(item => item !== row._row.data.id);
                    console.log("rowDeselected. Remaining currentRowIDs: " + currentRowIDs.toString() + " (programmatic: " + programmaticSelection + ")");
                    
                    // Only trigger goHash if this is a user-initiated deselection, not programmatic
                    if (!programmaticSelection && hash.geo != currentRowIDs.toString()) {
                        // Why is currentRowIDs incorrect? (blank)
                        hash.geo = currentRowIDs.toString();
                        goHash({'geo':hash.geo}); // Reapplies selections to map (otherwise map reverts to chlorpleth)
                    }
                });


                consoleLog("Before Update Map Colors Tabulator list displayed. State: " + theState);

                // Manually redraw geotable after build since autoResize is disabled
                geotableInstance.on("tableBuilt", function() {
                    geotableIsBuilt = true;
                    geotableInitInProgress = false;
                    geotableInstance.redraw(true); // Force full redraw
                    $("#tabulator-geotable").show();
                    if (!$("#tabulator-geotable").is(':visible')) {
                        $("#geoPicker").show();
                        $("#geoListHolder").show();
                        $(".geoListCounties").show();
                        $("#tabulator-geotable").show();
                    }
                    if (!geotableVisibilityForced && hash.geoview === "state") {
                        geotableVisibilityForced = true;
                        $("#geoPicker").show();
                        $("#geoListHolder").show();
                        $(".geoListCounties").show();
                        $("#tabulator-geotable").show();
                    }
                    if (location.host.indexOf('localhost') >= 0) {
                        testAlert(
                            "geotable tableBuilt - visible: " + $("#tabulator-geotable").is(':visible') +
                            " | geoPicker: " + $("#geoPicker").is(':visible') +
                            " | geoListCounties: " + $(".geoListCounties").is(':visible')
                        );
                    }
                });

                if(hash.geo) {
                    let currentGeoIDs = hash.geo.split(',');
                    geotableInstance.on("tableBuilt", function() {
                        //alert("currentGeoIDs " + currentGeoIDs)
                        geotableInstance.selectRow(currentGeoIDs); // Uses "id" of incoming rowData, which is the fips geo value. US01097,US01098
                    });
                }

            }); // End waitForLayout
            }); // End wait for element #tabulator-geotable
        }
    } else {
      console.log("Tabulator JS not available after loadTabulator() resolved for " + element.scope);
    }
    }); // End loadTabulator().then()
}
function updateSelectedTableRows(geo, geoDeselect, attempts) {

    // Loop until geotable.getRows is available (about 10 times)
    // This functions DOES NOT cause bug that redirects off geoview and geo from
    // Texas link and others: http://localhost:8887/io/

    console.log("updateSelectedTableRows"); // Got called when removing everything from localsite.js include. Occurs 10 times here: http://localhost:8887/explore/locations/#geo=US13251
                    
    let hash = getHash();
    if (!hash.state) {
        console.log("ALERT - A state value is needed in the URL")
    } else {
        const geotableInstance = getGeoTableInstance();
        const canUseTable = geotableInstance && typeof geotableInstance.getRows === "function" && geotableIsBuilt;
        if (canUseTable) {
            //alert("geotable.getRows === function")
            // #tabulator-geotable
            //geotable.selectRow(geotable.getRows().filter(row => row.getData().name.includes('Ba')));
            
            // Set flag to indicate programmatic selection (don't trigger goHash)
            programmaticSelection = true;
            
            if (geo) {
                $.each(geo.split(','), function(index, value) {
                    console.log("geo value: " + value);
                    //geotable.selectRow(geotable.getRows().filter(row => row.getData().id == value));
                    geotableInstance.selectRow(value);
                });
            }
            if (geoDeselect) {
                $.each(geoDeselect.split(','), function(index, value) {
                    console.log("geoDeselect: " + value);
                    //geotable.deselectRow(geotable.getRows().filter(row => row.getData().id == value));

                    // Preferable if we have the row's actual ID value
                    geotableInstance.deselectRow(value); // Pass the row ID directly
                });
            }
            
            // Reset flag after programmatic selections are complete
            programmaticSelection = false;
            // Row Display Test - scroll down to see which rows were not initially in DOM.
            //$('.tabulator-row input:checkbox').css('display', 'none');

            //var selectedRows = ; //get array of currently selected row components.
            let county_names = []
            $.each(geotableInstance.getSelectedRows(), function(index, value) {
                // TODO - Group by state
                county_names.push(value._row.data.name.split(",")[0].replace(" County",""));
                //if (geoDeselect.length && ) {

                //}
            });
            console.log("county_names from geotable{} set by current tabulator: " + county_names.toString());
            $(".counties_title").text(county_names.toString().replaceAll(",",", "));
        } else {
          geotablePendingSelection = geo || "";
          geotablePendingDeselect = geoDeselect || "";
          if (!geotablePendingListener) {
            geotablePendingListener = true;
            waitForElm('#tabulator-geotable').then(() => {
              const pendingInstance = getGeoTableInstance();
              if (!pendingInstance) {
                geotablePendingListener = false;
                return;
              }
              if (geotableIsBuilt && typeof pendingInstance.getRows === "function") {
                updateSelectedTableRows(geotablePendingSelection, geotablePendingDeselect, 0);
                geotablePendingListener = false;
                return;
              }
              pendingInstance.on("tableBuilt", function() {
                updateSelectedTableRows(geotablePendingSelection, geotablePendingDeselect, 0);
                geotablePendingListener = false;
              });
            });
          }
        }
    }
}

// Checks the hash's states in the states list (#tabulator-statetable, indexed by State) and unchecks the others,
// as updateSelectedCountryRows() does for countries. Not when the table holds the countries list.
function updateSelectedStateRows(hash) {
    const table = getStateTableInstance();
    if (!table || typeof table.getRows !== "function" || table.options.index !== "State") return;
    const states = hashStateList(hash).map(st => st.toUpperCase());
    const deselect = table.getSelectedData().map(row => row.State).filter(st => !states.includes(st));
    programmaticSelection = true;
    if (deselect.length) table.deselectRow(deselect);
    const select = states.filter(st => table.getRow(st)); // Rows in the list (not "all" or unknown codes)
    if (select.length) table.selectRow(select);
    programmaticSelection = false;
}

function updateSelectedCountryRows(countryList, countryDeselect) {
    const table = getStateTableInstance();
    if (!table || typeof table.getRows !== "function") {
        waitForElm('#tabulator-statetable').then(() => {
            const pendingTable = getStateTableInstance();
            if (pendingTable) {
                pendingTable.on("tableBuilt", function() {
                    updateSelectedCountryRows(countryList, countryDeselect);
                });
            }
        });
        return;
    }
    programmaticSelection = true;
    if (countryList) {
        const current = countryList.split(",").filter(Boolean);
        if (current.length) {
            table.selectRow(current);
        }
    }
    if (countryDeselect) {
        const removeList = countryDeselect.split(",").filter(Boolean);
        if (removeList.length) {
            table.deselectRow(removeList);
        }
    }
    programmaticSelection = false;
}

function updateMapColorsOld(whichmap) {
    waitForElm('#' + whichmap + " .leaflet-pane").then((elm) => {
        //alert("updateMapColors #" + whichmap)
        let hash = getHash();
        let layerName = hash.state.split(",")[0].toUpperCase() + " Counties";
        var sortedData = geotable.getData("active").map(function(row) {
            return row.location;
        });
        console.log("layerName " + layerName); // The checkable layer residing in the legend.

        if (location.host.indexOf('localhost') >= 0) {
            // Add color to this log
            //alert("To debug: Cannot read properties of undefined (reading 'eachLayer')")

            // Prevents error in subsequent line
            //waitForVariable('geoOverlays[layerName]', function() {

                // Make red

                // Working. If it stops working, check if we need to wait for geoOverlays[layerName]
                geoOverlays[layerName].eachLayer(function(layer) {
                    var location = layer.feature.properties.COUNTYFP; // Assuming 'name' property in GeoJSON
                    alert("location: " + location)
                    var index = sortedData.indexOf(location);
                    var colorIntensity = index >= 0 ? (index / sortedData.length) * 360 : 0; // Adjust color intensity based on position
                    // Makes the background transparent pink instead of blue. All turn back to blue when clicking.
                    layer.setStyle({ fillColor: "hsl(" + colorIntensity + ", 100%, 50%)" });
                });
            //});
        }
    });
}
function updateMapColors(whichmap) {
    waitForElm('#' + whichmap + " .leaflet-pane").then((elm) => {
        
        let hash = getHash();
        const selectedGeoList = hash.geo ? hash.geo.split(",") : [];
        const selectedCountryList = hash.country ? hash.country.split(",") : [];
        if (hash.geo) {
            testAlert("updateMapColors: applying choropleth to selected geo values: " + hash.geo);
        }
        let layerName = "States";
        let validRows = [];
        let colorBy = "CO2";
        let legendTitle = "CO<sub>2</sub> Emissions"
        if (hash.state && hash.geoview != "country") {
            //console.log("localObject.geo")
            //console.log(localObject.geo)
            validRows = localObject.geo.filter(d => !isNaN(Number(d.CO2)));
            layerName = hash.state.split(",")[0].toUpperCase() + " Counties";
        } else if (hash.geoview == "countries") {
            validRows = localObject["countries"].filter(d => !isNaN(Number(d.CO2)));
            layerName = "Countries";
            colorBy = "co2percap";
            legendTitle = "CO<sub>2</sub> Per Person"
            //colorBy = "Population";
        } else {
            //console.log("localObject['country-us']");
            //console.log(localObject["country-us"]);
            validRows = localObject["country-us"].filter(d => !isNaN(Number(d.CO2)));
        }
        // Convert co2 to numbers and filter valid rows
        const minCO2 = Math.min(...validRows.map(d => Number(d[colorBy])));
        const maxCO2 = Math.max(...validRows.map(d => Number(d[colorBy])));

        // Map a value to a color in the blue range
        function getColor(co2) {
            //console.log("co2: ");
            //console.log(co2);
            const co2Value = Number(co2);
            if (isNaN(co2Value)) {
                return `hsl(210, 100%, 95%)`; // Lightest blue for missing/invalid co2
            }
            const intensity = (co2Value - minCO2) / (maxCO2 - minCO2); // Normalize to [0, 1]
            // const blueShade = 240 - (intensity * 120); // Adjust blue hue from 240 (light) to 120 (dark)
            const lightness = 95 - (intensity * 75); // Adjust lightness from 95% (light) to 20% (dark)
            return `hsl(210, 100%, ${lightness}%)`;
        }

        // From topojson file (differs from file for Tabulator)

        // BUGBUG - When state included with geoview=country
        // http://localhost:8887/community/start/maps/#geoview=country&state=GA
        
        // Check if geoOverlays[layerName] exists before calling eachLayer
        if (geoOverlays[layerName]) {
            let selectedRecoloredCount = 0;
            geoOverlays[layerName].eachLayer(function (layer) {
            const location = layer.feature.properties.COUNTYFP; // Match GeoJSON property
            const stateFP = layer.feature.properties.STATEFP;
            //alert("locationA: " + location)
            //console.log("layer.feature.properties")
            //console.log(layer.feature.properties)
            let data = [];
            let fullLocation = layer.feature.properties.name; // State name
            const countryAlpha2 = layer.feature.properties["Alpha-2"];
            
            if (location) {
                fullLocation = "US" + stateFP + location;
                data = localObject.geo.find(row => row.id === fullLocation);
            } else if (hash.geoview == "countries") {
                if (selectedCountryList.length && (!countryAlpha2 || !selectedCountryList.includes(countryAlpha2))) {
                    layer.setStyle({
                        fillColor: '#ccc',
                        fillOpacity: 0.1,
                        color: '#77a',
                        weight: 1
                    });
                    return;
                }
                //console.log("fullLocation: " + fullLocation)
                if(fullLocation=="United States of America") fullLocation = "United States";
                if(fullLocation=="Republic of the Congo") fullLocation = "Congo [Republic]";
                if(fullLocation=="Democratic Republic of the Congo") fullLocation = "Congo [DRC]";
                if(fullLocation=="United Republic of Tanzania") fullLocation = "Tanzania";
                data = localObject["countries"].find(row => row.CountryName === fullLocation);
            } else {
                // For state, using row.name rather than row.id
                data = localObject["country-us"].find(row => row.StateName === fullLocation);
            }
            //console.log("fullLocation");
            //console.log(fullLocation);

            // BUGBUG - for states, capitalize data.CO2
            if (data) {
                layer.setStyle({
                    fillColor: getColor(data[colorBy]),
                    fillOpacity: 0.7,
                    color: '#77a',
                    weight: 1
                });
            } else {
                layer.setStyle({
                    fillColor: '#ccc', // Default color for missing data
                    fillOpacity: 0.5,
                    color: '#77a',
                    weight: 1
                });
            }

            if (selectedGeoList.length && fullLocation && selectedGeoList.includes(fullLocation)) {
                selectedRecoloredCount += 1;
            }
        });
        if (selectedGeoList.length) {
            testAlert("updateMapColors: recolored " + selectedRecoloredCount + " selected boundary areas in " + layerName);
        }
        } else {
            console.log("WARN: geoOverlays[" + layerName + "] is undefined, skipping eachLayer processing");
        }

        // Add a legend only when sorting by CO2 in the active tabulator
        const isCO2Sort = mapColorLastSorters.some(function(sorter){
            return sorter && (sorter.field === "CO2" || sorter.field === "co2percap");
        });
        if (isCO2Sort) {
            addLegendToMap(minCO2, maxCO2, whichmap, legendTitle);
        }
    });
}

function refreshSelectedGeoStyles(whichmap) {
    let hash = getHash();
    let layerName = "States";
    if (hash.state && hash.geoview != "country") {
        layerName = hash.state.split(",")[0].toUpperCase() + " Counties";
    } else if (hash.geoview == "countries") {
        layerName = "Countries";
    }
    if (geoOverlays[layerName]) {
        geoOverlays[layerName].setStyle(styleShape);
    }
    showGeomapChoroplethLegend(whichmap); // Removes the legend unless a choropleth was sent
}
function addLegendToMap(minCO2, maxCO2, whichmap, legendTitle, colorFor, gradeValues) { // colorFor(value) and gradeValues (the values to list) are optional, for choropleths
    // Get the map container
    const mapContainer = document.querySelector(`#${whichmap}`);
    if (!mapContainer) return;

    // Remove existing legend if present
    const existingLegend = mapContainer.querySelector('.info.legend');
    if (existingLegend) {
        existingLegend.remove();
    }

    // Create a new legend
    const legend = document.createElement('div');
    legend.id = whichmap + 'Legend'; // e.g. geomapLegend
    legend.className = 'info legend';

    const grades = gradeValues ? gradeValues.length - 1 : 8; // Number of legend segments
    const step = (maxCO2 - minCO2) / grades;

    let labels = [];
    for (let i = 0; i <= grades; i++) {
        let value = gradeValues ? gradeValues[i] : minCO2 + (i * step);
        if (!gradeValues && Math.abs(value) < step / 1e6) value = 0; // Rounding when the range crosses zero
        const intensity = (value - minCO2) / (maxCO2 - minCO2);
        const lightness = 95 - (intensity * 75);
        const color = colorFor ? colorFor(value) : `hsl(210, 100%, ${lightness}%)`;
        // Math.round(value)
        labels.push(
            `<i style="background:${color}"></i> ${formatCell(value)}`
        );
    }

    labels.push(`<i style="background:${colorFor ? '#ccc' : 'hsl(210, 100%, 95%)'}"></i> No Data`);

    legend.innerHTML = `<h4>` + legendTitle + `</h4>` + labels.join('<br>');

    // Append the legend to the map container
    mapContainer.appendChild(legend);
    makeLegendDraggable(legend, whichmap);
}

// Dragged legend positions reside in localStorage by map (localsiteLegend_geomap), so the legend returns
// to where it was moved after redraws and page loads. It can be dragged partly below the map's bottom edge,
// with legendVisibleHeight left in sight to drag it back.
const legendVisibleHeight = 30;
function legendPosition(whichmap) {
    try {
        return JSON.parse(localStorage.getItem('localsiteLegend_' + whichmap));
    } catch (e) {
        return null;
    }
}
function makeLegendDraggable(legend, whichmap) {
    const mapContainer = legend.parentNode;
    // Kept within the map, apart from the bottom
    function placeLegend(left, top) {
        left = Math.max(0, Math.min(left, mapContainer.clientWidth - legend.offsetWidth));
        top = Math.max(0, Math.min(top, mapContainer.clientHeight - legendVisibleHeight));
        legend.style.left = left + "px";
        legend.style.top = top + "px";
        return {left: left, top: top};
    }
    const saved = legendPosition(whichmap);
    if (saved && typeof saved.left === "number" && typeof saved.top === "number") {
        placeLegend(saved.left, saved.top);
    }
    if (typeof L !== "undefined") {
        L.DomEvent.disableClickPropagation(legend); // Dragging the legend doesn't pan the map
        L.DomEvent.disableScrollPropagation(legend);
    }
    legend.addEventListener("pointerdown", function(event) {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const offsetX = event.clientX - legend.offsetLeft;
        const offsetY = event.clientY - legend.offsetTop;
        legend.setPointerCapture(event.pointerId);
        let position = null;
        function onMove(event) {
            position = placeLegend(event.clientX - offsetX, event.clientY - offsetY);
        }
        function onUp(event) {
            legend.releasePointerCapture(event.pointerId);
            if (position) {
                try {
                    localStorage.setItem('localsiteLegend_' + whichmap, JSON.stringify(position));
                } catch (e) {}
            }
            legend.removeEventListener("pointermove", onMove);
            legend.removeEventListener("pointerup", onUp);
            legend.removeEventListener("pointercancel", onUp);
        }
        legend.addEventListener("pointermove", onMove);
        legend.addEventListener("pointerup", onUp);
        legend.addEventListener("pointercancel", onUp);
    });
}

// Choropleth on the location map sent from another script, e.g. CO2e Mt for US states from the #tabulator-energytable
// in profile/js/state-energy.js, or a timeline dataset from earthscape.js. styleShape() reads it, so the colors also apply
// when the shapes load after the data. valuesByLocation: {GA: 42.0, ...}, or null to remove.
// The info box shows the description (the meaning of legendTitle) when not hovering, and a location's value when hovering over it.
// The #geomapPer dropdown shows the Total, Per capita or Per 1000 sq mi, from the Population and SqMiles columns of
// #tabulator-statetable (localObject["country-us"]). measures (optional) sets the title, description and scale of each:
// {percapita: {title: "CO2e tons per person", description: "...", scale: 1e6}, perarea: {...}}
// options (optional): {view: "states"} is the default, with values by state (GA). "countries" has values by 3-character
// country code (USA), and "counties" by 5-digit FIPS (13121). Only "states" can have the #geomapPer dropdown, which
// {hidePer: true} leaves out. {diverging: true} colors increases blue and decreases orange, from zero.
// {rankSkewed: true} shades by rank when a few large values would leave the other locations nearly the same color.
// {top: "ME"} outlines a location. {details: {GA: "text"}} replaces the value shown when hovering.
var geomapChoropleth = null;
function setGeomapChoropleth(whichmap, valuesByLocation, legendTitle, description, measures, options) {
    const priorView = geomapChoropleth ? geomapChoropleth.view : "states";
    geomapChoropleth = null;
    if (valuesByLocation) {
        options = options || {};
        const view = options.view || "states";
        // States are by FIPS number, the id of each shape in map/topo/states-10m.json. See geomapChoroplethKey().
        const keyFor = location => view == "states" ? localObject.us_stateIDs[location.toUpperCase()] : location;
        const totals = {};
        Object.keys(valuesByLocation).forEach(function(location) {
            const value = Number(valuesByLocation[location]);
            const key = keyFor(location);
            if (key && valuesByLocation[location] !== null && !isNaN(value)) totals[key] = value;
        });
        if (Object.keys(totals).length) {
            measures = measures || {};
            const details = {};
            Object.keys(options.details || {}).forEach(location => details[keyFor(location)] = options.details[location]);
            geomapChoropleth = {whichmap: whichmap, view: view, totals: totals, details: details, hidePer: !!options.hidePer || view != "states",
                rankSkewed: !!options.rankSkewed, diverging: !!options.diverging, topKey: options.top ? String(keyFor(options.top)) : null, measures: {
                total: {title: legendTitle, description: description, scale: 1},
                percapita: Object.assign({title: legendTitle + " per person", description: description, scale: 1}, measures.percapita),
                perarea: Object.assign({title: legendTitle + " per 1000 sq mi", description: description, scale: 1000}, measures.perarea)
            }};
        }
    }
    refreshGeomapChoropleth(whichmap, priorView);
}
// The shapes the map shows for the hash: countries, states, or the counties of the hash's state
function geomapView(hash) {
    if (hash.geoview == "countries") return "countries";
    if (hash.geoview == "country") return "states";
    return hash.state && (hash.geoview == "state" || hash.geoview == "county") ? "counties" : "";
}
function geomapChoroplethShown() {
    return !!geomapChoropleth && geomapView(getHash()) == geomapChoropleth.view;
}
// A shape's key in geomapChoropleth.values. Null when the choropleth isn't showing, or is for other shapes
// (such as the states layer, while the countries are colored).
function geomapChoroplethKey(feature) {
    if (!geomapChoroplethShown()) return null;
    const props = feature.properties;
    const featureView = props.COUNTYFP ? "counties" : ("Alpha-2" in props) ? "countries" : "states";
    if (featureView != geomapChoropleth.view) return null;
    return String(featureView == "counties" ? props.STATEFP + props.COUNTYFP : featureView == "states" ? Number(feature.id) : feature.id);
}
function geomapLayersFor(view) {
    return Object.keys(geoOverlays).filter(name => geoOverlays[name]
        && (view == "countries" ? name == "Countries" : view == "counties" ? name.endsWith(" Counties") : name == "States"))
        .map(name => geoOverlays[name]);
}
// Sets the values shown (values, min, max, legendTitle and description) for the #geomapPer choice, then restyles the map
function refreshGeomapChoropleth(whichmap, priorView) { // priorView (optional) also restyles the shapes colored before
    const choropleth = geomapChoropleth;
    if (choropleth) {
        const per = (!choropleth.hidePer && $("#geomapPer").val()) || "total";
        const measure = choropleth.measures[per] || choropleth.measures.total;
        let values = choropleth.totals;
        if (per != "total") {
            values = {};
            (Array.isArray(localObject["country-us"]) ? localObject["country-us"] : []).forEach(function(row) {
                const stateID = localObject.us_stateIDs[row.State];
                const divisor = Number(per == "percapita" ? row.Population : row.SqMiles);
                if (choropleth.totals[stateID] !== undefined && divisor > 0) {
                    values[stateID] = choropleth.totals[stateID] * measure.scale / divisor;
                }
            });
        }
        const list = Object.values(values);
        Object.assign(choropleth, {values: values, legendTitle: measure.title, description: measure.description,
            min: list.length ? Math.min(...list) : 0, max: list.length ? Math.max(...list) : 0});
        if (choropleth.diverging) { // The scale includes zero, where the colors meet
            choropleth.min = Math.min(0, choropleth.min);
            choropleth.max = Math.max(0, choropleth.max);
        }
        // Shading by rank: the sizes in order (distances from zero when diverging), when the middle one is within
        // the lowest or highest 15% of the range. Null shades evenly from min to max.
        const sizes = list.map(value => choropleth.diverging ? Math.abs(value) : value).sort((a, b) => a - b);
        const lowest = choropleth.diverging ? 0 : choropleth.min;
        const middle = sizes.length > 2 ? (sizes[Math.floor(sizes.length / 2)] - lowest) / (sizes[sizes.length - 1] - lowest) : 0.5;
        choropleth.ranks = choropleth.rankSkewed && (middle < 0.15 || middle > 0.85) ? sizes : null;
        // The legend's values: evenly spaced, unless shading by rank
        const ordered = list.slice().sort((a, b) => a - b);
        choropleth.grades = choropleth.ranks
            ? [...new Set([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ordered[Math.round(i / 8 * (ordered.length - 1))]))] : null;
    }
    const views = new Set([priorView, choropleth ? choropleth.view : ""].filter(Boolean));
    views.forEach(view => geomapLayersFor(view).forEach(layers => layers.setStyle(styleShape)));
    showGeomapChoroplethLegend(whichmap);
    if (mapInfoControl && mapInfoControl._div && !mapInfoHovering) {
        mapInfoControl.update(); // The meaning of the colors, shown when not hovering
    }
}
$(document).on("change", "#geomapPer", function() {
    if (geomapChoropleth) refreshGeomapChoropleth(geomapChoropleth.whichmap);
});
function showGeomapChoroplethLegend(whichmap) {
    const mapContainer = document.querySelector(`#${whichmap}`);
    const layers = geomapChoroplethShown() && geomapChoropleth.whichmap == whichmap ? geomapLayersFor(geomapChoropleth.view) : [];
    const shown = layers.length > 0;
    $("#geomapPer").toggle(!!shown && !geomapChoropleth.hidePer);
    if (shown) {
        addLegendToMap(geomapChoropleth.min, geomapChoropleth.max, whichmap, geomapChoropleth.legendTitle, geomapChoroplethColor, geomapChoropleth.grades);
        if (geomapChoropleth.topKey) { // Its outline shows above the neighboring shapes
            layers.forEach(group => group.eachLayer(function(layer) {
                if (layer._map && geomapChoroplethKey(layer.feature) === geomapChoropleth.topKey) layer.bringToFront();
            }));
        }
    } else if (mapContainer && mapContainer.querySelector('.info.legend')) {
        mapContainer.querySelector('.info.legend').remove();
    }
}
// Blue from light (min) to dark (max), as in addLegendToMap()
function choroplethColor(value, min, max) {
    const intensity = max > min ? (value - min) / (max - min) : 1;
    return `hsl(210, 100%, ${95 - (intensity * 75)}%)`;
}

// The color for a value in the current choropleth. When diverging, the same distance from zero has the same strength:
// blue for increases and orange for decreases.
function geomapChoroplethColor(value) {
    const {min, max, diverging, ranks} = geomapChoropleth;
    const size = diverging ? Math.abs(value) : value;
    const rank = ranks ? ranks.findIndex(other => other >= size) / (ranks.length - 1) : null; // 0 to 1, equal values share a rank
    if (!diverging) return rank === null ? choroplethColor(value, min, max) : choroplethColor(rank, 0, 1);
    const largest = Math.max(Math.abs(min), Math.abs(max));
    const intensity = rank !== null ? rank : largest ? size / largest : 0;
    return value < 0 ? `hsl(25, 100%, ${95 - (intensity * 60)}%)` : `hsl(210, 100%, ${95 - (intensity * 60)}%)`;
}

// To remove, or use as fallback
function applyStupidTable(count) {
    console.log("applyStupidTable attempt " + count);

    if ($.fn.stupidtable) { // Prevents TypeError: $(...).stupidtable is not a function
        console.log("Table function available. Count " + count);
        //$("table").stupidtable();
        
        $("#county-table").stupidtable();
        //$("table2").stupidtable();
    } else if (count <= 100) {
        setTimeout( function() {
            applyStupidTable(count+1);
        }, 10 );
    } else {
        console.log("applyStupidTable attepts exceeded 100.");
    }
}

function activateMyLocation(limitByDistance) {
    $('#latLonFields').show();
    getLatLonFromBrowser(limitByDistance);
}
function getLatLonFromBrowser(limitByDistance) {
    // For when Leafet/Carto map is not in use.
    consoleLog("Refresh Latitude and Longitude");
    //if (chkGeoPosition) {
        // Get latitude and longitude
        $("#currentButtons").hide();
        if (navigator.geolocation) { // Browser supports lookup
            //Show loading icon
            $("#loadingLatLon").html('<div style="margin:0 10px 10px 0; padding-left:6px"><img src="https://map.georgia.org/explore/img/icons/loading-sm.gif" alt="Geo Loading" title="Geo Loading" style="width:18px;float:left;margin:14px 6px 0 0" /><div style="float:left;line-height:28px">Loading GeoLocation</div></div>');
            $("#loadingLatLon").show();

            navigator.geolocation.getCurrentPosition(function (position) {
                consoleLog(position.coords.latitude.toFixed(3));
                $("#lat").val(position.coords.latitude.toFixed(3));
                $("#lon").val(position.coords.longitude.toFixed(3));
                $(".mylat").val(position.coords.latitude.toFixed(3));
                $(".mylon").val(position.coords.longitude.toFixed(3));
                if (limitByDistance) { // Shows points within distance in dropdown menu.
                    consoleLog("limitByDistance");
                    distanceSearchType = 'latlon';
                    $("#currentButtons").show();
                    $('.searchText').show();
                    $('.goSearch').trigger("click");
                }
                $("#loadingLatLon").html('<div style="margin-right:10px"><img src="https://map.georgia.org/explore/img/icons/loading-sm.gif" alt="Geo Loading" title="Geo Loading" style="width:18px;float:left;margin:6px 6px 0 0" /><div style="float:left;line-height:40px">Recentering map</div></div>');
                setTimeout(function(){
                    $("#loadingLatLon").hide();
                }, 5000);
                
            }, function (error) {
                consoleLog(error);
                console.log('geolocation error occurred. Error code: ' + error.code);
                $("#loadingLatLon").html('Unable to fetch your geolocation.');
                $('.searchText').hide();

                // error.code 2 occurred when disconnected.
                //alert(error.code);
                //loadPageAsync(jsonFile);       
            });
            //alert('Break page'); // CAUTION - Putting an alert here breaks page.
        }
        if (!$("#lat").val()) {
            //alert("Approve geocoding at the top of your browser.");
        }
        //chkGeoPosition = false;
    //}
}


function hideLocationFilters() {
    $("#distanceField").hide();
    //$(".currentCities").hide(); // Avoid hiding when clicking addCity
    $("#zipFields").hide();
}
function removeCityFilter() {
    $('.cityTitleText').text("");
    $('.currentCities').hide();
    //$('.hideMainMenu').trigger("click");
    $(".cityCB").prop('checked', false);
    // Also need to update URL.
}
function hideLocationsMenu() {
    $('.listHolder').hide();
}
function populateCityList(callback) {
    //$(".menuPanel").hide(); // Also called from loadStateCounties
    $(".countyList").hide();

    if ($('.cityList').length > 0) { // Already populated
        return;
    }
    console.log("cityList");
    var file = webrootPath("/team/projects/map/cities.csv");
    $.get(file, function(data) {
        var cityList;
        var lines = data.split('\n');

        var n = $('<div class="sideSelectList cityList"></div>');      
        //n.append('<label for="county-' + r[columnName] + '" class="countyLabel"><input type="checkbox" class="countyCB" name="countyCB" id="county-' + r[columnName] + '" value="' + r[columnName] + '" economic_region="' + r["economic_region"] + '" wia_region="' + r["wia_region"] + '">' + r[columnName] + ' County</label>');
        //$('.countyList').append(n);

        $.each(lines, function (lineNo, line) {
            var items = line.split(',');
            //cityList +=  + "," + items[2] + "<br>";
            if (lineNo > 0 && items[1]) {
                n.append('<label for="city-' + items[1].toLowerCase() + '"><input type="checkbox" class="cityCB" name="cityCB" id="city-' + items[1].toLowerCase() + '" value="' + items[1].toLowerCase() + '" data-latitude="' + items[2] + '" data-longitude="' + items[3] + '">' + items[1] + '</label><br>');
            }
        });
        $(".listHolder").append(n);

        // We avoid showing .listHolder here because sometime list is populated without displaying.
        $('.cityList :checkbox').change(function () {
            $('#goSearch').trigger("click");
        });
        $('.cityText').click(function(event) {
            locationFilterChange("city");          
        });
        callback('done');
    });
}


// UPPER ("extra" in display)
// Some may go in search-display.js

function SearchFormTextCheck(t, dirn) {
    if (dirn == 1 && t.value == "") {
        t.value = "";
        $(".fieldSelector").show();
        //console.log('boo');
    }
    //return false;
    event.stopPropagation();
}

function SearchEnter(event1) {
    // Enter in #keywordsTB (map/filter.html) runs the search, as the GO button does
    if (event1.key === "Enter" && event1.target && event1.target.id === "keywordsTB") {
        $('.autocomplete-results[data-autocomplete-owner="keywordsTB"]').empty(); // Close the suggestions
        $("#goSearch").trigger("click");
    }
}
function isInt(value) {
  var x;
  return isNaN(value) ? !1 : (x = parseFloat(value), (0 | x) === x);
}
String.prototype.split2 = function(separator) {
    return this == "" ? [] : this.split(separator); // Avoid returning 1 when null.
}
function displayRow(rowArray) {
    // NOT USED?
    // <input name='contact' type='checkbox' value='" + rowArray[0] + "'> 
    $("#mainList").append( "<div><div><div style='float:right'>Add</div>" + rowArray[0] + "</div><div><b class='exporter'>Export Categories: </b><span class='exporter'> " + rowArray[2] + "</span></div><div>" + rowArray[3] + "</div><div>" + rowArray[4] + "</div><div><b>Product HS Codes: </b>" + rowArray[5] + "</div></div>");
    //<div>" + rowArray[6] + "</div><div>" + rowArray[7] + "</div>
}

var dataSet = [];

function displayListX() {
    console.log("displayList");
    var matchCount = 0;

    $("#mainList").html("");
    for(var i = 0; i < dataSet.length; i++) {
        if (i > 2) {
            //if (entry[0] > (startRange*100) && entry[0] < (endRange*100+99)) {
                matchCount++;
                // <input name='contact' type='checkbox' value='" + dataSet[i][0] + "'> 
                $("#mainList").append( "<div><div style='float:right'>Add<div></div>" + dataSet[i][0] + "</div><div><b class='exporter'>Export Categories: </b><span class='exporter'> " + dataSet[i][2] + "</span></div><div><b>Description: </b>" + dataSet[i][3] + "</div>");
                $("#mainList").append( "<div><b>Product HS Codes: </b>" + dataSet[i][5] + "</div></div>");
                    //<div>" + dataSet[i][6] + "</div><div>" + dataSet[i][7] + "</div>
            //}
        }
        if (matchCount > 0) {
            $("#resultsPanel").show();
        }
     }
     if (matchCount > 0) {
        $("#resultsPanel").show();
    }
}

function changeCat(catTitle) {
    if (catTitle) {
        catTitle = catTitle.replace(/_/g, ' ');
    }
    //$('#catSearch').val(catTitle);
    //alert("changeCat catTitle1 " + catTitle)
    $('#catSearchText').text(catTitle);
    $('#items').prop("checked", true); // Add front to parameter name.

    $('.catList > div').removeClass('catListSelected');

    // Side nav with title attribut
    if (catTitle) {
        $('.catList div[ title="' + catTitle + '" ]').addClass("catListSelected");
    } else {
        $('.catList .all_categories').addClass('catListSelected');
    }
    $("#topPanel").hide();
    $('#catListHolderShow').text('Product Categories');
    //$('html,body').animate({
    //    scrollTop: $("#hublist").offset().top - 250
    //});
}

function changeCatDelete(catTitle) {
  $('#catSearch').val(catTitle);

  $('#items').prop("checked", true); // Add front to parameter name.

  //$('#industryCatList > div').removeClass('catListSelected');

  $('.catList > div').filter(function(){
      return $(this).text() === catTitle
  }).addClass('catListSelected');

  $("#topPanel").hide();
  $('#catListHolderShow').text('Product Categories');
  //$('html,body').animate({
  //    scrollTop: $("#hublist").offset().top - 250
  //});
}

$(document).ready(function() {
    if (param["show"] == "mockup" || param["mockup"] || param["design"]) {
        // Phase out .mock-up and switch to .mockup
    var div = $("<div />", {
        html: '<style>.mock-up{display: block !important;}.mockup{display: block !important;}</style>'
      }).appendTo("body");
    }
    if (param["show"] == "suppliers") {
    //var div = $("<div />", {
    //    html: '<style>.suppliers{display:inline !important;}</style>'
    //}).appendTo("body");
    $(".suppliers").show();
    }

    if (param["show"] == "produce") {
    $('.addlisting').show();
    }

    $('#catListClone').html($('#industryCatList').clone());

    $(document).on("click", ".catList > div", function(event) {
    var catTitle = $(this).text();
    if ($(this).attr("title")) {
        catTitle = $(this).attr("title");
    }
    var catString = catTitle.replace(/ /g, '_').replace(/&/g, '%26');
    $("#scenePanelHolder").hide();
    $(".showApps").removeClass("filterClickActive");
    //updateHash({'appview':''});
    if (catString == "All_Categories") {
        catString = "";
    } else {
        console.log("catList triggers update. cat: " + catString);
        // Too soon here
        //clearListDisplay();
    }
    goHash({"cat":catString,"subcat":"","name":""}); // Let the hash change trigger updates
    event.stopPropagation();
    });
    $('.toggleListOptions').click(function(event) {
      if ($('.toggleListOptions').hasClass("expand")) {
          $('.toggleListOptions').removeClass("expand");
          $('.listOptions').hide();
      } else {
          $('.toggleListOptions').addClass("expand");
          if ($(".listPanel").is(':visible')) {
              $('.listOptions .hideList').show();
          } else {
              $('.listOptions .hideList').hide();
          }
          $('.listOptions').show();
      }
      event.stopPropagation();
    });

    // If this does not work, may need to call when map1 is initially loaded, but only once.
    $('.refreshMap').click(function(event) {

        alert("Not fully implemented.")
      //$("#map1").show();
      //displayMap(layerName, localObject.layers);
      $(".listOptions").hide();
      console.log(".refreshMap ");

      if (document.querySelector('#geomap')._leaflet_map) {
        document.querySelector('#geomap')._leaflet_map.invalidateSize(); // Force Leaflet map to reload
      } else {
        console.log("document.querySelector('#geomap')._leaflet_map not found");

        // To try as alternative. Not yet tested.
        /*
        if (map1) {
            map1.invalidateSize(); // Refresh map tiles.
        }
        if (map2) {
            map2.invalidateSize(); // Refresh map tiles.
        }
        */
      }
      document.querySelector('#map1')._leaflet_map.invalidateSize(); 
      document.querySelector('#map2')._leaflet_map.invalidateSize(); 
    });
    $('.sendfeedback').click(function(event) {
      window.open(local_app.localsite_root() + "/info/input/",'_parent');
      event.stopPropagation();
    });

    $('.addlisting').click(function(event) {
      window.location = "https://www.ams.usda.gov/services/local-regional/food-directories-update";
      event.stopPropagation();
    });
    $('.go_map').click(function(event) {
      goHash({'geoview':'country'});
      window.scrollTo({
          top: $('#map1').offset().top,
          left: 0
        });
    });
    $('.go_list').click(function(event) {
      window.scrollTo({
          top: $('#detaillist').offset().top,
          left: 0
        });
    });
    $('.go_local').click(function(event) {
      window.scrollTo({
          top: $('#mapHolder').offset().top - 95,
          left: 0
        });
      $("#sidemapCard").show(); // map2
    });
    $('.go_search').click(function(event) {
      window.scrollTo({
          top: 0,
          left: 0
        });
    });
});


// These is missing var promises = [] and ready.
// Let's look at Industry Mix first: http://localhost:8887/community/zip/leaflet/#columns=JobsAgriculture:50;JobsManufacturing:50
//var geojsonLayer;
function renderGeomapShapesSimple(whichmap, hash) {
    console.log("renderGeomapShapesSimple " + whichmap);
    let map = document.querySelector('#' + whichmap)._leaflet_map; 
    //alert("renderGeomapShapesSimple " + whichmap);
    //if (geojsonLayer) {
        //alert("found geojsonLayer")
        // Problem, this removes the whole layer, shapes and all.
        //map.removeLayer(geojsonLayer); // Remove the prior topo layer
    //}
}

// This could be reactivated to merge another dataset to map popups
function mergeInDetailData(topodata,detail_data) {
  var data_by_id = d3.nest() // where id is a zipcode or countyID
    .key(function(d){return d.zcta;})
    .entries(detail_data);

  topodata.features.forEach(function(d) {
        // d.properties.zip becomes d.properties.COUNTYFP
        var topoID = data_by_id.find(x=>x.key === d.properties.COUNTYFP.replace(/^0+/, ''));
        if(topoID) {
            columns.forEach(function(c){
                d[c] = parseFloat(topoID.values[0][c]);
            });
            cluster_data.push(d); // Topo shape data now has census attributes added, including zcta
        }
  });
  return cluster_data;
}

function isElementInViewport(el) {

    // Special bonus for those using jQuery
    if (typeof jQuery === "function" && el instanceof jQuery) {
        el = el[0];
    }

    var rect = el.getBoundingClientRect();

    return (
        rect.top >= 0 &&
        rect.left >= 0 &&
        rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) && /* or $(window).height() */
        rect.right <= (window.innerWidth || document.documentElement.clientWidth) /* or $(window).width() */
    );
}
function localJsonpCallback(json) {
  if (!json.Error) {
    //$('#resultForm').submit();
  } else {
    //$('#loading').hide();
    //$('#userForm').show();
    //alert("json.Message " + json.Message);
  }
}

// INIT
// BUGBUG - param is not available here
/*
if(!param.state) {
    local_app.loctitle = "United States";
}
if(!param.show) {
    local_app.showtitle = "Industries";
}
*/

function updateRegionService(section) {

    //alert("updateRegionService");
    let theLocation = hash.regiontitle;
    if (!theLocation) {
        let theStateName = $("#state_select").find(":selected").text();
        if (theStateName) {
            theLocation = theStateName;
            //alert("theLocation " + theLocation)
        } else if (hash.state) {
            theLocation = hash.state;
            waitForElm('#state_select').then((elm) => {
                //$("#state_select").val(param.state.split(",")[0]);
                //alert(param.state.split(",")[0])applyNavigation();
                //if ($("#state_select").find(":selected").value) {
                //    alert("found #state_select");
                //    updateRegionService(section);
                //}
            });
        }
    }
    if (theLocation) {
        setRegionServiceText(theLocation + " - " + section, section);
    } else {
        setRegionServiceText(section, section);
    }
}

// INIT
$(document).ready(function() {
    // Wait for localsite.js
    hashChanged(); // Ideally this resides before $(document).ready, but we'll need a copy of waitForVariable here

    let hash = getHash();
    if (hash.state) {
        let stateAbbrev = hash.state.split(",")[0].toUpperCase();
        $("#state_select").val(stateAbbrev);
    }
    if (hash.regiontitle) {
        $("#region_select").val(hash.regiontitle);
    }
});

function styleShape(feature) { // Called FOR EACH topojson row
    console.log("styleShape")
    let hash = getHash(); // To do: pass in as parameter
    //console.log("feature: ", feature)

    var fillColor = 'rgb(51, 136, 255)'; // blue for borders (not shapes)

    // For hover '#665';

    // REGION COLORS: See community/start/map/counties.html for colored region sample.

    /*
    dp.data.forEach(function(datarow) { // For each county row from the region lookup table
      if (datarow.county_num == feature.properties.COUNTYFP) {
        fillColor = color(datarow.io_region);
      }
    })
    */
    let stateID = getIDfromStateName(feature.properties.name);
    let fillOpacity = .05;
    const choroplethKey = geomapChoroplethKey(feature);
    const countrySelected = hash.geoview == "countries" && hash.country && hash.country.split(",").includes(feature.properties["Alpha-2"]);
    if (hash.geo && hash.geo.includes("US" + feature.properties.STATEFP + feature.properties.COUNTYFP)) {
      fillColor = 'purple';
      fillOpacity = .2;
    } else if (hash.geoview == "country" && hash.state && hash.state.includes(stateID)) {
      fillColor = '#3a74d6';
      fillOpacity = 0.6;

    } else if (choroplethKey !== null && !countrySelected) { // Sent by setGeomapChoropleth()
      const value = geomapChoropleth.values[choroplethKey];
      const isTop = choroplethKey === geomapChoropleth.topKey;
      return {
        weight: isTop ? 3 : 1,
        opacity: isTop ? 1 : .4,
        color: isTop ? '#e0007a' : '#77a',
        fillOpacity: value === undefined ? 0.5 : 0.7,
        fillColor: value === undefined ? '#ccc' : geomapChoroplethColor(value)
      };
    } else if (hash.geoview == "countries") {
      const selectedCountries = hash.country ? hash.country.split(",") : [];
      const countryAlpha2 = feature.properties["Alpha-2"];
      if (selectedCountries.length && countryAlpha2 && selectedCountries.includes(countryAlpha2)) {
        fillColor = '#3a74d6';
        fillOpacity = 0.6;
      } else {
        fillOpacity = .05;
      }
    } else if ((hash.geoview == "country" || (hash.geoview == "state" && !hash.state)) && typeof localObject.state != 'undefined') {
      let theValue = 2;
      console.log("localObject.state2")
      //console.log(localObject[element.scope])
      console.log(localObject.state)

        if (localObject.state[getState(stateID)]) { // && localObject.state[getState(stateID)].CO2_per_capita != "No data"
        console.log("state found: " + stateID + " " + getState(stateID));
        //console.log("state: " + stateID + " " + localObject.state[getState(stateID)].CO2_per_capita);
        //theValue = localObject.state[getState(stateID)].CO2_per_capita;
        theValue = localObject.state[getState(stateID)].co2percap;
      }
      theValue = theValue/4; // Ranges from 0 to 26
      fillColor = colorTheStateCarbon(theValue); // Stopped working. Wasn't a function. Maybe try to reactivate.
      //fillColor = colorTheStateCarbon;
      console.log("fillColor: " + fillColor + "; theValue: " + theValue + " " + feature.properties.name);
      fillOpacity = .5;
    } 

    console.log("fillColor " + fillColor);
    return {
      weight: 1,
      opacity: .4,
      color: fillColor, // '#ccc', // 'white'
      //dashArray: '3',
      fillOpacity: fillOpacity,
      fillColor: fillColor
    };
}


///// NAVIGATION

// Site specific settings
// Maintained in localsite/js/navigation.js
//alert("navigation.js param.state " + param.state);
var navigationJsLoaded = "true";
if(typeof page_scripts == 'undefined') {  // Wraps script below to insure navigation.js is only loaded once.
if(typeof localObject == 'undefined') { var localObject = {};}
if(typeof localObject.layers == 'undefined') {
    localObject.layers = {}; // Holds layers.
}
var page_scripts = document.getElementsByTagName("script");
var earthFooter = false;
var showLeftIcon = false;
if(typeof param=='undefined'){ var param={}; }

if (window.location.protocol != 'https:' && location.host.indexOf('localhost') < 0) {
    location.replace(location.href.replace("http://", "https://")); // Leave http
}
// Get the levels below root
var foldercount = (location.pathname.split('/').length - 1); // - (location.pathname[location.pathname.length - 1] == '/' ? 1 : 0) // Removed because ending with slash or filename does not effect levels. Increased -1 to -2.
foldercount = foldercount - 2;
var climbcount = foldercount;
var climbpath = "";
for (var i = 0; i < climbcount; i++) {
    climbpath += "../";
}
if (climbpath == "") {
    //climbpath += "./"; // Eliminates ? portion of URL
    console.log("climbpath = '', set to '../'")
    climbpath += "../";
}
//console.log("climbpath " + climbpath);

var modelpath = climbpath;
if (modelpath == "./") {
    //modelpath = "";
}
//var modelroot = ""; // For links that start with /

// 2024 June - Override everything above to allow for other localsite ports not having local files.
// If navigation.js is loaded first, this will be...
if (typeof local_app.web_root === 'function') {
    modelpath = local_app.web_root();
}
//alert("modelpath " + modelpath)

if(location.host.indexOf('localhost') < 0 && location.host.indexOf('model.') < 0 && location.host.indexOf('neighborhood.org') < 0) { // When not localhost or other site that has a fork of io and community.
    // To do: allow "Input-Output Map" link in footer to remain relative.
    //modelpath = "https://model.earth/" + modelpath; // Avoid - use local_app.web_root() instead - Check if/why used for #headerSiteTitle and hamburger menu
    ////modelroot = "https://model.earth"; // For embeds
}
consoleLog("theroot NOT APPENDED: " + theroot + modelpath); // Not correct since modelpath starts with https://locasite etc
//modelpath = theroot + modelpath;
consoleLog("modelpath " + modelpath);


function waitForVariableNav(variable, callback) { // Declare variable using var since let will not be detected.
  var interval = setInterval(function() {
    if (window[variable]) {
      clearInterval(interval);
      consoleLog('waitForVariable found ' + variable);
      callback();
      return;
    }
    consoleLog('waitForVariable waiting ' + variable);
  }, 80);
}

// INIT
waitForVariableNav('localStart', function() {
    if (typeof localObject.navigationLoaded == "undefined") {
        // Initial load. Prevents reload if navigation.js is placed on page without id.
        localObject.navigationLoaded = true; // Var so universally available.
    } else {
        console.log("ALERT! navigation.js already loaded. Add an id in the javascript include. Or remove navigation.js since localsite.js loads.");
        return;
    }
    applyNavigation();
});

// Not in use, but might be cool to use
function displayHexagonMenu(layerName, localObject) {

  var currentAccess = 0;
  consoleLog("Display HEXAGON MENU");

  $("#honeycombMenu").html(""); // Clear prior
  $("#honeycombPanel").show();
  var thelayers = localObject.layers;
  //console.log(thelayers);
  var sectionMenu = "";
  var categoryMenu = "";
  //var iconMenu = "";
  var layer;
  for(layer in thelayers) {

        var menuaccess = 10; // no one
        menuaccess = 0; //Temp
        try { // For IE error. Might not be necessary.
            if (typeof(localObject.layers[layer].menuaccess) === "undefined") {
                menuaccess = 0;
            } else {
                menuaccess = localObject.layers[layer].menuaccess;
            }
        } catch(e) {
            consoleLog("displayLayerCheckboxes: no menuaccess");
        }
        if (access(currentAccess,menuaccess)) {
            if (localObject.layers[layer].menulevel == "1") {
            //var layerTitleAndArrow = (thelayers[layer].navtitle ? thelayers[layer].navtitle : thelayers[layer].title);
            var layerTitleAndArrow = thelayers[layer].section;
                var icon = (thelayers[layer].icon ? thelayers[layer].icon : '<i class="material-icons">&#xE880;</i>');
             if (thelayers[layer].item != "main" && thelayers[layer].section != "Admin" && thelayers[layer].title != "") {
                // <h1 class='honeyTitle'>" + thelayers[layer].provider + "</h1>
                sectionMenu += "<li class='hex'><a class='hexIn hash-changer' href='#" + thelayers[layer].item + "'><img src='" + removeFrontFolder(thelayers[layer].image) + "' alt='' /> <p class='honeySubtitle'>" + layerTitleAndArrow + "</p></a></li>";
                }
            }
        }
  }
  $("#honeycombMenu").append("<ul id='hexGrid'>" + sectionMenu + "</ul>"); // Resides in template-main.html
  $("#scenePanelHolder").show();
  //$("#iconMenu").append(iconMenu);
    $("#honeyMenuHolder").show();
}
// While the impact set buttons (#navImpactIcons, template-main.html) are on the page, clicking a scene in any layout
// only selects it, keeping the menu open, so a topic (impact set) is chosen too. Clicking an impact button then
// submits both (iNav). Clicking the scene that's already selected (.sceneActive) goes to it (.sceneLink below).
// Without the impact set buttons, as in the side panel, clicking a scene goes to it.
var pendingScene = null; // {show, path} or {href} of the selected scene
document.addEventListener('click', function(e) {
    const link = e.target.closest ? e.target.closest('#sceneMenu .sceneLink') : null;
    if (!link || !document.getElementById('navImpactIcons')) return;
    const item = link.closest('.sceneItem');
    if (!item || item.classList.contains('sceneActive')) return; // Already selected: go to it
    const show = item.getAttribute('show');
    if (link.hasAttribute('data-path')) {
        pendingScene = {show: show, path: link.getAttribute('data-path')};
    } else if (link.getAttribute('href')) {
        pendingScene = {href: link.getAttribute('href')}; // A direct link
    } else {
        return;
    }
    // Capture phase: runs before the .sceneLink handler, which goes to the scene and closes the menu
    e.preventDefault();
    e.stopPropagation();
    $(".sceneItem").removeClass("sceneActive");
    $(item).addClass("sceneActive");
    // A wave across the impact buttons (.impactAttention in base.css) draws attention to the next step
    const impactButtons = document.getElementById('navImpactIcons');
    impactButtons.classList.remove('impactAttention');
    void impactButtons.offsetWidth; // Restarts the animation on repeat clicks
    impactButtons.classList.add('impactAttention');
}, true);
document.addEventListener('animationend', function(e) {
    // Last button's animation done
    if (e.animationName === 'impactAttention' && e.target.matches('#navImpactIcons .impactIcon_All')) {
        document.getElementById('navImpactIcons').classList.remove('impactAttention');
    }
});
function sceneClick(show,path) {
    pendingScene = null;
    submitScene(show, path);
}
// Scenes that are plain links (no data-path) carry the page's hash (usregion and the rest), as sceneClick does.
// Their href holds only the state from when the menu was built (getDirectLink).
// Returns the link's URL with the page's hash, or null for another site's link (which keeps its own).
// set: the impact set from iNav. "" ("All") removes the set.
function directLinkWithHash(href, set) {
    const url = new URL(href, location.href);
    if (url.origin !== location.origin) return null;
    let hash = getHashOnly();
    ['cat','naics','name','details','m','appview'].forEach(key => delete hash[key]); // As in submitScene
    delete hash.show; // The prior topic. A link's own show (below) is kept. "All Industries" has none, so it clears show.
    const linkHash = Object.fromEntries(new URLSearchParams(url.hash.slice(1)));
    delete linkHash.state; // The current state wins over the one from when the menu was built
    hash = Object.assign(hash, linkHash); // The link's own values, such as show, win
    if (set !== undefined) {
        delete hash.set;
        delete hash.indicators; // The set's indicators load in the page from hash.set
        delete hash.geoview;
        if (set) hash.set = set;
    }
    url.hash = decodeURIComponent($.param(hash));
    return url.href;
}
// Goes to a scene, and closes the menu: the selected scene clicked again, or any scene without the impact set buttons
$(document).on('click', '.sceneLink', function(event) {
    pendingScene = null;
    $("#scenePanelHolder").hide(); // Could remain open when a small version above the map is added
    $(".showApps").removeClass("filterClickActive");
    if (this.hasAttribute('data-path')) {
        event.preventDefault();
        sceneClick($(this).closest('.sceneItem').attr('show'), this.getAttribute('data-path'));
        return;
    }
    const href = this.getAttribute('href') ? directLinkWithHash(this.getAttribute('href')) : null;
    if (!href) return; // Another site's link keeps its own hash
    event.preventDefault();
    location.href = href;
});
// set: the impact set from iNav, when an impact button submits the selected scene. "" ("All") removes the set.
function submitScene(show, path, set) {
    let hash = getHashOnly(); // Not hiddenhash
    let priorShow = hash.show;
    // "All Industries" (item industries) is the page without a topic, so it clears show. "" removes it (goHash).
    hash.show = (show == "industries") ? "" : show;
    if (set !== undefined) {
        hash.set = set; // "" removes set from the hash (goHash), or is dropped below when leaving the page
        delete hash.indicators; // The set's indicators load in the page from hash.set
        delete hash.geoview;
    }
    if (!hash.state && param.state) {
        hash.state = param.state; // At least until states are pulled from geo values.
    }
    delete hash.cat;
    delete hash.naics;
    delete hash.name;
    delete hash.details;
    delete hash.m; // Birdseye view
    let pageContainsInfoWidgets = false;
    if ($("#iogrid").length >= 0 || $("#sector-list").length >= 0) {
        pageContainsInfoWidgets = true; // Stay on the current page if it contains widgets.
    }
    // !pageContainsInfoWidgets && // Prevented bioeconomy from leaving map page.
    if (path && !window.location.pathname.includes(path)) {
        // Leave current page
        if (!hash.set) delete hash.set; // "All"
        if (!hash.show) delete hash.show; // "All Industries"
        var hashString = decodeURIComponent($.param(hash));
        window.location = localsitePath(path) + "#" + hashString;
    } else { // Remain in current page
        if (hash.show != priorShow) {
            delete hiddenhash.show;
            delete hiddenhash.naics;
            delete param.show;
            if (typeof params != 'undefined') {
                delete params.show;
            }
        }
        $(".sceneItem").removeClass("sceneActive");
        $(".sceneItem[show='" + show +"']").addClass("sceneActive");
        console.log(hash);
        goHash(hash,"name,loc"); // Remove name and loc (loc is not used yet)
    }
}

function closeExpandedMenus(menuClicked) {
    $(".rightTopMenuInner div").removeClass("active");
    $(menuClicked).addClass("active");
    $(".menuExpanded").hide(); // Hide any open
    //alert("rightTopMenuInner 3");
}
function showNavColumn() {
    console.log("showNavColumn");
    $("#sideIcons").hide();
    $("#side-nav-content").show();
    $("#main-nav").show();
    $("#side-nav").show();
    $("#side-nav").addClass("main-nav-full");
    $("body").removeClass("sidebar-hidden");
    $("body").removeClass("main-nav-hidden");
    $("#showSideFromBar").hide();
    // Move legend content to sidebar and hide floating legend only when timeline requests it.
    const allowTimelineLegendSidebar = !!window._timelineLegendAllowSidebar;
    if ($('#legend-content').length && $('#listLeft').length && allowTimelineLegendSidebar) {
        // Ensure header with toggle exists at top of listLeft
        if (!$('#locations-header').length) {
            $('#listLeft').prepend(`
                <div id="locations-header">
                    <b><a href="#" onclick="toggleDiv('#locations-content');return false;">LOCATIONS</a></b>
                    <div id="locations-content">
                        <div id="sidebar-view-toggle" class="legend-view-toggle">
                            <button id="sidebar-locations-btn" class="view-toggle-btn active" title="Show flat list of locations">Locations</button>
                            <button id="sidebar-continents-btn" class="view-toggle-btn" title="Group by continent">Continents</button>
                        </div>
                    </div>
                </div>
            `);
            // Setup toggle event handlers for sidebar
            setupSidebarViewToggle();
        } else {
            // Move header to top if it exists elsewhere
            $('#listLeft').prepend($('#locations-header'));
        }
        // Insert legend content inside locations-content, after the toggle
        $('#locations-content').append($('#legend-content'));
        $('#legend-content').css('font-size', '12px');
        $('#legend-content').css('line-height', '1em');
        const cloneLeftTarget = document.getElementById('cloneLeftTarget');
        if (cloneLeftTarget) {
            cloneLeftTarget.style.display = 'none';
        }
    }
    if (allowTimelineLegendSidebar) {
        $('#floating-legend').hide();
        $('#floating-legend').css('opacity', '0');
    }
    
    // Refresh feather icons when showing navigation
    if (window.standaloneNav && window.standaloneNav.replaceFeatherIcons) {
        window.standaloneNav.replaceFeatherIcons();
        window.standaloneNav.debouncedUpdateToggleIcon();
    }

    if ($("#main-content > .datascape").is(":visible")) { // When NOT embedded.
        if ($("#listcolumn").is(":visible")) {
            //////$('body').addClass('bodyLeftMarginFull'); // Creates margin on left for both fixed side columns.
            $('#listcolumn').removeClass('listcolumnOnly');
        }
    }

    $("#showSideFromBar").hide();
    if(document.getElementById("containerLayout") != null) {
        $('#main-nav').addClass("navcolumnClear");
        //////$('body').addClass('bodyLeftMarginNone');
    } else {
        //$("#main-content #showNavColumn").hide();
        //////$('body').addClass('bodyLeftMargin'); // Margin on left for fixed nav column.
        if ($('body').hasClass('bodyRightMargin')) {
          $('body').addClass('mobileView');
        }
        // Refreshs to load map tiles. Worked at one point.
        // Maybe vars map1 and map2 need to be called directly? They are now declaired universally.
        // Test is we need this with mobile.
        if (document.querySelector('#map1')._leaflet_map) {
            document.querySelector('#map1')._leaflet_map.invalidateSize(); // Refresh map tiles.
        }
        if (document.querySelector('#map2')._leaflet_map) {
            document.querySelector('#map2')._leaflet_map.invalidateSize(); // Refresh map tiles.
        }
    }
}
function hideNavColumn() {
    $('body').addClass('sidebar-hidden');
    // Move legend content back to floating legend and show it when nav is closed
    if ($('#legend-content').length && $('#floating-legend').length) {
        $('#floating-legend').append($('#legend-content'));
        $('#legend-content').css({ 'font-size': '', 'line-height': '' }); // Sizes set for the left nav
        $('#locations-header').remove(); // The left nav's LOCATIONS heading and toggle. showNavColumn() adds it again.
    }
    const cloneLeftTarget = document.getElementById('cloneLeftTarget');
    if (cloneLeftTarget) {
        cloneLeftTarget.style.display = '';
    }
    let preferredLegendPosition = 'right';
    try {
        preferredLegendPosition = window._cachedLegendPosition || localStorage.getItem('legendPosition') || 'right';
    } catch (e) { /* ignore */ }
    const shouldForceFloating = preferredLegendPosition === 'right' && !window._floatingLegendManuallyClosed && !window._timelineLegendAllowSidebar;
    if (shouldForceFloating) {
        $('#floating-legend').show();
        $('#floating-legend').css('opacity', '1');
        $('#floating-legend').css('display', 'block');
    } else {
        $('#floating-legend').hide();
        $('#floating-legend').css('opacity', '0');
        $('#floating-legend').css('display', 'none');
    }
    // Rebuild legend only when content is actually missing.
    if (typeof window.buildFloatingLegendFromChart === 'function') {
        const hasLegendRows = document.querySelector('#legend-content .legend-item, #legend-content .region-section, #legend-content .locations-flat-list');
        if (!hasLegendRows) {
            setTimeout(() => {
                try { window.buildFloatingLegendFromChart(); } catch(e) {}
            }, 100);
        }
    }
    try {
        if (typeof window.updateBottomLegendVisibility === 'function') {
            setTimeout(() => window.updateBottomLegendVisibility(), 130);
        }
    } catch (e) { /* ignore */ }
    // Trigger overlay legend visibility update for timeline page
    if (typeof window.updateOverlayLegendVisibility === 'function') {
        setTimeout(() => window.updateOverlayLegendVisibility(), 150);
    }
    return;

    $("#sideIcons").show();
    $("#side-nav").removeClass("main-nav-full")
    $("#main-nav").hide();
    $("#showNavColumn").show();
    $("#showSideFromBar").hide();
    //////$('body').removeClass('bodyLeftMargin');
    //////$('body').removeClass('bodyLeftMarginFull');
    if (!$('body').hasClass('bodyRightMargin')) {
        $('body').removeClass('mobileView');
    }
}
function toggleDiv(theClass) {
    const divsToToggle = document.querySelectorAll(theClass);
    const elements = document.querySelectorAll(theClass);
    let elementDisplay = "none";
    for (let i = 0; i < elements.length; i++) { // Allows for multoiple instances of class or id
        if (elements[i].style.display === 'none') {
          elementDisplay = "block";
        }
    }
    divsToToggle.forEach((div) => {
        div.style.display = elementDisplay;
    });

    //const toggleBtn = thisDiv;
    //const toggleContent = toggleBtn.nextElementSibling;
    //event.target.nextElementSibling.style.display = 'block';

    //alert("toggle2");

    /*
    const toggleContainer = document.querySelector('.toggle-container');

    toggleContainer.addEventListener('click', (event) => {
      alert("toggleContainer click");
      if (event.target.classList.contains('toggle-btn')) {
        const toggleBtn = event.target;
        const toggleContent = toggleBtn.nextElementSibling;

        toggleContent.style.display = toggleContent.style.display === 'none' ? 'block' : 'none';
      }
    });
    */
}
// Goes to another page with this page's hash, without appview=topics, which only opens the Topics menu here.
// base: the destination, as in the RealityStream button (template-main.html): goWithHash('/realitystream/models/')
// A folder path gets a leading and trailing slash ("realitystream/models" goes to /realitystream/models/).
// A file (page.html) keeps its name, and a full URL (https://...) is used as is.
function goWithHash(base) {
    if (!/^[a-z]+:\/\//i.test(base)) {
        base = "/" + base.replace(/^\/+/, "");
        if (!/\.[a-z0-9]+$/i.test(base) && !base.endsWith("/")) base += "/";
    }
    let hash = getHashOnly(); // The URL's hash, not hiddenhash
    delete hash.appview;
    const hashString = decodeURIComponent($.param(hash));
    location.href = base + (hashString ? '#' + hashString : '');
}
function iNav(set) {
    if (pendingScene) { // A scene is selected: go to it with this impact set
        const scene = pendingScene;
        pendingScene = null;
        $("#scenePanelHolder").hide();
        $(".showApps").removeClass("filterClickActive");
        if (scene.href) { // Carries the page's hash (usregion and the rest), as a scene click does
            location.href = directLinkWithHash(scene.href, set) || scene.href + (set ? (scene.href.indexOf('#') >= 0 ? "&" : "#") + "set=" + set : "");
        } else {
            submitScene(scene.show, scene.path, set);
        }
        return;
    }
    let hash = getHashOnly();
    hash.set = set;
    if (!set) delete hash.set; // "All": no set, so all impacts
    // The set's indicators load in the page from hash.set (impact-sets.js), so they stay out of the hash
    delete hash.indicators;
    delete hash.geoview;
    let hashString = decodeURIComponent($.param(hash)); // decode to display commas in URL
    if (location.href.indexOf('/info') == -1) {
        //updateHash({"geoview":""}); // Close location filter before redirect.
        location.href = localsitePath("info/#") + hashString;
    } else {
        goHash({"set":set}, ['indicators']);
    }
}

// Setup toggle buttons for Locations/Continents view in sidebar
function setupSidebarViewToggle() {
    const locationsBtn = document.getElementById('sidebar-locations-btn');
    const continentsBtn = document.getElementById('sidebar-continents-btn');

    if (!locationsBtn || !continentsBtn) return;
    const setAllRegionSectionsOpen = (open) => {
        try {
            const state = {};
            document.querySelectorAll('#legend-content .region-section').forEach((section) => {
                const key = section.getAttribute('data-continent') || '';
                const panel = section.querySelector('.country-buttons-region');
                const arrow = section.querySelector('.toggle-arrow');
                if (panel) panel.style.display = open ? 'block' : 'none';
                if (arrow) arrow.style.transform = open ? 'rotate(0deg)' : 'rotate(-90deg)';
                section.classList.toggle('collapsed', !open); // Toggle colors are in the timeline's .region-section CSS
                if (key) state[key] = !!open;
            });
            window._legendContinentSectionState = state;
            window._legendContinentAllOpen = !!open;
            if (typeof window.syncLegendContinentStateFromDom === 'function') window.syncLegendContinentStateFromDom();
        } catch (e) { /* ignore */ }
    };
    const toggleAllRegionSections = () => {
        try {
            let panels = Array.from(document.querySelectorAll('#legend-content .country-buttons-region'));
            if (panels.length === 0) {
                if (typeof buildFloatingLegendFromChart === 'function') {
                    buildFloatingLegendFromChart();
                }
                panels = Array.from(document.querySelectorAll('#legend-content .country-buttons-region'));
                if (panels.length === 0) return;
                setAllRegionSectionsOpen(true);
                return;
            }
            const anyClosed = panels.some((panel) => panel.style.display === 'none');
            setAllRegionSectionsOpen(anyClosed);
        } catch (e) { /* ignore */ }
    };

    const updateToggleState = () => {
        const mode = window._legendViewMode || 'locations';
        if (mode === 'continents') {
            locationsBtn.classList.remove('active');
            continentsBtn.classList.add('active');
        } else {
            locationsBtn.classList.add('active');
            continentsBtn.classList.remove('active');
        }
        // Also sync floating legend toggle if it exists
        const floatingLocBtn = document.getElementById('view-locations-btn');
        const floatingContBtn = document.getElementById('view-continents-btn');
        if (floatingLocBtn && floatingContBtn) {
            if (mode === 'continents') {
                floatingLocBtn.classList.remove('active');
                floatingContBtn.classList.add('active');
            } else {
                floatingLocBtn.classList.add('active');
                floatingContBtn.classList.remove('active');
            }
        }
    };

    locationsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window._legendViewMode !== 'locations') {
            window._legendViewMode = 'locations';
            updateToggleState();
            if (typeof buildFloatingLegendFromChart === 'function') {
                buildFloatingLegendFromChart();
            }
        }
    });

    continentsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window._legendViewMode !== 'continents') {
            window._legendViewMode = 'continents';
            // Every continent starts open. Clicking Continents again closes them all.
            window._legendContinentSectionState = {};
            window._legendContinentAllOpen = true;
            updateToggleState();
            if (typeof buildFloatingLegendFromChart === 'function') {
                buildFloatingLegendFromChart();
            }
        } else {
            toggleAllRegionSections();
        }
    });

    // Initialize toggle state
    updateToggleState();
}

function toggleShowNavColumn() {
    // Original showNavColumn behavior
    if ($("body").hasClass("sidebar-hidden")) {
        //alert("showNavColumn")
        showNavColumn();
    } else {
        hideNavColumn();
    }
    let headerFixedHeight = $("#headerLarge").height();
    $('#cloneLeft').css("top",headerFixedHeight + "px");
}
function applyNavigation() { // Waits for localsite.js 'localStart' variable so local_app path is available.

    // To do: fetch the existing background-image.

    let hash = getHash();
    let modelsite = getModelsite(); // Includes a #site= in the URL, for this page only (getHashsite, localsite.js)
    const changeFavicon = link => { // var for Safari
      let $favicon = document.querySelector('link[rel="icon"]')
      // If a <link rel="icon"> element already exists,
      // change its href to the given link.
      if ($favicon !== null) {
        $favicon.href = link
        // Otherwise, create a new element and append it to <head>.
      } else {
        $favicon = document.createElement("link")
        $favicon.rel = "icon"
        $favicon.href = link
        document.head.appendChild($favicon)
      }
    }

    function resolveConfigAssetUrl(assetPath) {
        if (!assetPath) return assetPath;
        if (/^(?:[a-z]+:)?\/\//i.test(assetPath) || assetPath.indexOf('data:') === 0) {
            return assetPath;
        }
        // Root-relative: on the site localsite.js came from
        if (assetPath.charAt(0) === '/') return typeof localsiteSiteUrl === 'function' ? localsiteSiteUrl(assetPath) : assetPath;
        return local_app.web_root() + assetPath;
    }
    
    // Site detection and attribute application from support/site/config.yaml. Resolves the site
    // (matching the modelsite cookie, then domain_contains, then support/site/config.yaml's default),
    // domain_contains matching whole parts of the host name: bcd.com matches bcd.com and www.bcd.com, not abcd.com.
    // corrects a stale/foreign modelsite cookie against it, and updates the favicon.
    // Returns the (possibly corrected) modelsite so the caller can use it for branding.
    let resolvedSite = null; // The site's entry in support/site/config.yaml, for runBranding
    function resolveSiteFromWebroot() {
        if (typeof window.loadWebrootYaml !== 'function') return Promise.resolve(modelsite);
        return window.loadWebrootYaml().then(function(result) {
            const sites = result.sites, defaultId = result.default;
            if (!sites) return modelsite;
            modelsite = getModelsite(); // Now without a #site= that config.yaml doesn't list
            let matchedId = null, matchedSite = null, matchMethod = null;
            if (modelsite && sites[modelsite]) {
                matchedId = modelsite; matchedSite = sites[modelsite]; matchMethod = 'modelsite cookie';
            }
            if (!matchedSite) {
                for (const id in sites) {
                    const site = sites[id];
                    if (!site.domain_contains) continue;
                    const domains = site.domain_contains.split(',').map(d => d.trim()).filter(Boolean);
                    const hit = domains.find(d => ('.' + location.hostname + '.').indexOf('.' + d.toLowerCase() + '.') >= 0);
                    if (hit) {
                        matchedId = id; matchedSite = site; matchMethod = 'domain_contains "' + hit + '"'; break;
                    }
                }
            }
            if (!matchedSite && defaultId && sites[defaultId]) {
                matchedId = defaultId; matchedSite = sites[defaultId]; matchMethod = 'default';
            }
            // The modelsite cookie is host-only, so it's shared across every localhost port -
            // a leftover cookie from a different local project can point at a site this
            // support/site/config.yaml doesn't define. When that happens, reset it to this webroot's
            // resolved site so branding, later page loads, and the #modelsite dropdown are correct.
            if (modelsite && !sites[modelsite]) {
                console.warn((getPagesite() ? 'Page-only site "' : 'modelsite cookie "') + modelsite + '" is not a site in support/site/config.yaml | Using "' + (matchedId || 'none') + '" via ' + (matchMethod || 'no match') + (matchedId && !getPagesite() ? ' | Cookie reset to "' + matchedId + '"' : ''));
            }
            // A page-only site (param.pagesite) that config.yaml doesn't define is replaced on this page only.
            if (modelsite && matchMethod !== 'modelsite cookie' && !sites[modelsite] && matchedId) {
                modelsite = matchedId;
                if (!getPagesite()) Cookies.set('modelsite', matchedId);
                setModelsite(matchedId);
            }
            // With no modelsite cookie, branding uses the resolved site (e.g. config.yaml's default), as Settings > Model Site shows.
            if (!modelsite && matchedId) {
                modelsite = matchedId;
            }
            resolvedSite = matchedSite;
            console.log('domain_contains filter from support/site/config.yaml  - ' + (matchedSite && matchedSite.domain_contains || 'none'));
            console.log('domain_contains - ' + location.host + (matchMethod === 'default'
                ? ' no domain match, using default "' + matchedId + '"'
                : ' matched "' + matchedId + '" via ' + matchMethod));
            if (param.icon) {
                changeFavicon(param.icon);
            } else {
                const favicon = (matchedSite && matchedSite.favicon) || (defaultId && sites[defaultId] && sites[defaultId].favicon);
                if (favicon) changeFavicon(resolveConfigAssetUrl(favicon));
            }
            return modelsite;
        }).catch(function() { return modelsite; });
    }

    // dreamstudio.com's own domain root is unambiguous - brand it immediately without
    // waiting on support/site/config.yaml (there may not even be one for that domain).
    const isDreamstudioDomainRoot = /(^|\.)dreamstudio\.com$/.test(location.hostname);

    if (isDreamstudioDomainRoot) {
        runBranding(modelsite || "dreamstudio");
        resolveSiteFromWebroot(); // Background-only: still corrects cookie/favicon, doesn't gate branding.
    } else {
        // Defer the whole branding chain (header, logo, title, footer, side nav, etc.) until
        // support/site/config.yaml resolves, so a stale/foreign modelsite cookie is corrected *before*
        // branding renders instead of after. This trades a small delay for correctness on
        // first load; see the NOTE below for a way to avoid the delay being felt at all.
        resolveSiteFromWebroot().then(function(resolvedModelsite) {
            runBranding(resolvedModelsite);
        });
    }
    // NOTE: if this deferral ever becomes a noticeable delay (slow/offline support/site/config.yaml
    // fetch), a generic/neutral placeholder header could be rendered immediately here and
    // then swapped out once runBranding() applies the resolved site's real branding - that
    // would let markup/other page setup proceed without waiting on this fetch at all.

    function runBranding(modelsite) {

    if (modelsite=="dreamstudio" || modelsite=="planet.live" || location.href.indexOf("dreamstudio.com") >= 0 || param.startTitle == "DreamStudio" || location.href.indexOf("/swarm/") >= 0 || location.href.toLowerCase().indexOf("lineara") >= 0 || location.href.indexOf("planet.live") >= 0) {
        param.titleArray = [];
        let siteRoot = "";
        localsiteTitle = "DreamStudio";
        $(".siteTitleShort").text("DreamStudio");
        
        param.headerLogoNoText = "<img src='" + localsitePath("img/logo/dreamstudio/favicon.png") + "' style='float:left;width:38px;margin-right:7px'>";
        if (modelsite=="planet.live" || location.href.indexOf("planet.live") >= 0) {
            localsiteTitle = "Planet.Live"
            $(".siteTitleShort").text("Planet.Live")
            param.titleArray = ["planet","live"]
            param.headerLogoSmall = "<img src='" + localsitePath("img/logo/planetlive/faveye.png") + "' style='width:40px;opacity:0.85'>"
            param.headerLogoNoText = "<img src='" + localsitePath("img/logo/planetlive/faveye.png") + "' style='float:left;width:38px;margin-right:7px'>";
            param.headerLogo = "<a href='" + siteRoot + "/'><img src='" + localsitePath("img/logo/planetlive/faveye.png") + "' style='float:left;width:38px;margin-right:10px;margin-top:-0.5px'><img src='" + localsitePath("img/logo/planetlive/planet.live.png") + "' alt='planet.live' style='height:24px; margin-top:8px' class='headerLogoDesktop'></a>";
            
            // Quick fix, need to adjust for period in class name on datah page.
            showClassInline(".planetlive");
        } else {
            if (!param.headerLogo) {
                param.headerLogo = "<a href='" + siteRoot + "/'><img src='" + localsitePath("img/logo/dreamstudio/favicon.png") + "' style='float:left;width:38px;margin-right:7px'><img src='" + localsitePath("img/logo/dreamstudio/text.png") + "' alt='DreamStudio' style='height:22px; margin-top:9px' class='headerLogoDesktop'></a>";
            }
            showClassInline(".dreamstudio");
        }
////////        if (param.icon) {
////////            changeFavicon(param.icon);
////////        } else if (modelsite=="planet.live" || location.href.indexOf("planet.live") >= 0 || location.href.indexOf("datahaus") >= 0) {
////////            // not appearing
////////            changeFavicon(local_app.web_root() + "/localsite/img/logo/planetlive/faveye.png");
////////        } else {
////////            changeFavicon(local_app.web_root() + "/localsite/img/logo/dreamstudio/favicon.png");
////////        }
        if (location.host.indexOf("dreamstudio") >= 0) {
            //param.headerLogo = param.headerLogo.replace(/\/dreamstudio\//g,"\/");
        }
        
        // modelsite will not always be available
        //alert("modelsite " + modelsite)
        //showClassInline("." + modelsite); // Not working for planet yet

    // Skips pages with custom site titles in param.titleArray
    } else if ((modelsite=="model.georgia" && location.host.indexOf('localhost') >= 0 && !Array.isArray(param.titleArray)) || (defaultState == "GA" && !Array.isArray(param.titleArray) && location.host.indexOf('localhost') >= 0 && navigator && navigator.brave)   || param.startTitle == "Georgia.org" || location.host.indexOf("georgia") >= 0 || location.host.indexOf("locations.pages.dev") >= 0) {
        if (!getModelsite()) { // No cookie or page-only site. modelsite may hold config.yaml's default.
            modelsite = "model.georgia";
        }

        setModelsite(modelsite); // Sets universal
        if (!getPagesite()) Cookies.set('modelsite', modelsite); // Sets cookie to match - for team div display. Not for a page-only site.

        // To show locally for Brave Browser only - insert before:  ) || false
        // && navigator && navigator.brave
        if (!param.state && !hash.state) {
            if (param.geoview != "earth") {
                if (onlineApp && defaultState) {
                    param.state = defaultState; // For longer displaySceneMenu menu in navigation.js
                }
            }
        }
        showLeftIcon = true;
        $(".siteTitleShort").text("Model Georgia");
        param.titleArray = [];
        console.log("local_app.localsite_root() " + local_app.localsite_root()); // https://model.earth was in here: https://map.georgia.org/localsite/map/#show=recyclers
        param.headerLogo = "<a href='https://georgia.org'><img src='" + localsitePath("img/logo/states/GA.png") + "' style='width:160px;margin-top:0px'></a>";
        param.headerLogoNoText = "<a href='https://georgia.org'><img src='" + localsitePath("img/logo/states/GA-icon.png") + "' style='width:52px;padding:0px;margin-top:-2px'></a>";
        localsiteTitle = "Georgia.org";
////////        changeFavicon(local_app.web_root() + "/localsite/img/logo/states/GA-favicon.png");
        if (location.host.indexOf('localhost') >= 0) {
            showClassInline(".acct");
            showClassInline(".garesource");
            showClassInline(".georgia");
        } else if (location.host.indexOf("locations.pages.dev") >= 0 || location.host.indexOf("locations.georgia.org") >= 0) {
            showClassInline(".acct");
            showClassInline(".garesource");
            showClassInline(".georgia");
        } else {
            showClassInline(".georgia");
        }
        showClassInline(".geo");

        hideSideNavForSite('model.georgia');

        if (location.host.indexOf("locations.pages.dev") >= 0 || location.host.indexOf("locations.georgia.org") >= 0) {
            // To activate when filter are ready
            //showClassInline(".earth");
        }
        $('#headerOffset').css('display', 'block'); // Show under site's Drupal header
        if (location.host.indexOf('localhost') >= 0) {
            //showClassInline(".earth"); // Show extra side nav
            earthFooter = true;
        }
    } else if ((modelsite=="neighborhood.org" || param.startTitle == "Neighborhood.org" || location.host.indexOf('neighborhood.org') >= 0)) {
        showLeftIcon = true;
        param.titleArray = ["neighbor","hood"]
        param.headerLogoSmall = "<img src='" + localsitePath("img/logo/neighborhood/favicon.png") + "' style='width:40px;opacity:0.7'>"
        localsiteTitle = "Neighborhood.org";
////////        changeFavicon(local_app.web_root() + "/localsite/img/logo/neighborhood/favicon.png")
        showClassInline(".neighborhood");
        showClassInline(".earth");
        earthFooter = true;
    } else if (modelsite=="democracylab" || location.host.indexOf("democracylab") >= 0) {
        if (location.host.indexOf('localhost') >= 0) {
            showLeftIcon = true;
            earthFooter = true;
        } else {
            showLeftIcon = false;
        }
        param.showLeftIcon = false;
        localsiteTitle = "DemocracyLab 2.0";
////////        changeFavicon(local_app.web_root() + "/localsite/img/logo/democracylab/favicon.png")
        $(".siteTitleShort").text("Democracy Lab");
        param.titleArray = ["democracy","lab"]
        //param.headerLogo = "<img src='" + local_app.web_root() + "/localsite/img/logo/partners/democracylab/democracy-lab-2.png' style='width:190px;margin-top:15px'>";
        param.headerLogo = "<a href='/'><img src='https://neighborhood.org/community/img/logo/orgs/democracy-lab-2.png' style='width:170px;margin-top:10px'></a>";
        
        //param.headerLogoSmall = "<img src='" + local_app.web_root() + "/localsite/img/logo/partners/democracylab/democracy-lab-icon.jpg' style='width:32px;margin:4px 8px 0 0'>";
        param.headerLogoSmall = "<img src='https://neighborhood.org/community/img/logo/orgs/democracy-lab-2.png' style='width:120px;margin:4px 8px 0 0'>";
        //param.headerLogoNoText = "<a href='https://democracylab2.org'><img src='https://neighborhood.org/community/img/logo/orgs/democracy-lab-2.png' style='width:50px;padding-top:0px;margin-top:-1px'></a>";
        showClassInline(".dlab");
    } else if (modelsite == "tools" && !Array.isArray(param.titleArray) && !param.headerLogo) {
        showLeftIcon = true;
        $(".siteTitleShort").text("StudioSquare");
        param.titleArray = ["Studio","Square"];
        localsiteTitle = "StudioSquare";
        param.headerLogoSmall = "<img src='" + localsitePath("img/logo/modelearth/model-earth.png") + "' style='width:34px; margin-right:2px' class='logoTopPadding'>";
        showClassInline(".earth");
        earthFooter = true;
    } else if (!Array.isArray(param.titleArray) && !param.headerLogo) {
    //} else if (location.host.indexOf('model.earth') >= 0) {
        showLeftIcon = true;
        $(".siteTitleShort").text("Model Earth");
        param.titleArray = ["model","earth"];
        localsiteTitle = "Model Earth";
        param.headerLogoSmall = "<img src='" + localsitePath("img/logo/modelearth/model-earth.png") + "' style='width:34px; margin-right:2px' class='logoTopPadding'>";
        
        // Works correctly for model.earth sitemodel, but not reached by geo.
        //alert("changeFavicon")
////////        changeFavicon(local_app.web_root() + "/localsite/img/logo/modelearth/model-earth.png")
        showClassInline(".earth");
        console.log(".earth display");
        earthFooter = true;
    }
    // header_icon: earth in the site's support/site/config.yaml entry shows the earth icon (as on project/goals)
    // in place of the site's logo, with #headerSiteTitle still to its right. Its size is inline, since the
    // Material Icons stylesheet's 24px can load after base.css.
    if (resolvedSite && resolvedSite.header_icon === "earth") {
        param.headerLogo = "";
        param.headerLogoSmall = "<i class='material-icons headerEarthIcon' style='font-size:34px' aria-hidden='true'>language</i>";
    } else if (resolvedSite && resolvedSite.logo && resolvedSite.logo_title) {
        // logo_title: true marks the site's logo as an icon without its name (model.earth's globe), so it shows
        // in the header with #headerSiteTitle to its right, as the branding above sets (["model","earth"]),
        // else the site's title.
        const logoSrc = resolveConfigAssetUrl(resolvedSite.logo);
        param.headerLogo = "";
        param.headerLogoSmall = "<img src='" + logoSrc + "' alt='' style='width:34px; margin-right:2px' class='logoTopPadding'>";
        if (!Array.isArray(param.titleArray) && resolvedSite.title) param.titleArray = [resolvedSite.title];
        if (resolvedSite.title) {
            localsiteTitle = resolvedSite.title;
            $(".siteTitleShort").text(resolvedSite.title);
        }
    } else if (resolvedSite && resolvedSite.logo) {
        // logo in the site's support/site/config.yaml entry (e.g. maestro) replaces the branding above, as on
        // css/themes/: logo_height sets its height (36px default), home_url its link and title the page title.
        // The logo shows the site's name, so #headerSiteTitle stays empty (it's only filled when there's no headerLogo).
        // logo_dark, a version for dark mode (e.g. maestro's, with white lettering), goes beside it, and base.css shows
        // one at a time by the body's dark class, so the logo follows the site's look when it changes.
        const siteName = (resolvedSite.title || "").replace(/'/g, "&#39;");
        const logoSrc = resolveConfigAssetUrl(resolvedSite.logo);
        const logoDarkSrc = resolvedSite.logo_dark ? resolveConfigAssetUrl(resolvedSite.logo_dark) : "";
        const logoImgs = function(style) {
            if (!logoDarkSrc) return "<img src='" + logoSrc + "' alt='" + siteName + "' style='" + style + "'>";
            return "<img src='" + logoSrc + "' alt='" + siteName + "' class='site-logo-light' style='" + style + "'>"
                + "<img src='" + logoDarkSrc + "' alt='" + siteName + "' class='site-logo-dark' style='" + style + "'>";
        };
        const logoImg = logoImgs("height:" + (resolvedSite.logo_height || "36px"));
        // Without home_url, the header links the logo to the site root as it does for other logos
        param.headerLogo = resolvedSite.home_url ? "<a href='" + resolvedSite.home_url + "' style='text-decoration:none'>" + logoImg + "</a>" : logoImg;
        param.headerLogoSmall = logoImgs("max-height:40px; max-width:160px"); // Side nav bar
        if (resolvedSite.title) {
            localsiteTitle = resolvedSite.title;
            $(".siteTitleShort").text(resolvedSite.title);
        }
    }
    if (localStorage.state == "GA") {
        showClassInline(".garesource");
    }
    if (document.title) {
        document.title = localsiteTitle + " - " + document.title;
    } else {
        document.title = localsiteTitle;
    }

    if (location.host.indexOf('model.earth') >= 0) { // Since above might not be detecting model.earth, probably is now.
        showLeftIcon = true;
        earthFooter = true;
    }

    if (param.footer || param.showfooter == false) {
        earthFooter = false;
        console.log("param.footer " + param.footer);
    }
    // Load when body div becomes available, faster than waiting for all DOM .js files to load.
    waitForElm('#bodyloaded').then((elm) => {
        $("body").wrapInner( "<div id='main-content'></div>"); // Innermost. Wraps existing. A column to the right of other children.
        $("body").wrapInner( "<div id='main-container'></div>"); // Creates space for main-nav to the left of #main-content.
        $("body").wrapInner("<main id='main-layout' class='flexmain'></main>"); // Outermost. So footer resides at bottom.
        
        //$("body").addClass("flexbody"); // For left - No longer adding left of header.
        // min-height allows header to serve as #filterbaroffset when header.html not loaded
        // pointer-events:none; // Avoid because sub-divs inherite and settings dropdowns are then not clickable.
        if(document.getElementById("datascape") == null) {
            $("#main-content").prepend("<div id='datascape' class='datascape' style='displayX:none'></div>\r");
        }
        //// Move main-nav back to immediately in body
        //const sideNav = document.getElementById("side-nav");
        //if (sideNav) {
        //    document.body.insertBefore(sideNav, document.body.firstChild);
        //} else {
        //    console.log("#side-nav not found");
        //}
    });
    waitForElm('#datascape').then((elm) => {
        
        /*
        if(document.getElementById("datascape") != null || document.getElementById("datascape1") != null) {
            $("#datascape").addClass("datascape");
            $("#datascape").addClass("datascapeEmbed");
            $("#main-content > #datascape").removeClass("datascapeEmbed");  // When #datascape is NOT embedded.
            if (!$("#datascape").hasClass("datascapeEmbed")) {
                $("#datascape").addClass("datascapeTop");
            }

            //////$('body').removeClass('bodyLeftMarginFull'); // Gets added back if main-nav is displayed.
            // Wait for template to be loaded so it doesn't overwrite listcolumn in #datascape.
            //waitForElm('#insertedText').then((elm) => {
            waitForElm('#main-content > .datascapeTop').then((elm) => { // When #datascape is NOT embedded.
                // Place list in left margin for whole page use.
                //$("#datascape").prepend(listColumnElement);
                $("body").prepend(listColumnElement);
                listColumnElement = "";
                ////// //$('body').addClass('bodyLeftMarginFull'); // Avoid here. Places gap on /community
            });
            
        } else {
            console.log("#datascape not available");
        }
        */

        waitForElm('#side-nav-fixed').then((elm) => {
            // For map list
            let listColumnElement = "<div id='listcolumn' class='listcolumn pagecolumn sidelist pagecolumnLow pagecolumnLower' style='display:none'><div class='listHeader'><div class='hideSideList nav-x' style='position:absolute;right:0;top:0;z-index:1;margin-top:0px'>✕</div><h1 class='listTitle'></h1><div class='listSubtitle'></div><div class='sideListSpecs'></div></div><div id='listmain'><div id='listcolumnList'></div></div><div id='listInfo' class='listInfo content'></div></div>\r";
        
            if(document.getElementById("main-nav") == null) {
                let prependTo = "#side-nav-fixed";
                // Includes listColumnElement with #listcolumn
                $(prependTo).append("<div id='main-nav' class='main-nav pagecolumn noprint sidecolumnLeft pagecolumnLow liteDiv' style='display:none; min-height:300px'><div class='hideSide main-nav-close-btn nav-x' style='position:absolute;right:8px;top:8px;z-index:1;margin-top:0px'>✕</div><div class='navcolumnBar'></div><div class='main-nav-scroll'><div id='navcolumnTitle' class='maincat' style='display:none'></div><div id='listLeft'></div><div id='cloneLeftTarget'></div></div></div>" + listColumnElement); //  listColumnElement will be blank if already applied above.
                $("#mapFilters").prependTo(document.querySelector("#datascape.pageDatascape") || $("#main-layout")); // A page's own place for them stays
            } else {
                // TODO - change to fixed when side reaches top of page
                console.log("navigation.js report: main-nav already exists")
                $("#main-nav").addClass("main-nav-inpage");
            }
        });

        $(document).on("click", ".showNavColumn", function(event) {
            console.log(".showNavColumn click");
            toggleShowNavColumn();
        });
        $(document).on("click", ".hideSideList", function(event) {
            hideSide("list");
            event.stopPropagation();
            event.preventDefault();
        });
        $(document).on("click", ".hideSide", function(event) {
            // While the timeline legend's locations list fills the left nav, its X also moves the list out
            // (localsite/js/timeline-legend.js), so the regular nav shows the next time the side nav opens.
            if (window._timelineLegendAllowSidebar && typeof window.moveLegendOffLeftNav === 'function') {
                try { window.moveLegendOffLeftNav(); } catch (e) { console.warn('moveLegendOffLeftNav failed:', e); }
            }
            hideSide("list");
            //////$('body').removeClass('bodyLeftMarginNone'); // For DS side over hero
            console.log(".hideSide click");
        });

        $(document).on("click", ".showNavColumn, #main-nav", function(event) {
          event.stopPropagation();
        });
        $(document).on('click', function(event) {
            if ($("#main-nav").is(':visible')) {
                if ($('#main-container').width() <= 800) {
                    //hideSide();
                }
            }
        });
        if (param["showapps"] && param["showapps"] == "false") {
            $(".showApps").hide();
            $("#appSelectHolder").hide();
        }
        if (param["showheader"] && param["showheader"] == "false") {

            //$(".filterPanel").addClass("filterPanel_fixed"); // This cause everything but top nav to disappear.
            //$(".filterbarOffset").hide();
            $(".headerOffset").hide();
            $("#headeroffset").hide();
            $(".headerOffset").hide();
            $("#headerbar").addClass("headerbarhide");

            // Insert for map filters since header.html file is not loaded.
            //$("body").prepend( "<div id='filterbaroffset' style='height:56px; pointer-events:none'></div>");

            // TO DO: Add support for custom headerpath

        } else {

            $(".headerOffset").show();
            $("#headeroffset").show();
            $(".headerOffset").show();

            // LOAD HEADER.HTML
            //if (earthFooter) {
                let headerFile;

                /*
                const current_code_path = page_scripts[page_scripts.length-1].src;
                console.log("current_code_path " + current_code_path);
                const slash_count = (current_code_path.match(/\//g) || []).length; // To set path to header.html
                if (slash_count <= 4) { // Folder is the root of site
                    // Currently avoid since "https://model.earth/" is prepended to climbpath above.
                    //headerFile = climbpath + "../header.html";
                }
                */

                if (param.header) {
                    headerFile = local_app.web_root() + param.header;
                } else if (param.headerFile) {
                    modelpath = ""; // Use the current repo when custom headerFile provided. Allows for site to reside within repo.
                    headerFile = param.headerFile;
                } else {
                    headerFile = localsitePath("header.html");
                }

                // Generic helper so a repo's own header.html (custom param.headerFile) can rewrite its
                // nav links from an absolute "/prefix/..." form to a relative "/..." form.
                window.stripNavPrefix = window.stripNavPrefix || function(prefix) {
                    if (!prefix) return;
                    var re = new RegExp("\\/" + prefix + "\\/", "g");
                    $("#sidecolumnContent a").each(function() {
                        var href = $(this).attr('href');
                        if (href) $(this).attr('href', href.replace(re, "/"));
                    });
                };

                //if (earthFooter && param.showSideTabs != "false") { // Sites including modelearth and neighborhood
                //  $(".showSideTabs").show(); // Before load headerFile for faster display.
                //}
                if (headerFile) {
                    // headerFile contains only navigation
                    //alert("headerFile " + headerFile);
                    waitForElm('#local-header').then((elm) => { 
                    $("#local-header").load(headerFile, function( response, status, xhr ) {
                        waitForElm('#sidecolumnContent').then((elm) => { // Resides in header.html
                            //alert("got sidecolumnContent");
                            console.log("Doc is ready, header file loaded, place #cloneLeft into #main-nav")

                            waitForElm('#main-nav').then((elm) => { // #main-nav is appended by this navigation.js script, so typically not needed.
                                $("#showNavColumn").show();
                                if(modelsite == "dreamstudio" || location.host.indexOf("localsite/seasons/") >= 0 || location.host.indexOf("dreamstudio") >= 0 || location.host.indexOf("planet.live") >= 0) {
                                    $("#sidecolumnContent a").each(function() {
                                      $(this).attr('href', $(this).attr('href').replace(/\/dreamstudio\//g,"\/"));
                                    });
                                }
                                let colEleLeft = document.querySelector('#sidecolumnContent');
                                let colCloneLeft = colEleLeft.cloneNode(true)
                                colCloneLeft.id = "cloneLeft";
                                $("#cloneLeftTarget").append(colCloneLeft);

                                waitForElm('#resourcesMenu').then((elm) => { // From info/template-main.html
                                    let colEleRight = document.querySelector('#sidecolumnContent');
                                    let colCloneRight = colEleRight.cloneNode(true)
                                    colCloneRight.id = "cloneRight";

                                    $("#sectionsMenu").prepend(colCloneRight);
                                    if (typeof addDesktopLinks === 'function') addDesktopLinks(); // DESKTOP link at the top of #cloneLeft and #cloneRight

                                    if (location.href.indexOf('desktop') >= 0 || modelsite=="dreamstudio" || location.host.indexOf('dreamstudio') >= 0 || location.href.indexOf('dreamstudio') >= 0 || location.href.indexOf('/swarm/') >= 0 || location.href.indexOf('/LinearA/') >= 0 || location.href.indexOf("planet.live") >= 0 || modelsite=="planet.live") {
                                        let prependFolder = "";
                                        //let storiesFile = "https://dreamstudio.com/seasons/episodes.md";
                                        let storiesFile = "/seasons/episodes.md";
                                        //console.log("location.href index: " + location.href.indexOf("/dreamstudio/"));
                                        if(location.host.indexOf('localhost') >= 0 && location.pathname.toLowerCase().indexOf('/dreamstudio') === 0) {
                                            prependFolder = "/dreamstudio"
                                            storiesFile = prependFolder + "/seasons/episodes.md";
                                        } else if (location.href.indexOf("dreamstudio") >= 0 || location.href.indexOf("planet.live") >= 0) {
                                            storiesFile = "/seasons/episodes.md";
                                        }
                                        waitForElm('#resourcesPanel').then((elm) => {
                                            // TO DO - Lazy load elsewhere, and avoid if already loaded
                                            loadMarkdown(webrootPath(storiesFile), "storiesDiv", "_parent");
                                            //let resourcesFile = prependFolder + "/resources.md";
                                            let resourcesFile = "/requests/resources/resources.md";
                                            loadMarkdown(webrootPath(resourcesFile), "resourcesMenu", "_parent");
                                        });
                                    }
                                });

                            });

                            // Move filterbarOffset and filterEmbedHolder immediately after body tag start.
                            // Allows map embed to reside below intro text and additional navigation on page.

                            //if (param.showSideTabs != "false") { // brig
                            
                            $("#filterEmbedHolder").insertAfter("#headeroffset");
                            ////$(".filterbarOffset").insertAfter("#headeroffset");
                            
                            //$(".filterbarOffset").insertAfter("#headerLarge");

                            // Not needed since moved into header.html
                            //$(".filterbarOffset").insertAfter("#headeroffset");

                            //$(".filterbarOffset").insertAfter("#header");
                            //$('body').prepend($(".filterbarOffset"));

                            //$(".filterbarOffset").hide();

                            // Make paths relative to current page
                            // Only updates right side navigation, so not currently necessary to check if starts with / but doing so anyway.
                            $("#local-header a[href]").each(function() {
                              if($(this).attr("href").toLowerCase().indexOf("http") < 0) {
                                if($(this).attr("href").indexOf("/") != 0) { // Don't append if starts with /
                                    //alert($(this).attr('href'))
                                    $(this).attr("href", modelpath + $(this).attr('href'));
                                }
                              }
                            });
                            $("#local-header img[src]").each(function() {
                                if($(this).attr("src").toLowerCase().indexOf("http") < 0) {
                                    if($(this).attr("src").indexOf("/") == 0) { // Starts with slash
                                        $(this).attr("src", local_app.web_root() + $(this).attr('src'));
                                    } else {
                                    $(this).attr("src", modelpath + $(this).attr('src'));
                                }
                              }
                            });

                            if(location.host.indexOf('neighborhood') >= 0) {
                                // Since deactivated above due to conflict with header logo in app.
                                $('.neighborhood').css('display', 'block');
                            }
                            waitForElm('#headerSiteTitle').then((elm) => { // Resides in template-main.html
                                if (param.titleArray && !param.headerLogo) {
                                    if (param.titleArray[1] == undefined) {
                                        if (param.titleArray[0] != undefined) {
                                            $('#headerSiteTitle').html(param.titleArray[0]);
                                        }
                                    } else {
                                        //let titleValue = "<span style='float:left'><a href='" + climbpath + "' style='text-decoration:none'>";
                                        let titleValue = "<span style='float:left'><a href='/' style='text-decoration:none'>";
                                        
                                        let modelsite = getModelsite();
                                        if (!param.titleArray && modelsite && modelsite.length && modelsite != "model.earth") {
                                            param.titleArray = modelsite.split(".");
                                        }
                                        titleValue += "<span style='color: #777;'>" + param.titleArray[0] + "</span>";
                                        for (var i = 1; i < param.titleArray.length; i++) {
                                            titleValue += "<span id='titleTwo' style='color:#bbb;margin-left:1px'>" + param.titleArray[i] + "</span>";
                                        }
                                        
                                        titleValue += "</a></span>";
                                        
                                            $('#headerSiteTitle').html(titleValue);
                                        

                                        let theState = $("#state_select").find(":selected").text();
                                        if (theState) {
                                            //$(".locationTabText").text(theState);
                                        }
                                    }
                                }
                            });

                            if (param.favicon) {
                                changeFavicon(param.favicon);
                            }

                            // Equivalent to checking for #headerbar, but using #localsiteDetails since template pages already have a #headerbar.
                            //waitForElm('#localsiteDetails').then((elm) => {
                            waitForElm('#headerbar').then((elm) => {
                                //alert("climbpath value: " + climbpath);

                                waitForElm('#headerLogo').then((elm) => {
                                    // Logos that already contain their own <a> aren't wrapped, since nested links get split apart.
                                    const setHeaderLogo = function(logoHtml) {
                                        if (/<a[\s>]/i.test(logoHtml)) {
                                            $('#headerLogo').html(logoHtml);
                                            $('#headerLogo a').first().attr('id', 'headerLogoLink');
                                        } else {
                                            $('#headerLogo').html("<a id='headerLogoLink' href='" + climbpath + "' style='text-decoration:none'>" + logoHtml + "</a>");
                                        }
                                    };
                                    if (!param.headerLogo && param.headerLogoSmall) {
                                        setHeaderLogo(param.headerLogoSmall);
                                    } else if (param.headerLogo) {
                                        setHeaderLogo(param.headerLogo);
                                    } else if (param.favicon) {
                                        let imageUrl = climbpath + ".." + param.favicon;
                                        $('#headerLogo').css('background-image', 'url(' + imageUrl + ')');
                                        $('#headerLogo').css('background-repeat', 'no-repeat');
                                    }
                                });

                                // Resides in map/filter.html
                                waitForElm('#logoholderbar').then((elm) => { // Note, #logoholderbar becomes available after #localsiteDetails
                                    if (param.headerLogoSmall) {
                                        $('#logoholderbar').html("<a href='" + climbpath + "' style='text-decoration:none'>" + param.headerLogoSmall+ "</a>");
                                    } else if (param.headerLogoNoText) {
                                        $('#logoholderbar').html("<a href='" + climbpath + "' style='text-decoration:none'>" + param.headerLogoNoText + "</a>");
                                    } else if (param.headerLogo) {
                                        $('#logoholderbar').html("<a href='" + climbpath + "' style='text-decoration:none'>" + param.headerLogo + "</a>");
                                    }
                                });

                                
                                // END WAS LIMITED TO HEADER
                                $(".headerOffset").show();
                                //$("#local-header").append( "<div id='filterbaroffset' style='display:none;height:56px; pointer-events:none; display:none'></div>"); // Might stop using now that search filters are in main.
                                if ($("#filterFieldsHolder").length) {
                                    //$("#filterbaroffset").css('display','block');
                                }

                                // Slight delay
                                setTimeout( function() {
                                    if ($("#filterFieldsHolder").length) {
                                        $("#filterbaroffset").css('display','block');
                                    }
                                }, 200);
                                setTimeout( function() {
                                    if ($("#filterFieldsHolder").length) {
                                        $("#filterbaroffset").css('display','block');
                                    }
                                }, 1000);

                                activateSideColumn();

                                if (location.host.indexOf('localhost') >= 0 && earthFooter) {
                                    showLeftIcon = true;
                                }
                            });
                            if (param["showheader"] && param["showheader"] == "false") {
                                // Don't show header
                                $("#headerbar").addClass("headerbarhide");
                            }
                        });
                    }); // End $("#header").load
                
                    });
                } // End header.html sidenav

                //waitForElm('#/icon?family=Material+Icons').then((elm) => {
                    // Only apply if id="/icon?family=Material+Icons" is already in DOM.
                    // Running here incase header has not loaded yet when the same runs in localsite.js.
                    if (document.getElementById("/icon?family=Material+Icons")) {
                        $(".show-on-load").removeClass("show-on-load");
                    }
                //});
            //}
        }

        if (param.headerFile) {
            //$(document).ready(function () {
            setTimeout( function() {
                //$('body').prepend($("#local-header"));
                $('.headerOffsetOne').prepend($("#local-header"));

                //$("#headerLarge").hide();
            }, 1000);
            //});
        }

        /*
        var link = document.querySelector("link[rel~='icon']");
        alert("link " + link);
        if (!link) {
            link = document.createElement('link');
            link.rel = 'icon';
            document.getElementsByTagName('head')[0].appendChild(link);
        }
        link.href = 'https://stackoverflow.com/favicon.ico';
        */

        if(document.getElementById("footer") == null) {
            $("#main-content").append( "<div id='main-footer' class='flexfooter noprint'></div>\r" );
        } else {
            $("#footer").prepend( "<div id='main-footer' class='flexfooter noprint'></div>\r" );
        }
        if (location.host.indexOf('localhost') >= 0 && param.showfooter != false && !param.footer) {
            earthFooter = true; // Need to drive localhost by settings in a file ignored by .gitignore
        }
        if (param["showfooter"] && param["showfooter"] == "false") {

        } else if (earthFooter || param.footer || location.href.indexOf("dreamstudio") >= 0 || location.href.indexOf("planet.live") >= 0) {
            var footerClimbpath = "";
            // Had ..
            let footerFile = localsitePath("footer.html"); // Wherever localsite was loaded from
            if (param.footer) {
                footerFile = param.footer; // Custom

                var footerFilePath = location.pathname + footerFile;
                if (footerFile.indexOf("/") > 0) {
                    footerFilePath = footerFilePath.substr(0, footerFilePath.lastIndexOf("/") + 1); // Remove file name
                }

                console.log("footerFilePath " + footerFilePath);

                var upLevelInstance = (footerFilePath.match(/\.\.\//g) || []).length; // count of ../ in path.

                var climbLevels = ""
                for (var i = 0; i < upLevelInstance; i++) { // Remove ../ for each found
                    climbLevels = climbLevels + "../";
                }       
                footerClimbpath = climbLevels; // Example: ../
                console.log("footerClimbpath (Levels up to current page): " + footerClimbpath);
            } else {
                footerClimbpath = climbpath;
            }
            $.get(footerFile, function(footerHtml) {
                console.log("footerFile: " + footerFile);
                // Its root-relative localsite files ("/localsite/...") are on the site localsite.js came from (localsiteSiteUrl)
                if (typeof localsiteSiteUrl === 'function') footerHtml = footerHtml.replace(/(src|href)="\/localsite\//g, (m, attr) => attr + '="' + localsiteSiteUrl('/localsite/'));
                $("#main-footer").html(footerHtml);
                let pageFolder = getPageFolder(footerFile);
                // Append footerClimbpath to relative paths
                makeLinksRelative("main-footer", footerClimbpath, pageFolder);
            });
        }

        // SIDE NAV WITH HIGHLIGHT ON SCROLL

        // Not currently using nav.html. Might use later for overrides. Primary side nav resides in header.
        if (1==2 && param["main-nav"]) {
            // Wait for header to load?

            let targetColumn = "#main-nav";
            // Had ..
            $(targetColumn).load( localsitePath("nav.html"), function( response, status, xhr ) {
                activateSideColumn();
            });
        }
        // END SIDE NAV WITH HIGHLIGHT ON SCROLL
    });
    } // end runBranding
} // end applyNavigation function


// Load when body div becomes available, faster than waiting for all DOM .js files to load.
waitForElm('#bodyloaded').then((elm) => {
  consoleLog("#bodyloaded becomes available");
  waitForElm('#datascape').then((elm) => { // Wait for navigation.js to set
    // .local reveal style moved to localsite.js so it also applies to pages that don't load navigation.js.

    // LOAD HTML TEMPLATE - Holds search filters and maps
    // View html source: https://model.earth/localsite/map
    // Consider pulling in HTML before DOM is loaded, then send to page once #datascape is available.

   if (param.insertafter && $("#" + param.insertafter).length) {
      $("#" + param.insertafter).append("<div id='datascape' style='display:none'></div>");
    } else if(document.getElementById("datascape") == null) {
      $('body').prepend("<div id='datascape' style='display:none'></div>");
    }

    if (param.showLeftIcon != false) { // && param.showheader == "true"
      // <div id='sideIcons' class='noprint bothSideIcons' style='displayX:none;z-index:3000'></div>
      //$('body').prepend("<div id='showNavColumn' class='showNavColumn' style='margin-top:64px;'><i class='material-icons show-on-load' style='font-size:35px; opacity:1; background:#fcfcfc; color:#333; padding-left:2px; padding-right:2px; border: 1px solid #555; border-radius:8px; min-width: 38px;'>&#xE5D2;</i></div>");
    }
    waitForElm('#pageControls').then((elm) => {
      // Move to start of pageControls if exists
      //$('#pageControls').prepend($('#sideIcons'));
    });
      

    if (param.showheader == "true" || param.showsearch == "true" || param.display == "everything" || param.display == "locfilters" || param.display == "map") {
      //if (param.templatepage != "true") { // Prevents dup header on map/index.html - Correction, this is needed. param.templatepage can probably be removed.
        //if (param.shownav != "true") { // Test for mentors page, will likely revise
          loadLocalTemplate();
        //}
      //}
    }
    
    // #infoFile - Holds input-output widgets
    // View html source: https://model.earth/localsite/info/template-charts.html
    onElmReady("#main-content", function() {
      $("#main-content").append("<div id='infoFile'></div>");

      // Move to bottom of main-content
      const infoFile = document.getElementById("infoFile");
      const mainContent = document.getElementById("main-content");
      mainContent.appendChild(infoFile);

      if (param.display == "everything") {
          let infoFileTemplate = theroot + "info/template-charts.html #template-charts"; // Including #template-charts limits to div within page, prevents other includes in page from being loaded.
          //alert("Before template Loaded infoFile: " + infoFile);
          $("#infoFile").load(infoFileTemplate, function( response, status, xhr ) {

            /*
            waitForElm('#industryFilters').then((elm) => {
              alert("Info Template Loaded: " + infoFile);
              $("#industryFilters").appendTo("#append_industryFilters");
            });
            */
          });
      }
    });

    // Move main-footer to the end of main-layout
    
	    let foundTemplate = false;
	    // When the template (map/index.html) becomes available
	    onElmReady('#templateLoaded', function() {
	      foundTemplate = true;
	      if (document.getElementById("footer") == null) {
	        $("#main-footer").appendTo("#main-content");
	      } else {
	        $("#main-footer").prependTo("#footer");
	      }
	    });
    if (foundTemplate == false) { // An initial move to the bottom - occurs when the template is not yet available.
      // Might reactivate
      //$("#main-footer").appendTo("#main-layout");
    }
    
  });
}); // End body ready

$(document).ready(function () {
    $(document).on("click", ".hideMenu", function(event) {
        $("#menuHolder").show();
        $("#menuHolder").css('margin-right','-250px');
        //$("#listingMenu").appendTo($(this).parent().parent());
        event.stopPropagation();
    });
    $(document).on("click", ".imagineLocation", function(event) {
        console.log("imagineLocation")
        imagineLocation();
    });
    $(document).on("click", ".hideAdvanced", function(event) {
        let hash = getHash();
        if ($(this).closest("#draggableSearch").length && !hash.locpop) {
            // The popup opened by .popAdvanced, without locpop in the hash
            $("#draggableSearch").hide();
            returnGeoviewContainer();
            return;
        }
        if (!hash.geoview) {
            $("#filterLocations").hide();
            // The floating #draggableSearch opens with locpop=true and no geoview (Change Location button)
            $("#draggableSearch").hide();
            if (hash.locpop) {
                goHash({'locpop':''});
            }
        } else {
            goHash({'locpop':'','geoview':''}); // Triggers closure
        }
    });
    $(document).on("click", ".popAdvanced", function(event) {
        popAdvanced(); // Avoids adding locpop to the hash
    });
    // On a narrow browser the popup covers the page, so any click in it (such as choosing a state) also closes it.
    // Not a click on a menu (select), which stays open for the choice. A native listener on document runs after
    // the jQuery click handlers, including those that stop propagation (the geoview options).
    document.addEventListener("click", function(event) {
        if (!window.matchMedia("(max-width: 800px)").matches) return;
        if (!event.target.closest || !event.target.closest("#draggableSearch") || event.target.closest("select")) return;
        if (getHash().locpop) {
            goHash({'locpop':''}); // hideAdvanced() closes it
        } else {
            $("#draggableSearch").hide();
            returnGeoviewContainer();
        }
    });
});

// Since we may sometimes load before JQuery avoiding $(document).on("click", ".showSections", function(event) { etc.
// sidetab changes use goHashNoHistory so panel navigation never creates browser history entries.
var _goSidetab = function(val) {
    (typeof goHashNoHistory === 'function' ? goHashNoHistory : goHash)({'sidetab': val});
};
document.addEventListener('click', function(event) {
    if (event.target.closest('.showSections')) {
        _goSidetab('sections');
        event.stopPropagation();
    }
    if (event.target.closest('.showResources')) {
        _goSidetab('resources');
        event.stopPropagation();
    }
    if (event.target.closest('.showTopics')) {
        _goSidetab('topics');
        event.stopPropagation();
    }
    if (event.target.closest('.showLocale')) {
        _goSidetab('locale');
        event.stopPropagation();
    }
    if (event.target.closest('.showSettings')) {
        _goSidetab('settings');
        event.stopPropagation();
    }
    if (event.target.closest('.showAccount')) {
        _goSidetab('account');
        event.stopPropagation();
    }
    if (event.target.closest('.contactUs')) {
        alert("The Contact Us link is not active.")
        event.stopPropagation();
    }
    if (event.target.closest('.shareThis')) {
        window.location = "https://www.addthis.com/bookmark.php?v=250&amp;pub=xa-4a9818987bca104e";
        event.stopPropagation();
    }
    if (event.target.closest('.showSeasons')) {
        _goSidetab('seasons');
        event.stopPropagation();
    }
    if (event.target.closest('.showDesktop')) { // Was .showDesktopNav
        _goSidetab('home');
        event.stopPropagation();
    }
});
function showTopics() {
    //closeExpandedMenus(event.currentTarget);
    if (!$.trim($("#mapList1").html())) { // If the location list is not empty, load the list of types.
        $("#sceneMenuInner").appendTo("#listingsPanelScroll");
        placeSceneMenuBar();
        showSceneMenu(getHash().show, "#listingsPanelScroll"); // Builds the scenes when not yet built
    }
    $(".showTopics").addClass("active");
    $("#listingsPanel").show();
    $("#rightSideTabs").show();
}
function showLocale() {
    $("#filterClickLocation").removeClass("filterClickActive");
    loadScript(theroot + 'js/navigation.js', function(results) { // Since pages like embeds don't pre-load nav
        openMapLocationFilter();
        $("#rightSideTabs").show();
        $("#filterLocations").appendTo($("#localeDiv"));
        $("#geomap").appendTo($("#rightTopMenu"));
        $("#locationFilterHolder").hide(); // Checked when opening with tab.
        $(".showLocale").addClass("active");
        $("#localePanel").show();
    });
}

// SETTINGS
$(document).on("change", "#sitesource", function(event) {
    // Options: Overview or Directory
    sitesource = $("#sitesource").val();
    Cookies.set('sitesource', $("#sitesource").val());
    setSitesource($("#sitesource").val());
    //event.stopPropagation();
});
$(document).on("change", "#sitelook", function(event) { // Dark mode
    if (typeof Cookies != 'undefined') {
        Cookies.set('sitelook', $("#sitelook").val());
    }
    setSitelook($("#sitelook").val());
});
$(document).on("change", "#headerlayout", function(event) {
    if (typeof Cookies != 'undefined') {
        Cookies.set('headerlayout', $("#headerlayout").val());
    }
    setHeaderLayout($("#headerlayout").val());
});
$(document).on("change", "#accesslocal", function(event) {
    setAccesslocal($("#accesslocal").val());
});
function shouldSyncStylelookToHash() {
    const pathname = (window.location && window.location.pathname ? window.location.pathname : '').replace(/\\/g, '/');
    return pathname.indexOf('/css/themes/') >= 0;
}
$(document).on("change", "#stylelook", function(event) { // Style theme
    const nextStylelook = normalizeSharedStylelookValue($("#stylelook").val(), "base");
    if (typeof Cookies != 'undefined') {
        Cookies.set('stylelook', nextStylelook);
    }
    if (typeof setStylelook === 'function') {
        setStylelook(nextStylelook);
    }
    if (shouldSyncStylelookToHash() && typeof goHash === 'function') {
        goHash({ style: nextStylelook });
    }
});
waitForElm('#stylelook').then(function(elm) {
    if (typeof populateStylelookSelect === 'function') {
        populateStylelookSelect(elm, 'settings');
    }
    const hash = typeof getHash === 'function' ? getHash() : {};
    if (hash.style !== undefined) {
        elm.value = normalizeSharedStylelookValue(hash.style, 'base');
        if (typeof Cookies != 'undefined') {
            Cookies.set('stylelook', normalizeSharedStylelookValue(hash.style, 'base'));
        }
    } else if (typeof Cookies != 'undefined' && Cookies.get('stylelook')) {
        elm.value = normalizeSharedStylelookValue(Cookies.get('stylelook'), 'base');
        if (shouldSyncStylelookToHash() && typeof goHash === 'function') {
            goHash({ style: elm.value });
        }
    }
});
document.addEventListener('hashChangeEvent', function() {
    const el = document.getElementById('stylelook');
    if (!el) return;
    const hash = typeof getHash === 'function' ? getHash() : {};
    if (hash.style !== undefined) {
        el.value = normalizeSharedStylelookValue(hash.style, 'base');
        if (typeof Cookies != 'undefined') {
            Cookies.set('stylelook', normalizeSharedStylelookValue(hash.style, 'base'));
        }
        if (typeof setStylelook === 'function') {
            setStylelook(hash.style || '');
        }
    }
});
// Desktop Port: digits only, saved once 4 digits are entered, cleared when emptied.
$(document).on("input", "#desktopPort", function(event) {
    const port = this.value.replace(/\D/g, "").slice(0, 4);
    if (this.value !== port) this.value = port;
    if (typeof Cookies == 'undefined') return;
    if (isDesktopPort(port)) {
        Cookies.set('desktopPort', port);
        setDesktopPort(port);
    } else if (port === "") {
        Cookies.remove('desktopPort');
        setDesktopPort("");
    }
});
$(document).on("change", "#desktopPort", function(event) { // Leaving the field with 1-3 digits restores the saved port
    if (this.value !== "" && !isDesktopPort(this.value)) {
        this.value = (typeof Cookies != 'undefined' && Cookies.get('desktopPort')) || "";
    }
});
$(document).on("change", "#devmode", function(event) { // Public or Dev
    if (typeof Cookies != 'undefined') {
        Cookies.set('devmode', $("#devmode").val());
    }
    const devmode = $("#devmode").val();
    setDevmode(devmode);
    if (devmode == "dev" && typeof recheckDesktopPort === 'function') {
        recheckDesktopPort(); // The DESKTOP link appears if a Desktop site has started since the last check
    }
    if (devmode != "dev") {
        let hash = getHash();
        if (hash.sidetab == "settings") {
            if (typeof goHashNoHistory === 'function') {
                goHashNoHistory({"sidetab":""}, "settings"); // sidetab changes don't add browser history entries
            } else if (typeof goHash === 'function') {
                goHash({"sidetab":""}, "settings");
            } else {
                updateHash({"sidetab":""}, true, "settings");
            }
        } else {
            updateHash({}, true, "settings");
        }
    }
});
$(document).on("change", "#onlinemode", function(event) { // Online or Offline
    if (typeof Cookies != 'undefined') {
        Cookies.set('onlinemode', $("#onlinemode").val());
    }
    if ($("#onlinemode").val() == "false") {
        Cookies.set('showlog','1'); // Could be an icon
    }
    setOnlinemode($("#onlinemode").val());
});
$(document).on("change", "#globecenter", function(event) { // Map center
    if (typeof Cookies != 'undefined') {
        Cookies.set('globecenter', $("#globecenter").val());
    }
    if ($("#globecenter").val() == "me") {
        getGeolocation(); // User gets prompted for location
        $("#globeLatitude").val(localStorage.latitude);
        $("#globeLongitude").val(localStorage.longitude);
        setGlobecenter($("#globecenter").val());
    } else {
        setGlobecenter($("#globecenter").val());
    }
    showGlobeCenter();
});
// A Latitude and Longitude typed in Settings become My Location, and the open Earth map moves there.
$(document).on("change", "#globeLatitude, #globeLongitude", function(event) {
    var lat = parseFloat($("#globeLatitude").val());
    var lon = parseFloat($("#globeLongitude").val());
    if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return;
    localStorage.latitude = lat;
    localStorage.longitude = lon;
    $("#globecenter").val("me");
    if (typeof Cookies != 'undefined') {
        Cookies.set('globecenter', 'me');
    }
    showGlobeCenter();
});
$(document).on("change", "#modelsite", function(event) {
    setModelsite($("#modelsite").val());
    if ($("#pagesiteOnly").is(":checked")) { // This page only. The cookie other pages use is unchanged.
        savePagesite($("#modelsite").val());
        updateHash({"show":""});
        closeSideTabs();
        location.reload();
    } else if (typeof Cookies != 'undefined') {
        updateHash({"show":""});
        savePagesite(''); // Stop using a page-only site here, so this page follows the cookie
        Cookies.set('modelsite', $("#modelsite").val());

        closeSideTabs();
        // Apply the cookie
        location.reload();
    }
});
$(document).on("change", "#pagesiteOnly", function(event) {
    const priorModelsite = getModelsite();
    if ($(this).is(":checked")) {
        savePagesite($("#modelsite").val()); // Keep the current site on this page, whatever other pages use
    } else {
        savePagesite('');
    }
    if (getModelsite() !== priorModelsite) { // Unchecked: this page returns to the cookie's site
        updateHash({"show":""});
        closeSideTabs();
        location.reload();
    }
});
$(document).on("change", ".sitebasemap", function(event) {
    sitebasemap = $(".sitebasemap").val();
    if (typeof Cookies != 'undefined') {
        Cookies.set('sitebasemap', $(".sitebasemap").val());
    }
    //event.stopPropagation();
});

waitForElm('#mainHero').then((elm) => {
    waitForElm('#mapFilters').then((elm) => {
        //$("#datascape").prependTo($("#mainHero"));
        //$("#filterFieldsHolder").show();
    });
});
$(document).on("change", "#mainhero", function(event) { // Public or Dev
    if (typeof Cookies != 'undefined') {
        Cookies.set('mainhero', $("#mainhero").val());
    }
    if ($("#mainhero").val() == "globe") {
        getGeolocation(); // User gets prompted for location
        $("#globeLatitude").val(localStorage.latitude);
        $("#globeLongitude").val(localStorage.longitude);
        showEarth("show");
        setGlobecenter($("#globecenter").val());
        $("#mainHero").hide();
    } else {
        $("#globalMapHolder").hide();
        $("#mainHero").show();
        console.log("Not yet fully implemented.");
    }

    if ($("#mainhero").val() == "gitrepo") {
        $("#gitrepoHolder").show();
    } else {
        $("#gitrepoHolder").hide();
    }
});

function setSitesource(sitesource) {
    console.log("setSitesource inactive");
    /*
    if ($("#sitesource").val() == "directory") {
        //$('.navTopHolder').hide();
        $('.navTopInner').hide();
        if (!embedded()) { // Settings would become hidden if embedded.
            $(".topButtons").hide();
        }
        $('.mapBarHolder').hide();
    } else {
        $('.navTopInner').show();
        $('.navTopHolder').show();
    }
    */
}

$(document).on("click", ".showPrintOptions, .print_button", function(event) {
    $('.menuExpanded').hide();
    $('.printOptionsText').show();
    $('.printOptionsHolderWide').show();
    event.stopPropagation();
});

$(document).on("click", ".showTheMenu", function(event) { // Seasons
    console.log("Clicked .showTheMenu");
        $(".navLinks").show();
        //$("#showSideTabs").hide();
    event.stopPropagation();
});

$(document).on("click", ".showSideTabs", function(event) {
    // Prevent any left navigation mobile menu from interfering
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    
    // Close any open left mobile navigation on mobile devices
    if (window.innerWidth <= 600) {
        const sidenav = document.getElementById('side-nav');
        const overlay = document.getElementById('mobile-overlay');
        if (sidenav?.classList.contains('mobile-open')) {
            sidenav.classList.remove('mobile-open');
            overlay?.classList.remove('active');
        }
    }
    
    let hash = getHash();
    let modelsite = getModelsite();
    if (hash.sidetab) {
        closeSideTabs();
    } else if (typeof goHashNoHistory === 'function') {
        // Use replaceState so opening Settings doesn't create a history entry the user must back through
        if(location.href.indexOf("/seasons") >= 0) {
            goHashNoHistory({'sidetab':'seasons'});
        } else {
            goHashNoHistory({'sidetab':'sections'});
        }
    } else {
        if(location.href.indexOf("/seasons") >= 0) {
            updateHash({'sidetab':'seasons'});
        } else {
            updateHash({'sidetab':'sections'});
        }
        showSideTabs();
    }
});

$(document).on('click', '.closeParent', function () {
    $(this).parent().fadeOut();
    event.stopPropagation();
});
$(document).on("click", ".closeSideTabs", function(event) {
    closeSideTabs();
    event.stopPropagation();
});
// Function to auto-close right navigation on narrow screens
function autoCloseRightNavOnNarrow() {
    if (window.innerWidth <= 1000) {
        (typeof goHashNoHistory === 'function' ? goHashNoHistory : goHash)({'sidetab':''});
    }
}

$(document).on("click", ".showEarth", function(event) {
    let latLonZoom = getDefaultGlobeLatLonZoom("511"); // The Map Center setting (North America by default), or My Location
    let hashBefore = (typeof getHash === 'function') ? getHash() : {};
    showEarth("show");
    autoCloseRightNavOnNarrow();
    updateHash({"sidetab":"","geoview":"earth","earth":getEarthHashValue(hashBefore, latLonZoom)});
    if (!hashBefore.earth && !hashBefore['']) {
        centerEarthOnHashRegion(true).then((moved) => { if (moved) showGlobalMap(getEarthMapUrlFromHash(latLonZoom)); });
    }
    event.stopPropagation();
});

// Back and Forward icons (.historyBack, .historyForward, beside the Settings title) step through the
// browser history, for kiosk windows without browser buttons. Each shows only when there's a page to go to:
// the Navigation API's canGoBack/canGoForward where available, else Back when the history has more than
// one entry, with Forward hidden (its position in the history isn't known).
$(document).on("click", ".historyBack", function(event) {
    history.back();
    event.stopPropagation();
});
$(document).on("click", ".historyForward", function(event) {
    history.forward();
    event.stopPropagation();
});
function updateHistoryNav() {
    const nav = window.navigation;
    const canBack = nav && 'canGoBack' in nav ? nav.canGoBack : history.length > 1;
    const canForward = nav && 'canGoForward' in nav ? nav.canGoForward : false;
    document.querySelectorAll('.historyBack').forEach(btn => { btn.style.display = canBack ? '' : 'none'; });
    document.querySelectorAll('.historyForward').forEach(btn => { btn.style.display = canForward ? '' : 'none'; });
}
if (window.navigation && typeof window.navigation.addEventListener === 'function') {
    window.navigation.addEventListener('currententrychange', updateHistoryNav);
}
window.addEventListener('popstate', updateHistoryNav);
document.addEventListener('hashChangeEvent', updateHistoryNav, false);
waitForElm('.historyBack').then(updateHistoryNav); // once the template's icons are in the page

// Link icon (.showPageUrl, beside the Settings title): a popup with the current URL and a copy icon, since a
// kiosk window has no address bar. Kept current as the hash changes. Closes on a click elsewhere or Escape.
function updatePageUrlPopup() {
    document.querySelectorAll('.pageUrlText').forEach(el => { el.textContent = location.href; });
    document.querySelectorAll('.copyPageField .material-icons').forEach(icon => { icon.textContent = 'content_copy'; });
}
// Fixed under the link icon, right edges aligned, widening leftward (kept 16px inside the window)
function placePageUrlPopup(popup, btn) {
    const rect = btn.getBoundingClientRect();
    popup.style.top = (rect.bottom + 6) + 'px';
    popup.style.right = Math.max(16, window.innerWidth - rect.right) + 'px';
}
function closePageUrlPopup() {
    document.querySelectorAll('.pageUrlPopup').forEach(popup => { popup.hidden = true; });
    document.querySelectorAll('.showPageUrl').forEach(btn => btn.setAttribute('aria-expanded', 'false'));
}
$(document).on("click", ".showPageUrl", function(event) {
    const popup = this.closest('.menuTitleRow').querySelector('.pageUrlPopup');
    const opening = popup.hidden;
    closePageUrlPopup();
    if (opening) {
        updatePageUrlPopup();
        placePageUrlPopup(popup, this);
        popup.hidden = false;
        this.setAttribute('aria-expanded', 'true');
    }
    event.stopPropagation();
});
// Copies the field to the icon's left; the icon turns to a check mark
$(document).on("click", ".copyPageField", function(event) {
    const field = this.parentElement.querySelector('.pageUrlField');
    const icon = this.querySelector('.material-icons');
    if (field && navigator.clipboard) {
        navigator.clipboard.writeText(field.textContent).then(() => { icon.textContent = 'check'; }, () => { icon.textContent = 'error'; });
    }
    event.stopPropagation();
});
document.addEventListener('click', function(event) {
    if (!event.target.closest('.pageUrlPopup, .showPageUrl')) closePageUrlPopup();
});
document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') closePageUrlPopup();
});
window.addEventListener('resize', function() {
    document.querySelectorAll('.pageUrlPopup:not([hidden])').forEach(popup => {
        const btn = popup.closest('.menuTitleRow').querySelector('.showPageUrl');
        if (btn) placePageUrlPopup(popup, btn);
    });
});
window.addEventListener('popstate', updatePageUrlPopup);
document.addEventListener('hashChangeEvent', updatePageUrlPopup, false);

// .reloadPage (beside .showEarth): reloads the page. Browsers leave full screen on a reload and only
// re-enter it from a user gesture, so when reloading from full screen the first click or key press
// afterward (other than Escape) returns to it. The hash, e.g. detailfull=true, carries the rest of the view.
$(document).on("click", ".reloadPage", function(event) {
    try {
        if (document.fullscreenElement) sessionStorage.setItem('reloadFullscreen', '1');
    } catch (e) {}
    location.reload();
});
(function restoreFullscreenAfterReload() {
    let wasFullscreen = false;
    try {
        wasFullscreen = sessionStorage.getItem('reloadFullscreen') === '1';
        sessionStorage.removeItem('reloadFullscreen');
    } catch (e) {}
    if (!wasFullscreen) return;
    const onGesture = (e) => {
        if (e.type === 'keydown' && e.key === 'Escape') return;
        if (e.target.closest && e.target.closest('#detailArrows')) return; // the tour arrows (team/js/map.js) keep the window's size
        document.removeEventListener('pointerdown', onGesture, true);
        document.removeEventListener('keydown', onGesture, true);
        const page = document.documentElement;
        if (!document.fullscreenElement && page.requestFullscreen) {
            page.requestFullscreen().catch(() => {});
        }
    };
    document.addEventListener('pointerdown', onGesture, true);
    document.addEventListener('keydown', onGesture, true);
})();

// Settings > Reload Icon (#reloadIconPosition): Hidden or Top Setting, saved in localStorage.
// The .reloadPage icon (its .reloadPageHolder) shows only for Top Setting.
function getReloadIconPosition() {
    try { return localStorage.getItem('reloadIconPosition') || 'hidden'; } catch (e) { return 'hidden'; }
}
function setReloadIconPosition(position) {
    $(".reloadPageHolder").toggle(position === 'top');
}
onElmReady('#reloadIconPosition', function(select) {
    const position = getReloadIconPosition();
    select.value = position;
    setReloadIconPosition(position);
});
$(document).on("change", "#reloadIconPosition", function(event) {
    try { localStorage.setItem('reloadIconPosition', this.value); } catch (e) {}
    setReloadIconPosition(this.value);
});

// Auto-close right navigation when dropdowns change in settings panel on narrow screens
$(document).on("change", ".settingsPanel select", function(event) {
    autoCloseRightNavOnNarrow();
});

// Auto-close right navigation when any input changes in settings panel on narrow screens  
$(document).on("change", ".settingsPanel input", function(event) {
    autoCloseRightNavOnNarrow();
});
function showEarth(show) {
    if ($("#mainEarthDisplay").is(':visible') && show != "show") {
        $("#mainEarthDisplay").hide();
        //$("#globalMapHolder").show();
        $("#hero_holder").show();
        closeSideTabs();
    } else {
        includeCSS3(localsitePath('css/leaflet.css'),''); // For zoom icons
        //$("#globalMapHolder").hide(); // Home page nullschool map.
        $("#globalMapHolder").show();

        // TO DO: Close if mobile
        //closeSideTabs();

        $("#hero_holder").hide();
        // Add a setting to choose map: Temperatures or just wind
        // Big blue: https://earth.nullschool.net/#current/wind/surface/level/orthographic=-35.06,40.67,511
        let latLonZoom = getDefaultGlobeLatLonZoom("511"); // The Map Center setting (North America by default), or My Location
        showGlobalMap(getEarthMapUrlFromHash(latLonZoom));
    }
}
$(document).click(function(event) { // Hide open menus
    if($("#menuHolder").css('display') !== 'none') {
        $("#menuHolder").hide(); // Since menu motion may freeze when going to another page.
        if (!$(event.target).parents("#menuHolder").length) {
            //event.preventDefault(); // Using requires double click
        }
    }
    //$("#filterLocations").hide();
});

// One load of the layers .json, shared by the Topics menu and the show topic's full title (refreshShowTopicTitles)
let localObjectLayersLoad;
function loadLocalObjectLayers(layerName, callback) { // layerName is not currently used
    //alert("loadLocalObjectLayers " + layerName);
    callback = callback || function() {};
    if (localObjectLayersLoad) {
        localObjectLayersLoad.then(callback);
        return;
    }
    let layersLoaded;
    localObjectLayersLoad = new Promise(resolve => { layersLoaded = resolve; });
    // Do we need to load this function on init, for state hash for layers requiring a state.

    let hash = getHash();

    // Greenville:
    // https://github.com/codeforgreenville/leaflet-google-sheets-template
    // https://data.openupstate.org/map-layers

    //var layerJson = local_app.community_data_root() + "us/state/GA/ga-layers.json"; // CORS prevents live
    // The URL above is outdated. Now resides here:
    let layerJson = local_app.localsite_root() + "info/data/ga-layers-array.json";
    if(location.host.indexOf("georgia") >= 0) {
        // For B2B Recyclers, since localsite folder does not reside on same server.
        layerJson = "https://model.earth/localsite/info/data/ga-layers-array.json";
        console.log("Set layerJson: " + layerJson);
    }
    if (localObject.layers.length >= 0) {
        layersLoaded();
        callback();
        return;
    }
    let layerObject = (function() {
        //alert("loadLocalObjectLayers layerObject " + layerName);
        if(!localObject.layers) {
            console.log("Error: no localObject.layers");
        }
        $.getJSON(layerJson, function (layers) {

            //console.log("The localObject.layers");
            //console.log(localObject.layers);

            // Create an object of objects so show.hash is the layers key
            $.each(layers, function (i) {

                // To Do, avoid including "item" in object since it is already the key.
                localObject.layers[layers[i].item] = layers[i];

                //$.each(layerObject[i], function (key, val) {
                //    alert(key + val);
                //});
            });
            refreshShowTopicTitles(); // "Filming Locations" rather than "Cameraready Locations"

            console.log("The localObject 2");
            console.log(localObject);

            //console.log("The localObject.layers");
            //console.log(localObject.layers);

            let layer = hash.show;
            //alert(hash.show)
            //alert(localObject.layers[layer].state)

            // These should be lazy loaded when clicking menu
            //displaySceneMenu(0, hash.show, "main");
            //displayHexagonMenu("", layerObject);
            
            if (!hash.show && !param.show) { // INITial load
                if ($("body").width() >= 800) {
                    //showSceneMenu(hash.show, "#sceneMenu");
                }
            }
            layersLoaded();
            callback();
            return;
            //return layerObject;

        }).fail(function(jqxhr, textStatus) {
            localObjectLayersLoad = null; // The next call, such as opening the Topics menu, fetches again
            console.warn("loadLocalObjectLayers: " + layerJson + " did not load (" + textStatus + ")");
        });
    })(); // end layerObject
    
} // end loadLocalObjectLayers

// SCENE MENU
// The Topics menu (to be renamed Scenes) shows a scene for each menulevel 1 layer in localObject.layers.
// Each layout sets the scenes' image format (circle, landscape, square or portrait) and where each scene's
// select button sits (OnImage or ByTitle). The select button is a radio button, and may later be a checkbox.
// The layout selector (.sceneLayoutSelect) in the menu's upper right, beside the close X, shows the current layout's icon.
// Hovering it, or clicking it on a touch screen, opens a popup of the layouts by name.
const sceneLayouts = {
    // In the layout popup's order. Circle View is the default (getSceneLayout).
    column: {title: 'Columns', icon: '&#xE8F0;', imageFormat: 'landscape', selectPosition: 'OnImage'}, // view_module
    // itemBackground: a grey background behind each scene (.sceneItemBackground), rather than only its border
    grid: {title: 'Grid', icon: '&#xE8EF;', imageFormat: 'square', selectPosition: 'ByTitle', itemBackground: false}, // view_list, mirrored (search-filters.css)
    circles: {title: 'Circles', icon: '&#xE945;', imageFormat: 'circle', selectPosition: 'OnImage'} // drag_indicator, turned to 6 dots (search-filters.css)
};
function getSceneLayout() {
    let layout = null;
    try {
        layout = localStorage.getItem('sceneLayout');
        if (layout === 'thumb') layout = 'column'; // Column View was Thumb View
        if (!layout && localStorage.getItem('bigThumbLayout') === 'stack') layout = 'column'; // Prior key, where Column View was "stack"
    } catch (e) {}
    return sceneLayouts[layout] ? layout : 'circles';
}
function showSceneMenu(activeLayer, insertInto) {
    $("#menuHolder").css('margin-right','-250px');
    if (insertInto == "#sceneMenu") {
        $("#scenePanelHolder").show();
    } else {
        $("#scenePanelHolder").hide();
        $(".showApps").removeClass("filterClickActive"); updateHash({'appview':''});
    }
    if (!$("#sceneMenuInner").length) {
        displaySceneMenu(activeLayer, insertInto);
    }
}

function removeFrontFolder(path) {
    //return("../.." + path);
    return(path);
}
function getDirectLink(livedomain,directlink,rootfolder,hashStr) {
    let hash = getHash();
    if (directlink) {
        directlink = removeFrontFolder(directlink);
    } else if (rootfolder) {
        if (rootfolder.indexOf('/explore/') < 0) {
            //rootfolder = "/explore/" + rootfolder;
        }
        directlink = removeFrontFolder(rootfolder + "#" + hashStr);
    } else {
        //directlink = removeFrontFolder("/explore/#" + hashStr);
    }
    if (hash.state && directlink && directlink.indexOf('state=') < 0) {
        if (directlink.indexOf('#') >= 0) {
            directlink = directlink + "&state=" + hash.state;
        } else {
            directlink = directlink + "#state=" + hash.state;
        }
    }
    if (livedomain && location.host.indexOf('localhost') < 0) {
        return(livedomain + directlink);
    } else {
        return(directlink);
    }
}
function access(minlevel,alevel) {
    var level = 0;
    if (alevel) { level = parseInt(alevel) }
    if (minlevel >= level) {
        //consoleLog("TRUE minlevel " + minlevel + " level " + level);
        return true;
    } else {
        //consoleLog("FALSE minlevel " + minlevel + " level " + level);
        return false;
    }
}
// Builds #sceneMenuInner in insertInto, with the menu bar (layout selector and close X) and the scenes in the saved layout.
function displaySceneMenu(activeLayer, insertInto) {
    loadLocalObjectLayers(activeLayer, function() {
        waitForElm('#scenePanelHolder').then(() => {
            if ($("#sceneMenuInner").length) return; // Built by an earlier call
            $(insertInto).append("<div id='sceneMenuInner' class='sceneMenuInner'>" + sceneMenuBarHtml() + "</div>");
            $("#sceneMenuInner .sceneMenuControls").append($(".hideApps.close-X").first());
            if (typeof updateDarkModeToggles === 'function') updateDarkModeToggles(); // light_mode or dark_mode icon
            placeSceneMenuBar();
            renderScenes(getSceneLayout());
            if (typeof ResizeObserver !== 'undefined') {
                // Also runs when the menu opens, since its size changes from zero
                new ResizeObserver(balanceSceneColumns).observe(document.getElementById('sceneMenuInner'));
            }
            if (activeLayer) {
                $(".sceneItem[show='" + activeLayer + "']").addClass("sceneActive");
                const activeTitle = $(".sceneItem[show='" + activeLayer + "'] .sceneTitle").text();
                if (activeTitle) { // Keep prior if activeLayer is not among the scenes
                    $("#showAppsText").attr("title", activeTitle);
                }
            }
        });
    });
}
// The state for scenes limited to a state (geo-limited): the hash's state, else param.state, the state select,
// or the Georgia site.
function sceneMenuStateAbbr() {
    const hash = getHash();
    let stateAbbr = $("#state_select").find(":selected").val();
    if (param.state) {
        stateAbbr = param.state.split(",")[0];
    }
    if (hash.state) {
        stateAbbr = hash.state.split(",").filter(s => s.length === 2)[0] || stateAbbr; // Omits state=all
    }
    const modelsite = getModelsite();
    if (!stateAbbr && (modelsite == "model.georgia" || location.host.indexOf("georgia") >= 0 || location.host.indexOf("locations.pages.dev") >= 0)) {
        stateAbbr = "GA";
    }
    return stateAbbr ? stateAbbr.substring(0,2).toUpperCase() : "";
}
// Writes the scenes into #sceneMenuInner in a layout from sceneLayouts, keeping the selected scene.
function renderScenes(layout) {
    const inner = $("#sceneMenuInner");
    const selected = inner.find(".sceneItem.sceneActive").attr("show"); // Including one selected but not yet submitted
    const options = Object.assign({stateAbbr: sceneMenuStateAbbr()}, sceneLayouts[layout]);
    let html = "";
    for (const key in localObject.layers) {
        const scene = localObject.layers[key];
        if (scene.menulevel == "1" && access(0, scene.menuaccess) && scene.item != "main" && scene.section != "Admin" && scene.title != "") {
            html += sceneHtml(scene, options);
        }
    }
    inner.attr("data-layout", layout).toggleClass("sceneItemBackground", !!options.itemBackground).find(".sceneItem").remove();
    inner.css("grid-template-columns", ""); // balanceSceneColumns() sets them for the new layout
    inner.append(html);
    if (selected) inner.find(".sceneItem[show='" + selected + "']").addClass("sceneActive");
    setSceneLayoutBtn(layout);
    balanceSceneColumns();
}
// One scene. options.imageFormat: circle, landscape, square or portrait.
// options.selectPosition: OnImage (over the image's corner) or ByTitle (before the title).
// options.stateAbbr: the state, to show scenes limited to it.
function sceneHtml(scene, options) {
    const imageFormat = options.imageFormat || 'circle';
    const selectPosition = options.selectPosition || 'OnImage';
    const title = scene.thumbtitle || scene.section || scene.primarytitle;
    const image = removeFrontFolder(scene.bigthumb || scene.image);
    const href = getDirectLink(scene.livedomain, scene.directlink, scene.rootfolder, scene.item);
    // Without a directlink, the scene opens with sceneClick(), which carries the page's hash.
    // data-path is its rootfolder, or "" to stay on a map or info page.
    let path = null;
    if (!scene.directlink) {
        if (scene.rootfolder) {
            path = scene.rootfolder;
        } else if (location.pathname.indexOf('/map/') >= 0 || location.pathname.indexOf('/info/') >= 0) {
            path = "";
        }
    }
    const geoLimited = scene.states == "GA"; // Shown for Georgia (geo-US13). TODO: Other states
    const select = "<span class='sceneSelect'></span>";
    const titleShort = $("<div>").html(title).text().length < 30; // Kept on one line in Grid view
    const classes = "sceneItem image" + imageFormat.charAt(0).toUpperCase() + imageFormat.slice(1) + " select" + selectPosition + (titleShort ? " titleShort" : "") + (geoLimited ? " geo-US13 geo-limited" : "");
    return "<div class='" + classes + "' show='" + scene.item + "'" + (geoLimited && options.stateAbbr != "GA" ? " style='display:none'" : "") + ">" +
        "<a class='sceneLink'" + (href ? " href='" + href + "'" : "") + (path !== null ? " data-path='" + path + "'" : "") + ">" +
        "<div class='sceneImage' style='background-image:url(" + image + ")'>" + (selectPosition == 'OnImage' ? select : "") + "</div>" +
        "<div class='sceneTitle'>" + (selectPosition == 'ByTitle' ? select : "") + "<span class='sceneTitleText'>" + title + "</span></div>" +
        (scene.thumbTitleSecondary ? "<div class='sceneSecondary'>" + scene.thumbTitleSecondary + "</div>" : "") +
        "</a></div>";
}
// The menu bar: the title at the left, and at the right the layout selector, the dark/light mode toggle
// (.darkModeToggle, as in Settings, handled by localsite.js), then the close X that displaySceneMenu() appends.
function sceneMenuBarHtml() {
    let options = "";
    for (const layout in sceneLayouts) {
        options += "<div class='sceneLayoutOption' data-layout='" + layout + "'><i class='material-icons sceneLayoutIcon' data-layout='" + layout + "'>" + sceneLayouts[layout].icon + "</i>" + sceneLayouts[layout].title + "</div>";
    }
    return "<div class='sceneMenuBar'><div class='sceneMenuTitle'><b>Create a Scene</b> - Choose an industry and topic</div>" +
        "<div class='sceneMenuControls'><div class='sceneLayoutSelect'><i class='material-icons sceneLayoutIcon sceneLayoutBtn' aria-label='Layout'></i>" +
        "<div class='sceneLayoutPopup'>" + options + "</div></div>" +
        "<div class='darkModeToggle' role='button' title='Toggle dark mode' aria-pressed='false'><i class='material-icons'>light_mode</i></div>" +
        "</div></div>";
}
// Shows the current layout's icon on the selector, and marks it in the popup
function setSceneLayoutBtn(layout) {
    $('.sceneLayoutBtn').attr('data-layout', layout).html(sceneLayouts[layout].icon);
    $('.sceneLayoutOption').removeClass('active').filter("[data-layout='" + layout + "']").addClass('active');
}
// Hover opens the popup (search-filters.css). A click opens it too, for touch screens.
$(document).on('click', '.sceneLayoutBtn', function() {
    $(this).closest('.sceneLayoutSelect').toggleClass('open');
});
$(document).on('click', '.sceneLayoutOption', function() {
    const layout = $(this).attr('data-layout');
    try { localStorage.setItem('sceneLayout', layout); } catch (e) {}
    $('.sceneLayoutSelect').removeClass('open');
    renderScenes(layout);
});
document.addEventListener('click', function(e) { // A click elsewhere closes the popup
    if (!e.target.closest || !e.target.closest('.sceneLayoutSelect')) {
        $('.sceneLayoutSelect.open').removeClass('open');
    }
});
// In the Topics menu (#sceneMenu), the menu bar spans the top of #topicsPanel, above the scenes and the
// impact set buttons. Elsewhere, as in the side panel, it leads #sceneMenuInner's grid.
// Called after #sceneMenuInner is built or moved.
function placeSceneMenuBar() {
    const inner = $("#sceneMenuInner");
    const bar = $(".sceneMenuBar").first();
    if (!inner.length || !bar.length) return;
    if (inner.parent().is("#sceneMenu") && $("#topicsPanel").length) {
        bar.prependTo("#topicsPanel");
    } else {
        bar.prependTo(inner);
    }
}
// Grid View: flexible columns, each as wide as its widest scene, as many as fit on a row.
// Column View: fewer columns when the last row would leave blank space, e.g. 5 scenes in 3 columns rather
// than 4. Columns are at least 220px, as in search-filters.css, and stay under 400px, so the images don't
// get too big (10 scenes stay in 3 columns rather than 2).
function balanceSceneColumns() {
    const inner = document.getElementById('sceneMenuInner');
    if (!inner) return;
    const layout = inner.getAttribute('data-layout');
    if (layout === 'grid') {
        // Flexible columns, each as wide as its widest scene (up to 400px), so there's little blank space beside
        // the images. As many columns as fit on a row: all the scenes, until the menu narrows.
        const count = Array.from(inner.querySelectorAll('.sceneItem')).filter(el => el.offsetHeight > 0).length;
        if (!count || !inner.clientWidth) return; // Hidden
        const style = getComputedStyle(inner);
        const width = inner.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const gap = parseFloat(style.columnGap) || 0;
        let columns = "minmax(0, 1fr)"; // One column, narrower than its widest scene
        for (let cols = count; cols >= 1; cols--) {
            inner.style.gridTemplateColumns = "repeat(" + cols + ", fit-content(400px))";
            // The computed value lists each column's resolved width in px
            const used = getComputedStyle(inner).gridTemplateColumns.split(" ").reduce((sum, w) => sum + parseFloat(w), 0) + gap * (cols - 1);
            if (used <= width + 0.5) {
                columns = inner.style.gridTemplateColumns;
                break;
            }
        }
        inner.style.gridTemplateColumns = columns;
        return;
    }
    if (layout !== 'column') {
        inner.style.gridTemplateColumns = "";
        return;
    }
    const style = getComputedStyle(inner);
    const width = inner.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const count = Array.from(inner.querySelectorAll('.sceneItem')).filter(el => el.offsetHeight > 0).length;
    if (!width || !count) return; // Hidden
    const gap = parseFloat(style.columnGap) || 0;
    const maxCols = Math.max(1, Math.min(count, Math.floor((width + gap) / (220 + gap))));
    let best = maxCols;
    let bestBlank = (maxCols - count % maxCols) % maxCols;
    const minCols = Math.max(Math.ceil(maxCols / 2), Math.ceil((width + gap) / (400 + gap))); // At most halving the columns
    for (let cols = maxCols - 1; cols >= minCols; cols--) {
        const blank = (cols - count % cols) % cols;
        if (blank < bestBlank) {
            best = cols;
            bestBlank = blank;
        }
    }
    const columns = "repeat(" + best + ", minmax(0, 1fr))";
    if (inner.style.gridTemplateColumns !== columns) inner.style.gridTemplateColumns = columns;
}
function showClassInline(theclass) {
    //alert("showClassInline " + theclass);
    // Load when body head becomes available, faster than waiting for all DOM .js files to load.
    // Append -hide to hide a div for a site.
    // :not(body) because stylelook themes add their name to body (body.georgia). An inline body ignores
    // margin-right, so .bodyRightMargin couldn't narrow the page when #rightSideTabs opened.
    var style = document.createElement('style');
    style.textContent = theclass + ':not(body) {display: inline !important; background-image: none !important} ' + theclass + '-hide {display:none}' + theclass + '-x {display:none}';
    document.head.appendChild(style);
}
function imagineLocation() {
    if (location.href.indexOf('/info') == -1) {
        updateHash({"geoview":""}); // Prevents location filter from remaining open after redirect.
        location.href = localsitePath("info/") + location.hash;
        return;
    }
    updateHash({"imgview":"state","geoview":"","appview":""}); // Should this reside in hideAdvanced()?
    hideAdvanced();
}
function hideAdvanced() {
    console.log("hideAdvanced");
    // Should we show a search icon when closing?
    $(".fieldSelector").hide();
    $("#filterLocations").hide();
    $("#imagineBar").hide();
    $("#filterClickLocation").removeClass("filterClickActive");
    $("#draggableSearch").hide();
    returnGeoviewContainer();

    if (typeof relocatedStateMenu != "undefined") {
        // DEACTIVATED, OCCURRED ON LOAD OF /localsite/info/
        //relocatedStateMenu.appendChild(state_select); // For apps hero
    }
    $("#hero_holder").show();
    $(".locationTabText").text($(".locationTabText").attr("title"));
}
function activateSideColumn() {
    // Make paths relative to current page
        $("#main-nav a[href]").each(function() {
            if($(this).attr("href").toLowerCase().indexOf("http") < 0) {
                if($(this).attr("href").indexOf("/") != 0) { // Don't append if starts with /
                    $(this).attr("href", climbpath + $(this).attr('href'));
            }
        }
    })
        $("#main-nav img[src]").each(function() {
            if($(this).attr("src").indexOf("/") != 0) { // Don't append if starts with /
            $(this).attr("src", climbpath + $(this).attr('src'));
        }
    })
    
    // Clone after path change
        
        // Might need to reactivate, but should we give a different ID?
        // Double use of ID seems to prevent display here: http://localhost:8887/recycling/
        //$("#headerLogo").clone().appendTo("#logoholderside");

        // ALL SIDE COLUMN ITEMS
        var topMenu = $("#cloneLeft");
        //console.log("topMenu:");
        //console.log(topMenu);
    var menuItems = topMenu.find("a");
    var scrollItems = menuItems.map(function(){ // Only include "a" tag elements that have an href.

        // Get the section using the names of hash tags (since id's start with #). Example: #intro, #objectives
        if ($(this).attr("href").includes('#')) {
            var sectionID = '#' + $(this).attr("href").split('#')[1].split('&')[0]; 
            if (sectionID.indexOf("=") >= 0) { // Sometimes the show (section) value may be passed without an equals sign.
                sectionID = sectionID.split('=')[0];
            }
            var item = $(sectionID); //   .replace(/\//g, "").replace(/../g, "")    Use of replaces fixes error due to slash in path.
            if (item.length) {
                return item;
            }
        }
    });
    var bottomSection = "partners";

        // BIND CLICK HANDLER TO MENU ITEMS
    menuItems.click(function(e){
      var href = $(this).attr("href");
      /*
      console.log('Clicked ' + href);
      var offsetTop = href === "#" ? 0 : $(href).offset().top-topMenuHeight+1;
      */
      if (href.includes("#intro")) { 

        // If current page contains a section called intro
        if($('#intro').length > 0) {
            //alert("intro click")
            $('html,body').scrollTop(0);

            // BUGBUG - still need to set URL since this is needed to override default position:
            e.preventDefault();
        }
      }
    });

    // HIGHLIGHT SIDE NAVIGATION ON SCROLL
    function currentSideID() {
        var scrollTop = window.pageYOffset || (document.documentElement.clientHeight ? document.documentElement.scrollTop : document.body.scrollTop) || 0;
        var topMenuHeight = 150;
        // Get container scroll position
        var fromTop = scrollTop+topMenuHeight; // this is the window
        //console.log('fromTop ' + fromTop);
        // Get id of current scroll item
        var cur = scrollItems.map(function(){
            // scrollItems fron header.html, but just return the current one.
            //console.log('offset().top ' + $(this).offset().top)
            if ($(this).offset().top < fromTop) {
                //console.log('offset().top < fromTop ' + $(this).offset().top + ' < ' + fromTop);
                return this;
            }
        });
        if (cur.length == 0 && $("#allsections").length) {
            // At top, above top of intro section
            // To Do: Get the top most section
            // allsections
            return $("#allsections section:first").attr("id"); // "intro" when on tools page,
        }
        // Get the id of the last item fetched from scrollItems
        cur = cur[cur.length-1];
        var id = cur && cur.length ? cur[0].id : "";
        console.log('STILL IN USE? currentSideID id: ' + id);
        return id;
    }
    var lastID;
    
    /*
    $(window).scroll(function() {
        var id = currentSideID();
        if (location.host.indexOf('localhost') >= 0) {
            console.log("DO WE STILL USE? (window).scroll navigation.js")
        }
        //console.log("id: " + id + " lastID: " + lastID);
       if($('#' + bottomSection).length > 0 && $(window).scrollTop() + $(window).height() == $(document).height()) { // If bottomSection exists and at bottom
          //console.log('at bottom');
          menuItems.removeClass("active");
          menuItems.filter("[href*='#"+bottomSection+"']").addClass("active");
          lastID = bottomSection;
       } else if (id && lastID !== id) { // Highlight side navigation
          //console.log("CURRENT ID: " + id);
          lastID = id;
          menuItems.removeClass("active");
          if (currentSection && currentSection.length) {
            if (id.length == 0) {
                // Page without sections/resources
            } else if (id == "intro") {
                // To do: Change to highlight the uppermost section.
                menuItems.filter("[href='..\/tools\/#']").addClass("active");
            } else {
                menuItems.filter("[href*='#"+id+"']").addClass("active"); // *= means contains
                menuItems.filter("[hashid='" + id + "']").addClass("active");
            }
          }
       }
    

      if (id == "intro") {
        console.log("headerbar show");
        $('.headerbar').show();

        // For when entering from a #intro link from another page.
        // Would be better to disable browser jump to #intro elsewhere.
        //$('html,body').scrollTop(0); 
      }
    });
    */

    // Initial page load
    // Commented out Mar 2026
    /*
    var currentSection = currentSideID();
    if (currentSection && currentSection.length) {
        if (currentSection == "intro") {
            // To do: Change to highlight the uppermost section.
            menuItems.filter("[href='..\/tools\/#']").addClass("active");
            lastID = "intro";
        } else {
            menuItems.filter("[href*='#"+currentSection+"']").addClass("active");
            menuItems.filter("[hashid='" + currentSection + "']").addClass("active");
            // To do: If not found, try using folder name from link when no #
            //menuItems.filter("[href*='interns/']").addClass("active");
        }
    }
    */
}

// INIT
showHeaderBar();

//if (param.geoview == "state") {
//  loadScript(theroot + 'js/map.js', function(results) {
//      loadScript(theroot + 'js/navigation.js', function(results) {
//          // geoview=state triggers display of location filter in navigation.js. No additional script needed here.
//      });
//  });
//}

function makeLinksRelative(divID,climbpath,pageFolder) {
      $("#" + divID + " a[href]").each(function() {

      //if (pagePath.indexOf('../') >= 0) { // If .md file is not in the current directory
      //$("#" + divID + " a[href]").each(function() {
      if($(this).attr("href").toLowerCase().indexOf("http") < 0){ // Relative links only        
          $(this).attr("href", climbpath + $(this).attr('href'));
      } else if (!/^http/.test($(this).attr("href"))) { // Also not Relative link
          alert("Adjust: " + $(this).attr('href'))
          $(this).attr("href", pageFolder + $(this).attr('href'));
      }
    })
}
function getPageFolder(pagePath) {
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
  return pageFolder;
}


} else { 
    if (location.host.indexOf('localhost') >= 0) {
        alert("ALERT: navigation.js is being loaded twice.");
    }
    console.log("ALERT: navigation.js is being loaded twice.")
} // End typeof page_scripts which checks if file is loaded twice.

var stateQuickListClick = false; // A click in #state_quick_list (#geoview_statelist) is changing #state_select
// Choosing a US state in #geoview_statelist removes a country other than US from the hash (country=CN or country=CN,US).
// Adds country:'' to the goHash values when needed.
function clearNonUsCountry(hashValues, hash) {
    const country = String(hash.country || "").trim();
    if (country && country.toUpperCase() !== "US") hashValues.country = "";
    return hashValues;
}
$(document).on("change", "#state_select", function(event) {
    console.log("state_select change");
    if (!$("#geoview_container").closest("#locationFilterPop").length) { // Stays open within the .popAdvanced popup
        $("#geoview_container").hide();
    }
    closeAppsMenu();
    let hash = getHash();

    // Temporary 300ms delay when #state_select is inside #geoview_container
    // Allows time for hash listeners to read state properties before #state_select moves to #relocatedStateMenu
    // TODO: Remove delay once state list properties (state names etc) are fetched from page cache variable instead of #state_select
    const isInContainer = $(this).closest('#geoview_container').length > 0;
    const delay = isInContainer ? 300 : 0;

    if (this.value) {
        $("#region_select").val("");
        // Keep hash.usregion when the chosen state is in that region (#usregion_select)
        const stateRegion = String($(this).find(":selected").attr("usregion") || "").replace(/\s/g, "");
        const usregion = hash.usregion && hash.usregion === stateRegion ? hash.usregion : "";
        let stateValue = this.value;
        if (usregion && (stateQuickListClick || $(this).closest('#geoview_statelist').length)) {
            // In the location panel with a region selected, keep all the region's states, with the chosen state first
            const regionOption = $("#usregion_select option").filter(function() { return this.value.replace(/\s/g, "") === usregion; }).first();
            const regionStates = regionOption.length ? usRegionStates(regionOption.val()) : [];
            if (regionStates.includes(this.value)) {
                stateValue = [this.value].concat(regionStates.filter(st => st !== this.value)).join(",");
            }
        }
        // Later a checkbox could be added to retain geo values across multiple states
        // Omitting for BC apps page  ,'geoview':'state'
        const stateHash = {'state':stateValue,'usregion':usregion,'geo':'','name':'','regiontitle':''};
        if (stateQuickListClick || $(this).closest('#geoview_statelist').length) {
            clearNonUsCountry(stateHash, hash);
        }
        if (stateQuickListClick) {
            stateHash.geoview = 'state'; // A choice in #state_quick_list always adds geoview=state
        } else if (hash.geoview) {
            stateHash.geoview = geoviewAfterStateChoice((hash.geoview == "country") ? "country" : "state");
        }
        goHash(stateHash); // triggers renderGeomapShapes("geomap", hash); // County select map

        setTimeout(() => {
            setGeoviewTitleFromState();
            //$("#filterLocations").hide(); // So state appears on map immediately
        }, delay);
    } else { // US selected
        hiddenhash.state = ""; // BugFix - Without this prior state stays in dropdown when choosing no state using top option.
        goHash({'geoview':'country','state':'','usregion':'','geo':''});
    }
});
$(document).on("change", "#selectScope", function(event) {
    goHash({'scope':this.value});
});

// .region_service titles. The first one, #regionService (#industryHeader in info/template-charts.html), shows the
// US region title while hash.usregion is present. The others keep the location text, e.g. the primary state's name.
function usRegionTitle(hash) {
    return usRegionForHash(hash);
}
// The region's title, e.g. "Plains States": its #usregion_select option's data-title ("New England", "Rocky Mountain States"),
// or the name with " States" appended
function usRegionServiceTitle(hash) {
    const title = usRegionTitle(hash);
    if (!title) return "";
    const option = Array.from(document.querySelectorAll('#usregion_select option')).find(opt => opt.value === title);
    return (option && option.dataset.title) || title + " States";
}
// topic: the show topic in the text ("Georgia - Bioeconomy"), which also goes alone to #showTopic above #regionService
function setRegionServiceText(text, topic) {
    $(".region_service").not("#regionService").text(text);
    if (topic && text === topic) text = ""; // No location: #regionService stays empty, so #showTopic shows large
    $("#regionService").data("locationText", text).text(usRegionServiceTitle(getHash()) || text);
    if (topic !== undefined) {
        // The location without the topic ("Georgia" from "Georgia - Parts Manufacturing"), for "Parts Manufacturing in Georgia"
        const place = topic && text.endsWith(" - " + topic) ? text.slice(0, -(topic.length + 3)) : "";
        $("#showTopic").data("place", place);
        setShowTopic(topic);
    }
}
// The show topic's title: its title in the Topics menu (localObject.layers), e.g. "Filming Locations" for
// show=cameraready-locations, or until the layers load, the show value in title case: "Cameraready Locations"
function showTopicTitle(show) {
    const layer = show && typeof localObject != 'undefined' && localObject.layers && localObject.layers[show];
    const title = layer && (layer.thumbtitle || layer.navtitle || layer.title || layer.section);
    return title || showValueTitle(show);
}
function showValueTitle(show) {
    return String(show || "").replace(/[-_]+/g, " ").toTitleCaseFormat();
}
// Once the layers load, the titles written from the show value switch to the Topics menu title
function refreshShowTopicTitles() {
    const show = getHash().show;
    if (!show) return;
    const fallback = showValueTitle(show);
    const title = showTopicTitle(show);
    if (title === fallback) return;
    $(".region_service").each(function() {
        $(this).text($(this).text().split(fallback).join(title));
    });
    const regionService = $("#regionService");
    if (regionService.data("locationText")) {
        regionService.data("locationText", String(regionService.data("locationText")).split(fallback).join(title));
    }
    if ($("#showTopic").data("topic") === fallback) setShowTopic(title);
}
// #showTopic is small above #regionService, and larger when #regionService is empty (template-charts.html)
function setShowTopic(topic) {
    $("#showTopic").data("topic", topic || "");
    updateModelTopicsLink(); // Writes the topic
    if (topic && topic === showValueTitle(getHash().show)) {
        loadLocalObjectLayers(); // The full title ("Parts Manufacturing" for show=parts) then replaces it in refreshShowTopicTitles()
    }
}
// "Model Topics" link above #showTopic. Its href is the current hash plus appview=topics, for opening in a new tab.
// A plain click adds appview=topics with goHash, which opens the Topics menu (hashChanged).
// With a set (#pageTitle shows it), the topic link above #pageTitle replaces #modelTopicsLink.
function updateModelTopicsLink() {
    const link = document.getElementById('modelTopicsLink');
    if (!link) return;
    const hash = getHashOnly();
    const hasSet = !!getHash().set;
    hash.appview = "topics";
    const href = location.pathname + location.search + "#" + decodeURIComponent($.param(hash));
    link.setAttribute('href', href);
    // With a set, the topic is linked like #modelTopicsLink, which it replaces, and includes the location:
    // "Parts Manufacturing in Georgia" above the set's #pageTitle, in place of #regionService ("Georgia - Parts Manufacturing").
    // Without a set, the topic is plain text below #modelTopicsLink, also with the location ("Bioeconomy in Alaska")
    // in place of #regionService ("Alaska - Bioeconomy").
    const showTopic = $("#showTopic");
    const topic = showTopic.data("topic") || "";
    // Several states: "Parts Manufacturing in 3 States" rather than the first state's name from setRegionServiceText()
    const stateCount = hashStateList(getHash()).length;
    const place = topic ? (usRegionServiceTitle(getHash()) || (stateCount > 1 ? stateCount + " States" : "") || showTopic.data("place") || "") : "";
    const topicTitle = place ? topic + " in " + place : topic;
    showTopic.empty().toggle(!!topic);
    if (topic && hasSet) {
        showTopic.append($("<a class='showTopicLink'></a>").attr('href', href).text(topicTitle));
    } else if (topic) {
        showTopic.text(topicTitle);
    }
    $("#industryHeader").toggleClass("hasSet", hasSet); // Keeps the topic small (naics.css)
    $("#industryHeader").toggleClass("hasSetTopic", !!(hasSet && topic)); // Hides #regionService (naics.css)
    $("#industryHeader").toggleClass("hasTopicPlace", !hasSet && !!place); // Hides #regionService and enlarges the topic (naics.css)
    $(link).toggle(!(hasSet && topic));
}
onElmReady('#modelTopicsLink', updateModelTopicsLink);
document.addEventListener('hashChangeEvent', updateModelTopicsLink);
$(document).on('click', '#modelTopicsLink, #showTopic .showTopicLink', function(event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return; // New tab or window: use the href
    event.preventDefault();
    event.stopPropagation();
    goHash({'appview':'topics'});
    $('html,body').animate({scrollTop: 0}); // Up to the Topics menu at the top
});
document.addEventListener('hashChangeEvent', function() {
    const regionService = $("#regionService");
    if (regionService.length) regionService.text(usRegionServiceTitle(getHash()) || regionService.data("locationText") || "");
    if (!getHash().show) setShowTopic(""); // The topic was removed
});

// US regions (#usregion_select): each #state_select option has a usregion attribute (BEA regions).
// Choosing a region puts its states in the hash. Hidden options (DC and territories) are left out.
function usRegionStates(region) {
    return Array.from(document.querySelectorAll('#state_select option[usregion]'))
        .filter(opt => opt.getAttribute('usregion') === region && opt.style.display !== 'none')
        .map(opt => opt.value);
}
// #state_select moves between #state_select_holder and #relocatedStateMenu. After each move, #usregion_holder
// takes its place there and holds it after #usregion_select, so the row is: US Regions, state, US Map button.
function placeUsRegionSelect() {
    const regionHolder = document.getElementById('usregion_holder');
    const regionSelect = document.getElementById('usregion_select');
    const stateSelect = document.getElementById('state_select');
    if (!regionHolder || !regionSelect || !stateSelect || stateSelect.parentNode === regionHolder) return;
    stateSelect.parentNode.insertBefore(regionHolder, stateSelect);
    regionSelect.after(stateSelect);
}
$(document).on("click", "#usregion_map", function() {
    goHash({'geoview':'us'});
});
// Show hash.usregion (the region without spaces, e.g. NewEngland), or the region whose states are exactly hash.state
function syncUsRegionSelect() {
    const regionSelect = document.getElementById('usregion_select');
    if (!regionSelect) return;
    const hash = getHash();
    const usregion = String(hash.usregion || "");
    const states = String(hash.state || "").toUpperCase().split(",").filter(Boolean).sort().join(",");
    let match = "";
    Array.from(regionSelect.options).forEach(function(opt) {
        if (!opt.value) return;
        if (usregion ? opt.value.replace(/\s/g, "") === usregion : usRegionStates(opt.value).sort().join(",") === states) match = opt.value;
    });
    regionSelect.value = match;
}
// #state_quick_list (in #geoview_statelist) shows only the states in the selected US region, or all states without one
function filterStateQuickList(region) {
    const usregion = String(region !== undefined ? region : (getHash().usregion || "")).replace(/\s/g, "");
    document.querySelectorAll('#state_quick_list .state-list-item').forEach(function(item) {
        item.style.display = !usregion || item.dataset.usregion === usregion ? "" : "none";
    });
}
$(document).on("change", "#usregion_select", function(event) {
    filterStateQuickList(this.value);
    if (!this.value) { // "US Regions" clears the region and its states
        hiddenhash.state = ""; // As for "All States" in #state_select, so the prior state doesn't return
        goHash({'usregion':'','state':'','geo':''});
        return;
    }
    const states = usRegionStates(this.value);
    if (!states.length) return;
    if (!$(this).closest('#geoview_statelist').length) { // In the location panel, the panel stays open to show the region's states
        $("#geoview_container").hide();
    }
    const regionHash = {'usregion':this.value.replace(/\s/g, ""),'state':states.join(","),'geo':'','name':'','regiontitle':''};
    if ($(this).closest('#geoview_statelist').length) clearNonUsCountry(regionHash, getHash());
    goHash(regionHash);
});
// The US region for the hash ("New England"): hash.usregion while every state is in it, otherwise the region
// whose states are exactly hash.state, so the region name comes from the states when hash.usregion is absent.
// Until the menus load, hash.usregion as is.
function usRegionForHash(hash) {
    const usregion = String(hash.usregion || "");
    const regionSelect = document.getElementById('usregion_select');
    if (!regionSelect || !document.querySelector('#state_select option[usregion]')) {
        return usregion.replace(/([a-z])([A-Z])/g, "$1 $2"); // NewEngland to New England
    }
    const states = String(hash.state || "").toUpperCase().split(",").map(st => st.trim()).filter(Boolean);
    if (!states.length) return "";
    const regions = Array.from(regionSelect.options).filter(opt => opt.value).map(opt => opt.value);
    const current = regions.find(region => region.replace(/\s/g, "") === usregion);
    if (current && states.every(st => usRegionStates(current).includes(st))) return current;
    const key = states.slice().sort().join(",");
    return regions.find(region => usRegionStates(region).sort().join(",") === key) || "";
}
// hash.usregion follows hash.state: kept while every state is in the region, removed once a state is outside it,
// and set when the states are exactly one region's states. The titles already follow usRegionForHash(), so the
// hash changes quietly (updateHash via goHashQuiet), without a refresh or a history entry.
function reconcileUsRegion() {
    if (!document.getElementById('usregion_select') || !document.querySelector('#state_select option[usregion]')) return;
    const usregion = String(getHashOnly().usregion || "");
    const next = usRegionForHash(getHash()).replace(/\s/g, "");
    if (next === usregion) return;
    if (next) {
        goHashQuiet({'usregion':next});
    } else {
        goHashQuiet({}, ['usregion']);
    }
    filterStateQuickList();
    updateModelTopicsLink(); // Its href holds the hash
}
document.addEventListener('hashChangeEvent', function() {
    reconcileUsRegion();
    syncUsRegionSelect();
});
onElmReady('#usregion_select', function() {
    placeUsRegionSelect();
    reconcileUsRegion();
    syncUsRegionSelect();
    // Titles shown before the menus loaded could not get the region from the states
    const regionService = $("#regionService");
    if (regionService.length) regionService.text(usRegionServiceTitle(getHash()) || regionService.data("locationText") || "");
    updateModelTopicsLink();
});

// Close inline dropdown when clicking elsewhere
$(document).on("click", function(event) {
    // Only close if click is outside dropdown and trigger button
    if (!$(event.target).closest('#inlineStateDropdown, #filterClickState').length) {
        $("#inlineStateDropdown").hide();
    }
    if (!$(event.target).closest('#geoviewSelectHolder').length) {
        closeGeoviewList();
    }
});
// Click handler for Counties Tab - Opens location filter panel
$(document).on("click", "#filterClickLocation", function(event) {

    window.scrollTo({top: 0, behavior: "instant"}); // Jump to the top rather than animating the scroll

    if ($("#draggableSearch").is(':visible')) {
        $("#draggableSearch").hide();
        $("#filterLocations").hide();
        returnGeoviewContainer();
    }
    var clickHash = getHash();
    closeGeoviewList();
    // When geoview=country and a state is selected, switch to geoview=state (state=all counts as none)
    if (clickHash.geoview == "country" && hashHasSpecificState(clickHash)) {
        goHash({"geoview": "state"});
        event.stopPropagation();
        return;
    }
    filterClickLocation();
    // Keep the hero's state and region menus (#hero-rect), which stay visible with geoview=countries.
    // Hiding #state_select there also hid #usregion_holder (search-filters.css), leaving #hero-rect blank.
    if (!$("#state_select").closest("#relocatedStateMenu").length) {
        $("#state_select").hide();
    }
    event.stopPropagation();
    return;


    /// NOT USED

    //delete(hiddenhash.geoview); // Not sure where this gets set.
    if ($("#geoPicker").is(':visible')) {
        console.log($("#filterLocations").offset().top);
    }
    let hash = getHash();
    if ($("#locationFilterHolder").is(':visible') && $("#scenePanelHolder").is(':visible')) { // was #geoPicker
        //$("#scenePanelHolder").hide();
        //$("#filterClickLocation").removeClass("filterClickActive");
        //$("#filterClickLocation").addClass("filterClickActive");
        //goHash({"appview":""});
        closeAppsMenu();
        $("#filterClickLocation").addClass("filterClickActive");
        $("#locationFilterHolder").show();
        updateHash({"geoview":""});
    } else if ($("#locationFilterHolder").is(':visible')) { // was #geoPicker
        //if (hash.geoview && hash.appview) {

        $("#locationFilterHolder").hide();
        //$("#geoPicker").hide();
        closeAppsMenu();
        $("#filterClickLocation").removeClass("filterClickActive");
        updateHash({"geoview":""});
    } else {
        $("#locationFilterHolder").show();
        closeAppsMenu();
        loadScript(theroot + 'js/navigation.js', function(results) {
            // Jul2 $("#filterLocations").show();$("#locationFilterHolder").show();$("#imagineBar").show();
            ///$("#geoPicker").show();
            if (!hash.appview) {
                $("#filterClickLocation").addClass("filterClickActive");
            }
            if(!hash.geoview && (hash.state || param.state)) {
                /*
                hash.geoview = "state";
                if (!hash.state) {
                    hash.state = param.state + "";
                }
                goHash({"geoview":hash.geoview});
                */
                //alert("updateHash " + hash.geoview);
            } else {
                goHash({"geoview":"country"});
            }

            console.log("#filterClickLocation click hash.geoview: " + hash.geoview);
        });
        $('html,body').scrollTop(0);
        /*
         if (!hash.geoview) {
            if (!hash.appview) {
                closeAppsMenu();
            }
            loadScript(theroot + 'js/navigation.js', function(results) {
                //if (!param.geoview) {
                // Hash change triggers call to filterClickLocation() and map display.
                if (mapviewState) {
                    console.log("#filterClickLocation click go state");
                    goHash({'geoview':'state'});
                } else {
                    goHash({'geoview':'country'});
                }
            });
        } else {
            // Triggers closeLocationFilter()
            console.log("remove geoview from hash")
            goHash({"geoview":""}); // Remove from URL using gohash so priorhash is also reset
        }
        */
    }
    event.stopPropagation();
});


$(document).on("click", ".showApps, .hideApps", function(event) {
    closeGeoviewList();
    showApps("#sceneMenu");
    event.stopPropagation();
});

function setLocationTabArrow(isOpen) {
    const locationArrowIcons = $("#filterClickLocation .select-menu-arrow-holder .material-icons");
    if (!locationArrowIcons.length) {
        return;
    }
    locationArrowIcons.hide();
    if (isOpen) {
        $("#filterClickLocation .select-menu-arrow-holder .material-icons:nth-of-type(2)").show();
    } else {
        $("#filterClickLocation .select-menu-arrow-holder .material-icons:first-of-type").show();
    }
}

function showApps(menuDiv) {
    loadScript(theroot + 'js/navigation.js', function(results) {
        let modelsite;
        if (getModelsite()) {
            modelsite = getModelsite();
        }
        let hash = getHash();
        console.log('showApps in ' + menuDiv);
        $("#filterClickLocation").removeClass("filterClickActive"); // But leave open

        if ($("#scenePanelHolder").is(':visible')) { // CLOSE APPS MENU
        //if($("#scenePanelHolder").is(':visible') && isElementInViewport($("#scenePanelHolder"))) { // Prevented tab click from closing app menu
            updateHash({"appview":""});
            $("#appSelectHolder .select-menu-arrow-holder .material-icons").hide();
            $("#appSelectHolder .select-menu-arrow-holder .material-icons:first-of-type").show();

            $("#appSelectHolder .showApps").removeClass("filterClickActive"); updateHash({'appview':''});
            $("#showAppsText").text($("#showAppsText").attr("title"));
            $(".hideWhenPop").show();
            // To do: Only up scroll AND SHOW if not visible
            // Bug bug this closed filters
            $('html,body').animate({
                scrollTop: 0
            });
            closeAppsMenu();
            if (!hash.appview) {
                if ($("#filterLocations").is(':visible')) {
                    $("#filterClickLocation").addClass("filterClickActive");
                }
            }
        } else { // Show Apps, Close Locations (if no geoview)
            updateHash({"appview":"topics"});
            // Silently remove sidetab from the hash so closeSideTabs() doesn't fire a
            // hashchange (which would also close #scenePanelHolder), then close the
            // entire side settings panel via the same function the .showWideX X uses.
            // replaceState (as in goHashNoHistory): sidetab changes don't add browser history entries
            isPopstateNavigation = true;
            updateHash({}, true, "sidetab");
            isPopstateNavigation = false;
            closeSideTabs();
            console.log("call showSceneMenu from navidation.js");
            if (!hash.geoview) {

                if (modelsite=="dreamstudio" || location.host.indexOf("dreamstudio") >= 0) {
                    closeExpandedMenus($(".showSections")); // Close all sidetab's prior to opening new tab
                } else {
                    closeExpandedMenus($(".showResources"));
                }
            }
            $("#topicsPanel").show();

            if ($("#filterLocations").is(':visible')) {
                ////goHash({"geoview":""});
                // Deactivated so both apps and geoview shown on localsite/map:
                //goHash({},["geoview"]); //TODO - Alter so the above works instead.

                ////filterClickLocation(); // Toggle county-select closedhttp://localhost:8887/localsite/map/#show=recyclers&state=GA
            }
            $("#appSelectHolder .select-menu-arrow-holder .material-icons:first-of-type").hide();
            $("#appSelectHolder .select-menu-arrow-holder .material-icons:nth-of-type(2)").show();

            $("#showAppsText").text("Location Topics");
            waitForElm('#appSelectHolder').then((elm) => {
                $("#appSelectHolder .showApps").addClass("filterClickActive"); // Adds to local topics
            });
            $("#sceneMenuInner").appendTo(menuDiv);
            placeSceneMenuBar();
            showSceneMenu(hash.show, menuDiv);
            //$('.showApps').addClass("filterClickActive");
            waitForElm('#scenePanelHolder').then((elm) => {
                // Scroll so the top of #scenePanelHolder is visible (just below the header).
                // Previously subtracted #filterFieldsHolder.height() too, which pushed
                // the menu bar above the fold.
                $('html,body').animate({
                    scrollTop: $("#scenePanelHolder").offset().top - $("#headerbar").height()
                });
            });
        }

        

    });
}
function closeAppsMenu() {
    $("#scenePanelHolder").hide();
    $(".showApps").removeClass("filterClickActive"); updateHash({'appview':''});
}
function filterClickLocation(loadGeoTable) {
    console.log("filterClickLocation() " + loadGeoTable);
    let hash = getHash();
    if (hash.sidetab == "locale" && hash.geoview) {
        // Closing the Locale tab: sidetab changes don't add browser history entries
        (typeof goHashNoHistory === 'function' ? goHashNoHistory : goHash)({'sidetab':'','locpop':''});
    } else if (hash.geoview == "earth") {
        // The earth hash sets geoview=earth in hiddenhash only, so clearing geoview would leave the URL unchanged.
        // Open the state's counties, otherwise the states map as the "United States" geoview option does.
        goHash({'geoview': hashHasSpecificState(hash) ? 'state' : 'us', 'locpop':''});
    } else if (hash.geoview) {
        goHash({'geoview':'','locpop':''});
    } else if (hashHasSpecificState(hash)) { // state=all opens the state select, as with no state
        goHash({'geoview':'state','locpop':''});
    } else {
        goHash({'geoview':'country','locpop':''});
    }
    return;
}
function filterLocationChange() {
    $("#scenePanelHolder").hide();
    $('.showApps').removeClass("filterClickActive"); ////updateHash({'appview':''});
    let distanceFilterFromTop = 120;
    if ($("#locationFilterHolder #filterLocations").length) {
        distanceFilterFromTop = $("#filterLocations").offset().top - $(document).scrollTop();
    }
    if ($("#filterLocations").is(':visible')) { // && (distanceFilterFromTop < 300 || distanceFilterFromTop > 300)
        closeLocationFilter();
        console.log("closeLocationFilter");
    } else { // OPEN MAP FILTER

        $("#filterLocations").prependTo($("#locationFilterHolder"));
        openMapLocationFilter();

        /*
        waitForElm('#geomap').then((elm) => {

          if (document.querySelector('#geomap')._leaflet_map) {
            alert("found, refresh geomap")
            document.querySelector('#geomap')._leaflet_map.invalidateSize(); // Force Leaflet map to reload
          }
        });
        */
    }
    $("#keywordFields").hide();
}
function openMapLocationFilter() {
    let hash = getHash();

    if (!hash.geoview) { // && hash.sidetab != "locale"
        let currentStates = [];
        if(hash.geo && !hash.state) {
            let geos = hash.geo.split(",");
            for(var i = 0 ; i < geos.length ; i++) {
                currentStates.push(getKeyByValue(localObject.us_stateIDs, Number(geos[i].replace("US","").substring(0,2))));
            }
        }
    }
    $("#geomap").appendTo($("#geomapHolder")); // Move back from rightSideTabs

    // Keep state name, don't revert to "Locations"
    // $(".locationTabText").text("Locations"); // REMOVED - keep state name
    
    updateCountiesTabText();
    
    $("#topPanel").hide();
    $("#showLocations").show();
    $("#hideLocations").hide();
    setLocationTabArrow(true);

    // Move state_select to location filter holder when Counties panel opens
    waitForElm('#locationFilterHolder').then((elm) => {
        if (typeof state_select != "undefined") {
            // Move state dropdown to top of location filter panel
            // If this is reactivated, move it somewhere else.
            //$("#locationFilterHolder").prepend(state_select);
        }
    });

    if (typeof select_scope_holder != "undefined") {
        select_scope_holder.appendChild(selectScope); // For apps hero
    }

    if (hash.geo) {
        let geoDeselect = "";
        if (hash.geoview != "country") {
            updateSelectedTableRows(hash.geo, geoDeselect, 0);
        }
    }
    if (!hash.appview) {
        waitForElm('#filterClickLocation').then((elm) => {
            if ($("#locationFilterHolder").is(':visible')) {
                $("#filterClickLocation").addClass("filterClickActive");
            }
        });
    }

    waitForElm('#filterLocations').then((elm) => {
        $("#filterLocations").prependTo($("#locationFilterHolder")); // Move back from rightSideTabs
        if (!$("#draggableSearch").is(":visible")) { // The page stays put while choosing in the .popAdvanced popup
            $('html,body').animate({
                scrollTop: $("#filterLocations").offset().top - $("#headerbar").height() - $("#filterFieldsHolder").height()
            });
        }
    });
    if (location.host == 'georgia.org' || location.host == 'georgia.org') { 
        $("#header.nav-up").show();
    }
}
function closeLocationFilter() {
    // Keep state name in locationTabText (don't revert)
    // $(".locationTabText").text($(".locationTabText").attr("title")); // REMOVED
    
    updateCountiesTabText();
    
    $("#showLocations").hide();
    $("#hideLocations").show();
    setLocationTabArrow(false);
    $("#locationFilterHolder").hide();
    $("#filterLocations").hide(); // Not sure why this was still needed.
    $("#imagineBar").hide();
    $("#filterClickLocation").removeClass("filterClickActive");
    
    // Close inline state dropdown if open
    $("#inlineStateDropdown").hide();
    
    if (location.host == 'georgia.org' || location.host == 'georgia.org') {
        $("#header.nav-up").hide();
    }

    // Backing up from the location filter: return the state menu to the hero (apps and info pages).
    // The #filterClickLocation click hides #state_select, so show it again.
    if ($("#relocatedStateMenu").length && !getHash().geoview && !$("#state_select_holder").is(':visible')) {
        $("#state_select").appendTo("#relocatedStateMenu").show();
        placeUsRegionSelect();
    }
    if (typeof relocatedScopeMenu != "undefined") {
        // DROPDOWN #selectScope was REMOVED  relocatedScopeMenu.appendChild(selectScope); // For apps hero
    }
    $("#hero_holder").show();
}

// LOCK HEADER TO TOP ON FAST SCROLL

// Previously in map.js

var mapFixed = false;
var previousScrollTop = $(window).scrollTop();
var revealHeader = true;
$('.sidecolumnLeft a').click(function(event) {
  revealHeader = false;
  /*
  setTimeout(function(){ 
    var y = $(window).scrollTop();  //your current y position on the page
    //$(window).scrollTop(y-50); // Adjust for fixed header.

  }, 10);
  */
});

//$('#headerbar').addClass("headerbarhide");

// The height that hiding the header takes out of the page: #main-header, and the search filters until they're fixed.
// Hidden nearer the top than this, the page moves up to the top, where the header shows again, so a scroll there flickered.
function headerHideSpace() {
  let space = $("#main-header").outerHeight() || 0;
  if ($("#filterFieldsHolder").is(':visible') && !$("#filterFieldsHolder").hasClass("filterFieldsHolderFixed")) {
    space += $("#filterFieldsHolder").outerHeight() || 0;
  }
  return space;
}

// Scrolling on down the page, the header slides up off the window (.headerSlideOff in base.css), then done() hides it.
// Scrolling back toward the top before it's off stops the slide (stopHeaderSlide), leaving the header in place.
var headerSlideEnd = null;
function slideHeaderOff(done) {
  if (headerSlideEnd) return; // Already on its way
  const header = document.getElementById('main-header');
  if (!header || !header.offsetHeight || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    done();
    return;
  }
  headerSlideEnd = function(event) {
    if (event.target !== header) return; // A transition within the header
    const finished = event.type === 'transitionend';
    stopHeaderSlide();
    if (finished) done();
  };
  header.addEventListener('transitionend', headerSlideEnd);
  header.addEventListener('transitioncancel', headerSlideEnd);
  header.classList.add('headerSlideOff');
  $("body").addClass("headerSlidingOff"); // Fixed search filters under the header slide up with it
}
function stopHeaderSlide() {
  const header = document.getElementById('main-header');
  if (!headerSlideEnd || !header) return;
  header.removeEventListener('transitionend', headerSlideEnd);
  header.removeEventListener('transitioncancel', headerSlideEnd);
  header.classList.remove('headerSlideOff');
  $("body").removeClass("headerSlidingOff");
  headerSlideEnd = null;
}

// Fixed search filters, once displayed, stay in view when the header comes back mid-page: they move down under it,
// where the header's own 9-dot menu replaces theirs (.filterFieldsUnderHeader in base.css).
// At the top of the page they return to their place in the page (unfixFilters).
function filtersFixedInView() {
  return $("#filterFieldsHolder").hasClass("filterFieldsHolderFixed") && $("#filterFieldsHolder").is(':visible');
}
function placeFiltersUnderHeader() {
  $("#filterFieldsHolder").addClass("filterFieldsUnderHeader").css("top", ($("#main-header").outerHeight() || 0) + "px");
}
function filtersToWindowTop() {
  $("#filterFieldsHolder").removeClass("filterFieldsUnderHeader").css("top", "");
}
function unfixFilters() {
  filtersToWindowTop();
  $("#filterFieldsHolder").removeClass("filterFieldsHolderFixed");
  $("body").removeClass("filterFieldsBodyTop");
}

// With the search filters fixed, the header comes back mid-page only on a quick scroll toward the top:
// over 600px within 300ms. Each step of a slower scroll can pass the 20px per scroll event used otherwise.
var recentScrolls = [];
function recordScroll() {
  const now = performance.now();
  recentScrolls.push({time: now, scrollTop: $(window).scrollTop()});
  // Keep the last position from before the 300ms: the page stayed there until the next scroll.
  while (recentScrolls.length > 1 && now - recentScrolls[1].time > 300) {
    recentScrolls.shift();
  }
}
function scrolledFastTowardTop() {
  const lowest = Math.max.apply(null, recentScrolls.map(function(s) { return s.scrollTop; }));
  return lowest - $(window).scrollTop() > 600;
}

if (1==1) {
$(window).scroll(function() {
  recordScroll();
  if (document.documentElement.matches('.headerlayout-bar, .headerlayout-none')) { // Header Layout in Settings keeps the header as set
    previousScrollTop = $(window).scrollTop();
    lockSidemap(mapFixed);
    return;
  }
  if ($("#draggableSearch").is(":visible")) {
    // The header stays as is while the .popAdvanced popup is open. Choosing a state there reloads content,
    // and the resulting scroll position change otherwise toggled .filterFieldsHolderFixed, moving the page.
    previousScrollTop = $(window).scrollTop();
    lockSidemap(mapFixed);
    return;
  }
  if (revealHeader == false && $(window).scrollTop() > headerHideSpace()) {
    $("#headerLarge").addClass("headerLargeHide"); $('.bothSideIcons').removeClass('sideIconsLower');$(".pagecolumn").removeClass("pagecolumnLower"); $('.headerbar').hide(); $('.headerOffset').hide(); $('#logoholderbar').show(); $('#logoholderside').show();
    $("#filterFieldsHolder").addClass("filterFieldsHolderFixed");
    filtersToWindowTop();
    $("body").addClass("filterFieldsBodyTop");
    if (param.showheader != "false") {
      $('.showMenuSmNav').show(); 
    }
    $('#filterFieldsHolder').hide();
    $('.headerOffset').hide();
    $('.bothSideIcons').removeClass('sideIconsLower');$(".pagecolumn").removeClass("pagecolumnLower");
    $('#headerbar').hide();
    if (sideTopOffsetEnabled) {
      //$('.sidecolumnLeft').css("top","54px");
    }
    //$('#showNavColumn').css("top","7px");

    if (!$("#filterFieldsHolder").is(':visible')) { // Retain search filters space at top, unless they are already hidden
      $('#headerLarge').hide();
    }
    
    revealHeader = true; // For next manual scroll
  } else if ($(window).scrollTop() > previousScrollTop) { // Scrolling Up
    if ($('#headerbar').is(':visible')) {
      if ($(window).scrollTop() > previousScrollTop + 20 && $(window).scrollTop() > headerHideSpace()) { // Scrolling Up fast
        // Switch to smaller header, once the header has slid up off the window
        slideHeaderOff(function() {
          $("#headerLarge").addClass("headerLargeHide");
          $('.bothSideIcons').removeClass('sideIconsLower');$(".pagecolumn").removeClass("pagecolumnLower");
          if (!$("#filterFieldsHolder").is(':visible')) { // Move to top if no small top bar
            $(".pagecolumn").addClass("pagecolumnToTop");
          }

          $('.headerbar').hide();
          $('.headerOffset').hide();
          $('#logoholderbar').show();
          filtersToWindowTop(); // From under the header

          if (!$("#filterFieldsHolder").hasClass("filterFieldsHidden")) {
            $("#filterFieldsHolder").addClass("filterFieldsHolderFixed");
            $("body").addClass("filterFieldsBodyTop");
            if (param.showfilters == "true") {
              $('.showMenuSmNav').show(); 
            }
            $('.headerOffset').hide();
            $('.bothSideIcons').removeClass('sideIconsLower');$(".pagecolumn").removeClass("pagecolumnLower");
            $('#headerbar').hide(); // Not working
            $('#headerbar').addClass("headerbarhide");
          }
          if (!$("#filterFieldsHolder").is(':visible')) { // Retain search filters space at top, unless they are already hidden
            $('#headerLarge').hide();
          }
          // Hiding the header moves the page up by its height. Read as the start, so that move isn't taken for a scroll back up, which revealed the header again.
          previousScrollTop = $(window).scrollTop();
        });
      }
    }
  } else { // Scrolling Down
    const scrollingDownFast = filtersFixedInView() && $(window).scrollTop() > 0 ? scrolledFastTowardTop() : $(window).scrollTop() < (previousScrollTop - 20);
    if (scrollingDownFast) { // Reveal #headerLarge if scrolling down fast
      stopHeaderSlide();
      $("#headerLarge").removeClass("headerLargeHide"); $('.bothSideIcons').addClass('sideIconsLower');
      $(".pagecolumn").addClass("pagecolumnLower");$(".pagecolumn").removeClass("pagecolumnToTop");$('.headerbar').show(); $('#logoholderbar').hide(); $('#logoholderside').hide();
      //$('#filterFieldsHolder').show();
      const keepFilters = filtersFixedInView() && $(window).scrollTop() > 0; // Unfixed mid-page, they'd return to their place higher up, out of view
      if (!keepFilters) {
        unfixFilters();
      }
      if ($("#headerbar").length) {
        if (param.showheader != "false") {
          $('.headerOffset').show();
          $('.bothSideIcons').addClass('sideIconsLower');$(".pagecolumn").addClass("pagecolumnLower");$(".pagecolumn").removeClass("pagecolumnToTop");
          $('#headerbar').show();
          $('#headerbar').removeClass("headerbarhide");
          if (param.shortheader != "true") {
            $('#local-header').show();
          } else {
            //$('#local-header-short').show();
          }
          $('.showMenuSmNav').hide();
        }
        if (sideTopOffsetEnabledBig) {
          let headerFixedHeight = $("#headerbar").height(); // #headerLarge was too big at 150px
          //$('.sidecolumnLeft').css("top",headerFixedHeight + "px");
        } else {
          //$('.sidecolumnLeft').css("top","0px");
        }
      }
      $('#headerLarge').show();
      if (keepFilters) {
        placeFiltersUnderHeader();
      }
    } else if ($(window).scrollTop() == 0) { // At top
      stopHeaderSlide();
      $("#headerLarge").removeClass("headerLargeHide"); $('.headerbar').show(); $('#logoholderbar').hide(); $('#logoholderside').hide();
      // We avoid hiding #filterFieldsHolder here since we retain it if already open.
      unfixFilters();
      if ($("#headerbar").length) {
        if (param.showheader != "false") {
          $('.headerOffset').show();
          $('.bothSideIcons').addClass('sideIconsLower');$(".pagecolumn").addClass("pagecolumnLower");$(".pagecolumn").removeClass("pagecolumnToTop");
          $('#headerbar').show();
          $('#headerbar').removeClass("headerbarhide");
          if (param.shortheader != "true") {
            $('#local-header').show();
          }
          $('.showMenuSmNav').hide();
        }
        if (sideTopOffsetEnabledBig) {
          let headerFixedHeight = $("#headerbar").height(); // #headerLarge was too big at 150px
          //$('.sidecolumnLeft').css("top",headerFixedHeight + "px");
        } else {
          //$('.sidecolumnLeft').css("top","0px");
        }
      }
      $('#headerLarge').show();
    }
  }
  previousScrollTop = $(window).scrollTop();

  lockSidemap(mapFixed);
  
});
}

function lockSidemap() {
  // Detect when #hublist is scrolled into view and add class mapHolderFixed.
  // Include mapHolderBottom when at bottom.
  if (bottomReached('#hublist')) {
    if (mapFixed==true) { // Only unstick when crossing thresehold to minimize interaction with DOM.
      console.log('bottomReached unfix');
      $('#mapHolderInner').removeClass('mapHolderFixed');
      $("#mapHolderInner").css("max-width","none");
      $('#mapHolderInner').addClass('mapHolderBottom');
      // Needs to be at bottom of dev
      mapFixed = false;
    }
  } else if (topReached('#hublist')) {
    if (mapFixed==false) {
      let mapHolderInner = $('#mapHolderInner').width();
      console.log('topReached - fixed side map position');
      $('#mapHolderInner').addClass('mapHolderFixed');
      $("#mapHolderInner").css("max-width",mapHolderInner);
      $('#mapHolderInner').removeClass('mapHolderBottom');
      mapFixed = true;
    }
  } else if(!topReached('#hublist') && mapFixed == true) { // Not top reached (scrolling down)
    console.log('Scrolling down unfix');
    $('#mapHolderInner').removeClass('mapHolderFixed');
    mapFixed = false;
  }
}

// FIXED MAP POSITION ON SCROLL
var sideTopOffsetEnabled = true;
var sideTopOffsetEnabledBig = false;
function elementScrolled(elem) { // scrolled into view
  var docViewTop = $(window).scrollTop();
  var docViewBottom = docViewTop + $(window).height();
  var elemTop = $(elem).offset().top;
  return ((elemTop <= docViewBottom) && (elemTop >= docViewTop));
}
function bottomReached(elem) { // bottom scrolled into view
  if(!$(elem).length) {
    console.log("Element for bottomReached does not exist: " + elem);
    return 0;
  }
  var docViewTop = $(window).scrollTop();
  var docViewBottom = docViewTop + $(window).height();
  var hangover = -10; // Extend into the next section, so map remains visible. // Was 10
  //var elemTop = $(elem).offset().top;
  var elemBottom = $(elem).offset().top + $(elem).height() + hangover - docViewBottom;
  //console.log('offset: ' + $(elem).offset().top + ' height:' + $(elem).height() + ' docViewBottom:' + docViewBottom + ' elemBottom: ' + elemBottom);
  //console.log('bottomReached elemBottom: ' + elemBottom);
  return (elemBottom < 0);
}
function topReached(elem) { // top scrolled out view
  if(!$(elem).length) {
    //console.log("Element for topReached does not exist: " + elem);
    return 0;
  }
  var docViewTop = $(window).scrollTop();
  //var docViewBottom = docViewTop + $(window).height();
  var pretop = 80; // Extend into the next section, so map remains visible.
  //var elemTop = $(elem).offset().top;
  var elemTop = $(elem).offset().top - docViewTop - pretop;
  //console.log('offset: ' + $(elem).offset().top + ' height:' + $(elem).height() + ' docViewBottom:' + docViewBottom + ' elemBottom: ' + elemBottom);
  //console.log('topReached elemTop: ' + elemTop);
  return (elemTop < 0);
}
function hideScopeOptions(hideScopes) {
    // Avoids revealing if option is already hidden
    waitForElm('#selectScope').then((elm) => {
        let select = $("#selectScope");
        let selectedOption = select.find(":selected");
        let isSelectedHidden = hideScopes.includes(selectedOption.val());

        select.find("option").each(function () {
            let $option = $(this);
            if (hideScopes.includes(this.value)) {
                $option.prop("hidden", true);
            }
        });
        // If the selected option was hidden, force-select the first visible one
        if (isSelectedHidden || !select.find(":selected").length) {
            let firstVisibleOption = select.find("option:not([hidden])").first();
            if (firstVisibleOption.length) {
                select.val(firstVisibleOption.val()); // Properly select without showing a hidden option
                updateHash({'scope':firstVisibleOption.val()});
            }
        }

    });
}

if (!onlineApp) {
    console.log("You are currently in offline mode.")
}

// ---- Shared Autocomplete (location search + #keywordsTB) ----
var globalAddress = "";

function isValidLatLon(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon);
}

function getCurrentEarthWhenUtc() {
  var now = new Date();
  var year = now.getUTCFullYear();
  var month = String(now.getUTCMonth() + 1).padStart(2, '0');
  var day = String(now.getUTCDate()).padStart(2, '0');
  var hour = String(now.getUTCHours()).padStart(2, '0');
  return year + '/' + month + '/' + day + '/' + hour + '00Z';
}

function buildEarthLocationHash(lat, lon) {
  var latLon = lon + ',' + lat;
  return getCurrentEarthWhenUtc() + '/wind/surface/level/orthographic=' + latLon + ',1000/loc=' + latLon;
}

function buildCurrentEarthHash(defaultOrthographic) {
  return 'current/wind/surface/level/overlay=temp/orthographic=' + defaultOrthographic;
}

function getEarthHashValue(hash, defaultOrthographic) {
  if (hash && hash.earth) {
    return hash.earth;
  }
  if (hash && hash[""]) {
    return hash[""];
  }
  return buildCurrentEarthHash(defaultOrthographic);
}

function updateEarthHashForLocation(lat, lon) {
  if (!isValidLatLon(lat, lon)) return;
  if (typeof goHash !== 'function') {
    alert('goHash() is not available from localsite/js/localsite.js');
    return;
  }
  var latLon = lon + ',' + lat;
  var newHash;
  if (typeof getCurrentEarthHashValue === 'function' &&
      typeof buildEarthHashFromWhen === 'function' &&
      typeof updateEarthHashOrthographic === 'function' &&
      typeof getCurrentEarthWhenUtc === 'function') {
    var currentHash = getCurrentEarthHashValue('');
    newHash = buildEarthHashFromWhen(getCurrentEarthWhenUtc(), currentHash, '');
    newHash = updateEarthHashOrthographic(newHash, latLon + ',1000', '');
    newHash = newHash.replace(/loc=[^\/\s&#]+/, 'loc=' + latLon);
    if (newHash.indexOf('loc=') < 0) newHash += '/loc=' + latLon;
  } else {
    newHash = buildEarthLocationHash(lat, lon);
  }
  if (typeof loadEarthHashIntoIframe === 'function') loadEarthHashIntoIframe(newHash);
  if (typeof updateHash === 'function') updateHash({ 'earth': newHash, 'geoview': 'earth' });
  return newHash;
}

function getEarthMapUrlFromHash(defaultOrthographic) {
  var hash = (typeof getHash === 'function') ? getHash() : {};
  return 'https://earth.nullschool.net/#' + getEarthHashValue(hash, defaultOrthographic);
}

function lookupSelectedLocationLatLon(item) {
  if (item.position) return Promise.resolve(item.position);
  var isCountry = item.resultType === 'administrativeArea' && !item.address.city && !item.address.state;
  if (!isCountry) isCountry = !item.address.city && !item.address.state && !!item.address.countryName;

  function parseLatLon(geo) {
    if (!geo.length) return null;
    var lat = parseFloat(geo[0].lat);
    var lon = parseFloat(geo[0].lon);
    return isValidLatLon(lat, lon) ? { lat: lat, lon: lon } : null;
  }

  if (isCountry) {
    var countryName = item.address.countryName || item.title;
    return fetch('https://nominatim.openstreetmap.org/search?q=' + encodeURIComponent(countryName) + '&featuretype=country&format=json&limit=1')
      .then(function(r) { return r.json(); })
      .then(function(geo) {
        var result = parseLatLon(geo);
        if (result) return result;
        // fallback without featuretype
        return fetch('https://nominatim.openstreetmap.org/search?q=' + encodeURIComponent(countryName) + '&format=json&limit=1')
          .then(function(r) { return r.json(); })
          .then(parseLatLon);
      });
  }

  var searchQuery = [item.address.city, item.address.state, item.address.postalCode].filter(Boolean).join(', ');
  if (!searchQuery) return Promise.resolve(null);
  return fetch('https://nominatim.openstreetmap.org/search?q=' + encodeURIComponent(searchQuery) + '&format=json&limit=1')
    .then(function(r) { return r.json(); })
    .then(parseLatLon);
}

function updateGlobalAddress() {
  var inputField = document.getElementById("autocomplete-input");
  if (inputField) globalAddress = inputField.value;
  console.log("Global Address Updated: " + globalAddress);
}

function copyMcpToClipboard() {
  var button = document.getElementById('copyMcpButton');
  if (!button) return;
  var mcpData = button.getAttribute('data-mcp');
  navigator.clipboard.writeText(mcpData).then(function() {
    var orig = button.textContent;
    button.textContent = 'Copied!';
    setTimeout(function() { button.textContent = orig; }, 2000);
  }).catch(function(err) { console.error('Failed to copy:', err); });
}

// Generic autocomplete UI — fetchFn(value, resultsEl, inputEl) populates resultsEl
function initAutocomplete(inputEl, fetchFn) {
  if (!inputEl) return null;
  var container = (typeof inputEl.closest === 'function') ? inputEl.closest('.autocomplete-container') : null;
  var keywordField = (!container && typeof inputEl.closest === 'function') ? inputEl.closest('.keywordField') : null;
  var ownerId = inputEl.id || inputEl.name || 'autocomplete';
  var resultsHost = null;
  if (keywordField) {
    resultsHost = keywordField.querySelector('.autocomplete-results-overlay-host[data-autocomplete-owner="' + ownerId + '"]');
    if (!resultsHost) {
      resultsHost = document.createElement('div');
      resultsHost.className = 'autocomplete-results-overlay-host';
      resultsHost.setAttribute('data-autocomplete-owner', ownerId);
      var searchField = keywordField.querySelector('.searchField');
      if (searchField && searchField.parentNode === keywordField) {
        keywordField.insertBefore(resultsHost, searchField.nextSibling);
      } else {
        keywordField.appendChild(resultsHost);
      }
    }
  } else {
    resultsHost = container || inputEl.parentNode;
  }
  var resultsEl = resultsHost ? resultsHost.querySelector('.autocomplete-results[data-autocomplete-owner="' + ownerId + '"]') : null;
  if (!resultsEl) {
    resultsEl = document.createElement('ul');
    resultsEl.className = 'autocomplete-results';
    resultsEl.setAttribute('data-autocomplete-owner', ownerId);
    if (!container && !keywordField && resultsHost && resultsHost.classList) {
      resultsHost.classList.add('autocomplete-results-host');
    }
    resultsHost.appendChild(resultsEl);
  }
  if (!container && !keywordField && resultsHost && resultsHost.classList) {
    resultsHost.classList.add('autocomplete-results-host');
  }
  if (container) {
    container.addEventListener('click', function() { inputEl.setAttribute('placeholder', ''); });
  }
  inputEl.addEventListener('input', function() {
    fetchFn(inputEl.value, resultsEl, inputEl);
  });
  document.addEventListener('click', function(e) {
    if (!inputEl.contains(e.target) && !resultsEl.contains(e.target)) {
      resultsEl.innerHTML = '';
    }
  });
  return resultsEl;
}

// Location autocomplete for #autocomplete-input
// Shared location fetch — populates resultsEl; calls onSelect(item) when a result is clicked
function fetchLocationItems(value, resultsEl, inputEl, onSelect, maxResults) {
  if (!value) { resultsEl.innerHTML = ''; return; }
  fetch('https://autocomplete.search.hereapi.com/v1/autocomplete?apiKey=fqe1Boy0RrwDPIXwzutkFL5Ljo0QJJT6Xb-KoehiUe0&q=' + encodeURIComponent(value) + '&maxresults=' + (maxResults || 8))
    .then(function(r) { return r.json(); })
    .then(function(data) {
      resultsEl.innerHTML = '';
      (data.items || []).forEach(function(raw) {
        var hasPosition = raw.position && isValidLatLon(parseFloat(raw.position.lat), parseFloat(raw.position.lng));
        var isCountryLevel = !raw.address.city && !raw.address.state && !!raw.address.countryName;
        var expectsLatLon = hasPosition || isCountryLevel;
        var isCanadaFSA = raw.address.countryName === 'Canada' && raw.address.postalCode && raw.address.postalCode.length === 3;
        var isKnownInvalid = isCanadaFSA;
        var item = { id: raw.id, title: raw.title, resultType: raw.resultType,
          position: hasPosition ? { lat: parseFloat(raw.position.lat), lon: parseFloat(raw.position.lng) } : null,
          address: {
            label: raw.address.label, city: raw.address.city,
            countryName: raw.address.countryName, postalCode: raw.address.postalCode,
            state: raw.address.state, stateCode: raw.address.stateCode,
            street: raw.address.street
          }};
        var li = document.createElement('li');
        li.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
        var titleSpan = document.createElement('span');
        titleSpan.textContent = item.title;
        li.appendChild(titleSpan);
        if (expectsLatLon || isKnownInvalid) {
          var icon = document.createElement('span');
          icon.className = 'material-icons';
          icon.textContent = isKnownInvalid ? 'location_off' : 'location_on';
          icon.style.cssText = 'font-size:16px;opacity:0.6;flex-shrink:0;margin-left:6px;margin-right:-8px;';
          li.appendChild(icon);
        }
        li.className = 'autocomplete-item';
        li.addEventListener('click', function() {
          inputEl.value = item.title;
          resultsEl.innerHTML = '';
          onSelect(item);
        });
        resultsEl.appendChild(li);
      });
    })
    .catch(function(err) { console.error('Location fetch error:', err); });
}

// Location autocomplete with MCP output for #autocomplete-input
waitForElm('#autocomplete-input').then(function() {
  var input = document.getElementById('autocomplete-input');
  var requestsDiv = document.getElementById('requests');
  var loading = document.getElementById('loading');
  var addressLabel = '', country = '';

  initAutocomplete(input, function(value, resultsEl, inputEl) {
    if (requestsDiv) requestsDiv.innerHTML = '';
    if (loading) loading.style.display = value ? 'block' : 'none';
    fetchLocationItems(value, resultsEl, inputEl, function(item) {
      if (loading) loading.style.display = 'none';
      country = item.address.countryName || '';
      addressLabel = '';
      lookupSelectedLocationLatLon(item)
        .then(function(coords) {
          var details = '';
          if (item.address.city)        details += '<b>City:</b> '        + item.address.city        + '<br>';
          if (item.address.countryName) details += '<b>Country:</b> '     + item.address.countryName + '<br>';
          if (item.address.postalCode)  details += '<b>Postal Code:</b> ' + item.address.postalCode  + '<br>';
          if (item.address.state)       details += '<b>State:</b> '       + item.address.state       + '<br>';
          if (item.address.label && item.address.label !== item.address.countryName) {
            details += '<b>Formatted Address:</b> ' + item.address.label + '<br>';
            addressLabel = item.address.label;
          }
          var lat = null, lon = null;
          var earthHashValue = '';
          if (coords) {
            lat = coords.lat;
            lon = coords.lon;
            details += '<b>Latitude:</b> ' + lat + '<br><b>Longitude:</b> ' + lon + '<br>';
            earthHashValue = updateEarthHashForLocation(lat, lon) || '';
            if (earthHashValue) {
              details += '<div style="margin-top:10px;margin-bottom:4px;">';
              details += '<a href="#earth=' + encodeURIComponent(earthHashValue) + '&geoview=earth" onclick="window.scrollTo({ top: 0, behavior: \'auto\' });" style="display:inline-block;padding:6px 12px;background-color:#2563eb;color:white;text-decoration:none;border-radius:4px;font-size:14px;">Earth View</a>';
              details += '</div>';
            }
          }
          var mcpData = { context_type: 'location', location: {
            name: item.title, formatted_address: addressLabel || item.address.label,
            components: { city: item.address.city || null, state: item.address.state || null,
              state_code: item.address.stateCode || null, postal_code: item.address.postalCode || null,
              country: item.address.countryName || null },
            coordinates: { latitude: lat, longitude: lon }
          }, timestamp: new Date().toISOString(), source: 'hereapi.com + openstreetmap.org' };
          var mcpJson = JSON.stringify(mcpData, null, 2);
          details += '<br><b>Model Context Protocol (MCP):</b><br>';
          details += '<pre style="background-color:#f5f5f5;padding:10px;border-radius:4px;overflow-x:auto;font-size:12px;">' + mcpJson + '</pre>';
          var parts = [item.address.countryName, item.address.postalCode, item.address.city || item.address.state].filter(Boolean);
          var aiPrompt = encodeURIComponent(parts.join(', ') || item.title);
          details += '<br><b>Send to AI:</b><br><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;">';
          details += '<a href="https://claude.ai/new?q=' + aiPrompt + '" target="_blank" style="padding:6px 12px;background-color:#6366f1;color:white;text-decoration:none;border-radius:4px;font-size:14px;">Claude</a>';
          details += '<a href="https://chatgpt.com/?q=' + aiPrompt + '" target="_blank" style="padding:6px 12px;background-color:#10a37f;color:white;text-decoration:none;border-radius:4px;font-size:14px;">ChatGPT</a>';
          details += '<button onclick="copyMcpToClipboard()" data-mcp=\'' + mcpJson.replace(/'/g, '&apos;') + '\' id="copyMcpButton" style="padding:6px 12px;background-color:#64748b;color:white;border:none;border-radius:4px;font-size:14px;cursor:pointer;">Copy MCP</button>';
          details += '</div>';
          if (requestsDiv) requestsDiv.innerHTML = details;
        });
    });
  });

  var button = document.getElementById('autocomplete-button');
  if (button) {
    button.addEventListener('click', function() {
      window.location.href = 'https://chatgpt.com/?prompt=' + encodeURIComponent(addressLabel || country);
    });
  }
});

// Keyword autocomplete for #keywordsTB — shares fetchLocationItems
waitForElm('#keywordsTB').then(function() {
  var input = document.getElementById('keywordsTB');
  var navResultsEl = initAutocomplete(input, function(value, resultsEl, inputEl) {
    fetchLocationItems(value, resultsEl, inputEl, function(item) {
      inputEl.value = item.title;
      // On pages whose filename contains "state" (such as state.html), update the state hash right away
      var pageName = location.pathname.split('/').pop().toLowerCase();
      var stateCode = (item.address.stateCode || '').toUpperCase();
      if (pageName.indexOf('state') >= 0 && /^[A-Z]{2}$/.test(stateCode)) {
        goHash({'state':stateCode});
      }
      lookupSelectedLocationLatLon(item)
        .then(function(coords) {
          if (!coords) return;
          updateEarthHashForLocation(coords.lat, coords.lon);
        })
        .catch(function(err) { console.error('Location coordinate fetch error:', err); });
    }, 10);
  });
  if (navResultsEl) navResultsEl.style.maxHeight = '400px';
});

// Navigation toggle handler for both openNav and showSideFromHeader
function handleNavigationToggle() {
    console.log('🔍 DEBUG: Global handleNavigationToggle called');
    // Get the navigation instance if it exists
    if (typeof window.standaloneNav !== 'undefined' && window.standaloneNav) {
        console.log('🔍 DEBUG: Using window.standaloneNav');
        window.standaloneNav.handleNavigationToggle();
    } else if (typeof StandaloneNavigation !== 'undefined' && StandaloneNavigation.instance) {
        console.log('🔍 DEBUG: Using StandaloneNavigation.instance');
        StandaloneNavigation.instance.handleNavigationToggle();
    } else {
        console.log('🔍 DEBUG: Navigation instance not found');
    }
}
