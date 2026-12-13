// Shared timeline embed: the Data Commons goal timeline from localsite/timeline/, for other pages.
// Used by project/goals/world/water/ and the home page. localsite/timeline/ has its own full copy,
// with the date range, chart size controls and RealityStream button.
//
// Add a holder and this script after it. localsite.js has to be loaded first.
//   <div id="timelineEmbed" data-goal="water"></div>
//   <script src="/localsite/timeline/embed.js"></script>
//
// data-goal is the goal tab shown when the URL hash has no goal=. Without it, the tab is Emissions (air).
// Then the URL hash's goal= picks the tab, as on localsite/timeline/.
// data-charts is the chart shown first: "div1" (Line Chart, the default), "div2" (Area Chart) or "both".
// The script loads Chart.js, localsite/js/earthscape.js, and the location legend (localsite/js/timeline-legend.js and its css).
// Pages can set window.timelineLegendDefaultPosition before this script. It's "below" (under the chart) otherwise.
// Datasets that aren't rates open on Per Capita. A Per Capita, Per Sq Mile or Totals choice stays until another dataset is chosen.

(function () {
    const holder = document.getElementById('timelineEmbed');
    if (!holder || holder.dataset.loaded) return;
    holder.dataset.loaded = 'true';

    // The default goal tab, for earthscape.js, which reads goal from getHash(). In localsite.js's hiddenhash,
    // so the URL stays as it is, and a goal= in the URL hash, as from the tab links, takes priority.
    if (holder.dataset.goal) hiddenhash.goal = holder.dataset.goal;

    // Same goals as the tabs on localsite/timeline/
    const GOALS = [
        { goal: 'air', name: 'Emissions' },
        { goal: 'health', name: 'Health' },
        { goal: 'jobs', name: 'Jobs' },
        { goal: 'economy', name: 'Economy' },
        { goal: 'biodiverse', name: 'Biodiversity' },
        { goal: 'water', name: 'Water' },
        { goal: 'population', name: 'Population' }
    ];

    const STATES = [
        ['01', 'AL', 'Alabama'], ['02', 'AK', 'Alaska'], ['04', 'AZ', 'Arizona'], ['05', 'AR', 'Arkansas'],
        ['06', 'CA', 'California'], ['08', 'CO', 'Colorado'], ['09', 'CT', 'Connecticut'], ['10', 'DE', 'Delaware'],
        ['11', 'DC', 'District of Columbia'], ['12', 'FL', 'Florida'], ['13', 'GA', 'Georgia'], ['15', 'HI', 'Hawaii'],
        ['16', 'ID', 'Idaho'], ['17', 'IL', 'Illinois'], ['18', 'IN', 'Indiana'], ['19', 'IA', 'Iowa'],
        ['20', 'KS', 'Kansas'], ['21', 'KY', 'Kentucky'], ['22', 'LA', 'Louisiana'], ['23', 'ME', 'Maine'],
        ['24', 'MD', 'Maryland'], ['25', 'MA', 'Massachusetts'], ['26', 'MI', 'Michigan'], ['27', 'MN', 'Minnesota'],
        ['28', 'MS', 'Mississippi'], ['29', 'MO', 'Missouri'], ['30', 'MT', 'Montana'], ['31', 'NE', 'Nebraska'],
        ['32', 'NV', 'Nevada'], ['33', 'NH', 'New Hampshire'], ['34', 'NJ', 'New Jersey'], ['35', 'NM', 'New Mexico'],
        ['36', 'NY', 'New York'], ['37', 'NC', 'North Carolina'], ['38', 'ND', 'North Dakota'], ['39', 'OH', 'Ohio'],
        ['40', 'OK', 'Oklahoma'], ['41', 'OR', 'Oregon'], ['42', 'PA', 'Pennsylvania'], ['44', 'RI', 'Rhode Island'],
        ['45', 'SC', 'South Carolina'], ['46', 'SD', 'South Dakota'], ['47', 'TN', 'Tennessee'], ['48', 'TX', 'Texas'],
        ['49', 'UT', 'Utah'], ['50', 'VT', 'Vermont'], ['51', 'VA', 'Virginia'], ['53', 'WA', 'Washington'],
        ['54', 'WV', 'West Virginia'], ['55', 'WI', 'Wisconsin'], ['56', 'WY', 'Wyoming'], ['72', 'PR', 'Puerto Rico']
    ];

    const STYLE = `
/* The goals as tabs across the top (updateGoalNav), the current one bold and underlined, over a line the width of the embed */
#timelineEmbed .timeline-embed-nav {
  display: flex; flex-wrap: wrap; gap: 2px; margin: 0 0 12px; font-family: Arial, sans-serif;
  border-bottom: 1px solid rgba(127, 127, 127, 0.35);
}
#timelineEmbed .timeline-embed-tab {
  padding: 7px 13px 6px; margin-bottom: -1px; border-bottom: 3px solid transparent; border-radius: 6px 6px 0 0;
  color: inherit; opacity: 0.75; text-decoration: none; font-size: 15px; white-space: nowrap;
}
#timelineEmbed a.timeline-embed-tab:hover { opacity: 1; background: rgba(127, 127, 127, 0.15); }
#timelineEmbed .timeline-embed-tab[aria-current] { opacity: 1; font-weight: bold; border-bottom-color: #3b9ae1; }
#timelineEmbed .chart-controls { display: flex; flex-wrap: wrap; gap: 10px; }
#timelineEmbed #chartVariable { max-width: 380px; }
#timelineEmbed .timeline-embed-choices { overflow: auto; margin: 10px 0 4px; }
/* Above the floating legend, so its items don't take the radios' clicks */
#timelineEmbed .whichLinesHolder { float: left; display: flex; flex-wrap: wrap; position: relative; z-index: 901; }
#timelineEmbed #perCapitaOptions { float: right; position: relative; z-index: 902; }
#timelineEmbed .toogleDiv { position: relative; }
#timelineEmbed .timeline-embed-types { margin-top: 6px; display: flex; gap: 12px; flex-wrap: wrap; }
#timelineEmbed .timeline-loading-overlay {
  position: absolute; inset: 0; min-height: 200px; display: flex; align-items: center; justify-content: center;
  opacity: 0; pointer-events: none; transition: opacity 0.2s ease; z-index: 5;
}
#timelineEmbed .timeline-loading-overlay .loading-text {
  background: #fff; color: #6b7280; border-radius: 12px; padding: 16px 24px;
  box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); font-size: 16px; white-space: nowrap;
}
.dark #timelineEmbed .timeline-loading-overlay .loading-text { background: #333; color: #9ca3af; }
body.timeline-loading #timelineEmbed .timeline-loading-overlay { opacity: 1; }
@media (max-width: 768px) {
  #timelineEmbed #chartVariable, #timelineEmbed #timelineScope, #timelineEmbed #entityId { width: 100%; max-width: 100%; }
  #timelineEmbed .whichLinesHolder, #timelineEmbed #perCapitaOptions { float: none; margin-bottom: 8px; }
}
`;

    const loadingOverlay = '<div class="timeline-loading-overlay" aria-hidden="true"><span class="loading-text">Loading from Google Data Commons</span></div>';

    holder.innerHTML = `
<style>${STYLE}</style>
<nav class="timeline-embed-nav" aria-label="Goals"></nav>
<div class="chart-controls">
  <select id="chartVariable"></select>
  <!-- The scope menu (#timelineScope) goes here, added by updateTimelineScopeSelect() in localsite/js/earthscape.js -->
  <select id="entityId" style="display:none">
    <option>State...</option>
    ${STATES.map(([fips, abbr, name]) => `<option value="geoId/${fips}" data-state="${abbr}">${name}</option>`).join('')}
  </select>
</div>
<div class="timeline-embed-choices">
  <div class="whichLinesHolder">
    <label class="scope-country"> <input value="showSelected" type="radio" name="whichLines" checked />Top Economies &nbsp;</label>
    <label> <input value="showTop5" type="radio" name="whichLines" />Top 5 &nbsp;</label>
    <label> <input value="showBottom5" type="radio" name="whichLines" />Bottom 5 &nbsp;</label>
    <label> <input value="showAll" type="radio" name="whichLines" />All&nbsp;</label><!-- "All" and its non-breaking space match updateAllCountryLabel() in earthscape.js -->
    <label class="whichLines-mine" title="The locations saved with Save as My Locations" style="display:none"> <input value="showMine" type="radio" name="whichLines" />My Locations</label>
  </div>
  <div id="perCapitaOptions">
    <label class="whichPer-percapita"> <input value="percapita" type="radio" name="whichPer" checked />Per Capita </label>
    <label> <input value="perarea" type="radio" name="whichPer" />Per Sq Mile </label>
    <label> <input value="totals" type="radio" name="whichPer" />Totals </label>
  </div>
</div>
<div id="div1" class="toogleDiv">${loadingOverlay}<canvas id="timelineChart"></canvas></div>
<div id="bottom-legend" class="bottom-legend" style="display:none"><!-- Filled by localsite/js/timeline-legend.js --></div>
<div id="div2" class="toogleDiv">${loadingOverlay}<canvas id="lineAreaChart"></canvas></div>
<div class="timeline-embed-types">
  <label><input type="radio" name="toogleChartType" value="div1" checked> Line Chart</label>
  <label><input type="radio" name="toogleChartType" value="div2"> Area Chart</label>
  <label><input type="radio" name="toogleChartType" value="both"> Both</label>
  <span style="margin-left:auto">More at <a href="/localsite/timeline/">UN Goal Timelines</a></span>
</div>`;

    function scopeFromHash() {
        return String(getHash().scope || 'country').toLowerCase();
    }

    function updateGoalNav() {
        const nav = holder.querySelector('.timeline-embed-nav');
        const currentGoal = getHash().goal || 'air';
        nav.innerHTML = GOALS.map(goal => goal.goal === currentGoal
            ? `<span class="timeline-embed-tab" aria-current="page">${goal.name}</span>`
            : `<a href="#goal=${goal.goal}" class="timeline-embed-tab">${goal.name}</a>`
        ).join('');
    }

    // Per Capita, Per Sq Mile or Totals, as on localsite/timeline/.
    // Each dataset opens on Per Capita. Population, Health and datasets that are already percentages or rates open on Totals.
    // Rates and percentages hide Per Capita, and keep Per Sq Mile and Totals.
    const PER_CAPITA_UNAVAILABLE_GOALS = ['population', 'health'];
    let whichPerAppliedFor = null;
    function isRateDataset() { // isPercentageDataset() in earthscape.js flags the menu's option
        return document.getElementById('chartVariable')?.selectedOptions[0]?.dataset.percentage === 'true';
    }
    function startsOnTotals() {
        return PER_CAPITA_UNAVAILABLE_GOALS.includes(getHash().goal) || isRateDataset();
    }
    function applyWhichPerDefault() {
        const rate = isRateDataset();
        const perCapita = holder.querySelector('input[name="whichPer"][value="percapita"]');
        perCapita.closest('label').style.display = rate ? 'none' : '';
        const totals = startsOnTotals();
        const dataset = (getHash().goal || '') + '|' + (document.getElementById('chartVariable')?.value || '') + '|' + totals;
        const choice = totals ? 'totals' : 'percapita';
        if (dataset !== whichPerAppliedFor) {
            whichPerAppliedFor = dataset;
            holder.querySelector(`input[name="whichPer"][value="${choice}"]`).checked = true;
        }
        if (rate && perCapita.checked) { // Hidden, so the chart shows Totals
            holder.querySelector('input[name="whichPer"][value="totals"]').checked = true;
        }
    }
    function applyPerCapitaGoalSettings() {
        document.getElementById('perCapitaOptions').style.display = getHash().goal === 'health' ? 'none' : '';
        applyWhichPerDefault();
    }

    // The state menu shows for counties and zips. Top Economies shows for countries only:
    // other scopes switch from it to Top 5, and countries switch back to it when Top 5 was chosen that way.
    function updateStateMenuVisibility() {
        const scope = scopeFromHash();
        document.getElementById('entityId').style.display = (scope === 'county' || scope.indexOf('zip') >= 0) ? '' : 'none';
        holder.querySelectorAll('.scope-country').forEach(el => {
            el.style.display = scope === 'country' ? '' : 'none';
        });
        const topEconomies = holder.querySelector('input[name="whichLines"][value="showSelected"]');
        const top5 = holder.querySelector('input[name="whichLines"][value="showTop5"]');
        if (scope !== 'country') {
            if (topEconomies.checked) { top5.checked = true; window._top5ForScope = true; }
        } else {
            if (window._top5ForScope && top5.checked) topEconomies.checked = true;
            window._top5ForScope = false;
        }
    }
    // timeline-legend.js calls this when it starts
    if (typeof window.updateStateMenuVisibility !== 'function') window.updateStateMenuVisibility = updateStateMenuVisibility;

    function loadScript(src, isLoaded) {
        if (isLoaded()) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = () => reject(new Error('Could not load ' + src));
            document.head.appendChild(script);
        });
    }
    if (!document.querySelector('link[href$="/localsite/css/timeline-legend.css"], link[id="/localsite/css/timeline-legend.css"]')) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = '/localsite/css/timeline-legend.css';
        link.id = '/localsite/css/timeline-legend.css';
        document.head.appendChild(link);
    }

    function start() {
        // Called by earthscape.js before each chart refresh, the first one included. localsite/timeline/ sets its own.
        if (typeof window.onBeforeRefreshTimeline !== 'function') {
            window.onBeforeRefreshTimeline = applyWhichPerDefault;
        }
        updateGoalNav();
        updateStateMenuVisibility();
        applyPerCapitaGoalSettings();
        setStateMenuFromHash(); // state=XX in the URL, before the first chart. In localsite/js/earthscape.js
        updateDcidSelectFromSheet(scopeFromHash()); // Fills the dataset menu and draws the charts. In localsite/js/earthscape.js
        const chartType = holder.querySelector(`input[name="toogleChartType"][value="${holder.dataset.charts}"]`);
        if (chartType) chartType.checked = true;
        toggleDivs();

        window.addEventListener('hashchange', updateGoalNav);
        document.addEventListener('hashChangeEvent', function () {
            const hash = getHash();
            const scope = scopeFromHash();
            applyPerCapitaGoalSettings(); // Per Capita or Totals for the new report, before the redraw below
            updateStateMenuVisibility();
            const stateChanged = setStateMenuFromHash();
            // Compare with the scope and goal last loaded, as localsite/timeline/ does
            if (scope + '|' + (hash.goal || '') !== window._timelineSheetView) {
                updateDcidSelectFromSheet(scope);
            } else if (stateChanged && scope === 'county') {
                refreshTimeline();
            } else {
                updateDcidFromHash(); // A features.dcid changed in the URL
            }
        }, false);

        holder.querySelectorAll('input[name="whichLines"]').forEach(radio => {
            radio.addEventListener('change', () => refreshTimeline());
        });
        document.getElementById('chartVariable').addEventListener('change', (event) => {
            updateTimelineMinYearFromSelect(event.target);
            refreshTimeline();
        });
        document.getElementById('entityId').addEventListener('change', () => refreshTimeline());
        holder.querySelectorAll('input[name="whichPer"]').forEach(radio => {
            radio.addEventListener('change', () => refreshTimeline());
        });
        holder.querySelectorAll('input[name="toogleChartType"]').forEach(radio => {
            radio.addEventListener('change', () => {
                toggleDivs();
                try { if (typeof buildFloatingLegendFromChart === 'function') buildFloatingLegendFromChart(); } catch (e) { /* ignore */ }
            });
        });

        if (!window.timelineLegendDefaultPosition) window.timelineLegendDefaultPosition = 'below';
        return loadScript('/localsite/js/timeline-legend.js', () => typeof window.getSavedLegendList === 'function');
    }

    loadScript('https://cdn.jsdelivr.net/npm/chart.js', () => typeof window.Chart !== 'undefined')
        .then(() => loadScript('/localsite/js/earthscape.js', () => typeof window.refreshTimeline === 'function'))
        .then(() => new Promise(resolve => {
            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', resolve);
            } else {
                resolve();
            }
        }))
        .then(start)
        .catch(error => {
            console.error('Timeline embed failed:', error);
            holder.insertAdjacentHTML('beforeend', '<p>The timeline could not be loaded: ' + error.message + '</p>');
        });
})();
