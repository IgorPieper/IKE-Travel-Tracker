# Changelog

## 1.6 — 2026-12-24

- Search the entire map from any view. Prioritize exact names, merge duplicate results, and suggest countries you have visited for localities and regions. Search opens the place in the sidebar and highlights it on the map.
- Speed up initial map loading, preserve the camera when focusing an area, and allow selecting a locality at maximum detail. Keep pin clusters stable during zoom and show them in marked and focused views.
- Hide automatically marked parent areas by default. Add optional main-map pins for point challenges and a backfill action, as well as a configurable default pin colour.
- Accept common Polish and English date formats in text fields. Use compact dates with an optional US order and count visits with no departure as one day.
- Give repeat visits independent photos, tags, and attractions. Collapse the editors and allow removing a single repeat from the editor or journal.
- Show compact place and trip cards with uncropped thumbnails. Trips list their countries alphabetically and keep member visits and details collapsed by default.
- Inherit visit tags and attractions in trips, apply automatic tags as trip dates are entered, and support trip accommodation. Add frequently visited places and configurable visit rating visibility.
- Simplify the settings and gallery layouts, improve dark-theme controls, and add the compass icon to the Windows executable.

## 1.5 — 2026-12-07

- Avoid flashing the fallback projection during startup. Add default-on Horizontal Map Wrapping, with continuous panning, correctly placed pins and preserved Antarctica/focus limits.
- Preserve standard country names under border variants and transfer Northern Ireland's full coastline at every outline detail level.
- Add high-contrast mode and four colour-vision palettes in User → Appearance. Apply palettes to map markings and interface accents without overwriting custom colours.
- Improve unvisited sea visibility in high contrast and keep custom pin hit targets transparent.
- Improve touchscreen gestures over custom pins, prevent accidental planning from repeated taps, and enlarge touch controls.
- Improve keyboard navigation, focus, form labels and map selection alternatives; respect reduced motion and system contrast colours.
- Prepare an isolated Microsoft Store package with user data stored outside the installation directory.
- Add optional country and territory profiles with consistent map boundaries, area focus and journal country labels. Kosovo and Taiwan are enabled by default; United Cyprus is an optional reunification profile.
- Add Israel/Palestine variants, the East African Federation, United Romania, United Ireland and two ranges for Expanded Japan. Stop counting Siachen Glacier as a country.
- Keep Sealand's platform outline visible from farther away and shrink its display silhouette to the real footprint while zooming in.
- Keep territory switches reversible without deleting visits, dates or trip membership. Refresh geography in place, group switches into collapsible categories, and use real micronation outlines without point markers.
- Combine layout settings into collapsible Top panel, Side panel and Bottom panel sections. Allow hiding Customize, Legend and Shortcuts across map toolbars.

## 1.4.2 — 2026-12-06

- Display the application version in Settings → Information, using the running application's version.
- Match the Unvisited legend swatch to the dark map. Align water, forest, capital and advisory swatches with the dark palette while preserving custom visited/planned colours.
- Remove rectangular backgrounds from custom map pins in dark mode. Improve saved-place pin visibility and the contrast of visited country and region fills.
- Restore automatic parent markings when visiting a city, subregion or region after previously removing its country. Respect manual removals during normal loading and leave unrelated countries unchanged.
- Allow explicitly selecting an automatically marked region to restore its parent markings, and persist the result immediately.

### Updating from an earlier release

Close the application, extract the new Windows ZIP into a new folder, then copy your previous `data/user` folder into the new application to preserve your visits, settings, photos and imports. Open `Tracker Wyjazdow.exe` in the new folder.

## 1.4 — 2026-12-05

### New and expanded challenges

- Add Mountain Summits, Architectural Icons, Krynica Morska Boars, Wejherowo Calvary, Wrocław Dwarfs, and Mines and Caves challenges.
- Include 1,177 dwarfs with separate Wrocław and outside-city maps; use local district outlines when the detailed map is off.
- Expand the Castles catalogue to 399 castles and fortresses. Keep Polish landmarks synchronized between the Poland and world views, with separate fortress markers.
- Add 66 architectural icons with compressed, offline illustrations supplied for the application.
- Add mountain categories, triangular markers, continent-highpoint borders and subtle offline mountain relief.
- Organize challenges into collapsible Favourites, Long, Medium, Short and Completed groups. Sort challenges and achievements alphabetically within their groups.
- Add challenge achievements, dwarf and eight-thousander tiers, and hidden achievements for the Windows XP and Windows 10 wallpaper locations.

### Maps and customization

- Add a dark theme across the main map, challenges, settings and editors; enable it by default for new installations.
- Make visited and planned colours customizable, with default-colour restoration and a preference for places containing both visit types. Add personal-place border colour controls.
- Add configurable, independently enabled keyboard shortcuts for focus, pins, marking visibility, closing panels and restoring the map view. Highlight conflicting shortcuts and provide a reset to defaults.
- Improve focus labels and nearby-area navigation; make neighbouring outlines subtle and add an option to hide them throughout maps and challenges.
- Add an option to hide Antarctica and constrain the main map's southern navigation limit accordingly. Improve the map used in journal exports.
- Remove an artificial circular gap in Kyzylorda and improve coastline alignment and focus rendering.
- Improve immediate marking feedback, water-layer rendering, challenge loading, hover labels and dark-theme control contrast.

### Journal, settings and data

- Add journal PDF preview and sharing alongside download actions in the journal and Import and export settings.
- Improve settings organization, descriptions and dark-mode controls. Add sidebar tile visibility settings, feedback email copying, and links to more applications and development support.
- Keep app-wide Sources limited to deduplicated libraries, map datasets and aggregate catalogues. Keep imported special-map sources exclusively inside their own map.
- Support optional images in special-map files without leaking map content into other application sections.
- Expand the developer map generator with configurable date ranges, visit durations, repeat visits and non-overlapping dates. Report when no suitable dates remain.
- Clear birthplace and residence flags when removing a place's final visit, while preserving important-place information.
- Use one portable Windows package across download platforms, with empty default user data and no personal imports or photos.

### Updating from an earlier release

1. Close the application and back up its folder.
2. Extract the new Windows ZIP into a new folder.
3. Copy the entire old `data/user` folder into the new application, replacing the empty files. This preserves visits, settings, photos, tags, personal places, imported languages and special maps.
4. Open `Tracker Wyjazdow.exe` in the new folder.

If you customized `config/osiagniecia.csv`, merge your edits into the updated file to keep the new achievements and requirements.

## 1.3.1 — 2026-12-02

- Use the standard purple visited colour for completed Greek islands and national parks, including their visited outlines.
- Remove the green selection outline and thicker selection border from the Seas of the World challenge. Sea borders now follow visited status consistently.

## 1.3 — 2026-12-02

### Special maps and custom languages

- Import user-created special maps from JSON templates, with multiple views, coloured symbol markers, checklists and optional sources.
- Keep each special map's markings isolated from the main atlas, journal, gallery, challenges and achievements. Manage translations, import/export markings, clear data or remove maps in Settings.
- Support favourites and individual map languages without completion scores. Use the same bottom-toolbar styling as the main map.
- Import and manage custom interface languages using a downloadable JSON template.
- Keep imported maps, languages and their progress private on the device and out of the repository and Windows download. Distribute only the creation templates.

### User settings and personal places

- Add a Data settings page for tag management, photo removal, progress reset and imported-content removal.
- Split User settings into Language, Current date, Birthplace and Customize journal cards.
- Refresh the current date on startup, with an option to pause updates and edit it manually.
- Add birthplace, residence and important-place flags with optional dates, coloured outlines and independent visibility settings. Past residences and important places use dashed outlines.
- Add Smart features: automatically mark future arrivals as Planned, with a manual override and an off switch; apply configurable date-based tags when creating new places.
- Update a place's map colour immediately when toggling Planned.

### Journal, gallery and achievements

- Add shared coloured journal tags for places and trips, independent of gallery tags. Manage and remove tags centrally in Data settings.
- Add date sorting beside Filters in the journal and gallery. Combine major cities, capitals and other cities into one Cities journal filter.
- Keep trip tags inside the trip editor and separate repeat visits visually. Remove the gallery's undo button and deletion message.
- Organize achievements into In progress → Main / Challenges and Completed → Main / Challenges / Hidden, with independently collapsible subcategories.
- Identify challenge-related achievements with pale blue borders and the linked challenge name.
- Add Raft for island-country visits, with tiers at 5, 10, 20, 30, 40 and all 46 countries. Add the hidden Bombastic Man achievement, revealed only after visiting both Hiroshima and Nagasaki.
- Rename the Vatican achievement to Papabile, correct Myanmar's description, and remove France from the biblical-country requirement.

### Maps and interface

- Remove the Major Cities preset. Group legacy Regions, Subregions, Cities and Villages presets and their render distances under Deprecated, recommending the magnifier for access.
- Keep Detailed map enabled while zooming inside an area focus. Include Greenland when focusing Denmark and use a compact frame and reduced neighbouring outlines for russia.
- Name the continent Australia and Oceania. Improve Orkney, Shetland and Outer Hebrides land boundaries and align their country coastlines.
- Remove internal seams from the Mediterranean Sea at every outline detail level.
- Keep Cyprus untinted until visited; its Greek Islands checkbox controls clickability without changing its appearance.
- Rename map Options buttons to Customize and their settings links to More.

### Updating from an earlier release

1. Close the application and back up its folder.
2. Extract the new Windows ZIP into a new folder.
3. Copy the entire old `data/user` folder into the new application, replacing the empty files. This preserves visits, settings, photos, tags, personal places, imported languages and special maps.
4. Open `Tracker Wyjazdow.exe` in the new folder.

If you customized `config/osiagniecia.csv`, merge your edits into the updated file to keep the new achievements and requirements.

## 1.2 — 2026-11-27

### Seas of the World

- Add the Seas of the World challenge: visit 90% of 48 required seas (44 seas). Fiji, Sargasso, Caspian and Dead Seas are optional and do not affect completion.
- Mark or unmark a sea directly by clicking its area. Show names on hover, without point markers or a sidebar checkbox.
- Include outlines for every sea, with approximate boundaries identified where applicable, and land outlines without political borders.
- Enable simplified sea outlines by default, load detailed geometry only when needed, and preserve visits from earlier sea catalogues.
- Add the Poseidon achievement for completing the challenge.

### Settings, journal and achievements

- Split Settings into User, General, Import and export, and Information pages. Move language selection to User and support a name or nickname in the journal.
- Improve import/export layout, collect library and data-source information in Settings, and add Settings to map toolbars.
- Keep the top navigation visible while scrolling.
- Group journal filters by map views, trips and pins, dates, and visited/planned status. Show planned entries with a pale yellow background and allow adding them to trips.
- Make journal places editable through their cards and add matching square delete controls. Save the previous place when selecting another on the map.
- Exclude planned visits from journal exports by default, with an option to include them.
- Add achievements for Kashubian counties, all NATO countries and the listed modern countries associated with biblical locations. Keep long requirements behind expandable lists.

### Map fixes and performance

- Improve capital outlines and district coverage, including corrections for Lisbon, Algiers, Dhaka and Hanoi, and keep districts hidden in detailed-map mode.
- Show Greek island and national park names when hovering over their areas.
- Use zoom-dependent country and continent outlines, with an optional Simplified land outlines setting, off by default.
- Reduce three offline map databases by 116 MB without removing features or changing coordinates and place IDs.
- Add compressed HTTP responses, conditional caching, lazy map and challenge loading, photo thumbnails and reduced map redraw work.

### Updating from an earlier release

1. Close the application and back up its folder.
2. Extract the new Windows ZIP into a new folder.
3. Copy the entire old `data/user` folder into the new application, replacing the empty files. This preserves progress, settings and photos.
4. Open `Tracker Wyjazdow.exe` in the new folder.

The release includes updated achievement definitions. If you customized `config/osiagniecia.csv`, merge your edits into the new file to retain the new achievements.

## 1.1 — 2026-11-25

### Photos and gallery

- Add compressed local photos to places and pins, and multiple captioned photos to trips.
- Browse photos in the new Gallery, available under More by default. Edit descriptions, titles, dates taken and custom tags; view file information and remove photos.
- Read photo titles and dates from image properties and write metadata edits back to the local JPEG.
- Filter photos by automatic trip tags or custom tags. Tag filters update immediately.
- Show a trip's first photo in the journal, with View more photos opening its gallery filter.
- Include photos in PDF and Word journal exports, and export all photos in a ZIP.

### Visits, journal and navigation

- Add separate arrival and departure dates, each with an independent approximate-date checkbox, including repeat visits and pins.
- Improve the place editor, photo replacement controls and configurable closing when clicking the map.
- Give the pin editor explicit Save and Cancel buttons.
- Add a responsive More menu and settings for top-bar visibility. Map always remains available.
- Use one shared permission for detailed maps in area focus and challenges.

### Maps and area focus

- Expand offline administrative data to 48,185 subregions across 172 countries and territories.
- Add missing boundaries across Europe, Africa, Asia, Oceania and the Americas, including German districts, Spanish provinces, Ukrainian districts, US counties and Canadian census divisions.
- Correct regional groupings in Spain, Belgium and the Philippines while preserving existing place IDs.
- Store additional geometry in a compact local database and load boundaries for the visible map area.
- Add a Back arrow for returning through magnifier levels, restoring the previous camera and layer choices.
- Add independent Subregions, Cities and Villages checkboxes in regional focus, with subregions selected by default.
- Show counts for the complete selected area, independently of visible layers and zoom. Unavailable counts display a dash.
- Show subregions directly for countries without regional-tier boundaries, such as Latvia.
- Frame Europe with Iceland and northern Scandinavia, and frame Australia together with Oceania across the date line.
- Add detailed maps at every focus level. Higher levels start with details off and reset them on zoom; the final locality level follows the global permission by default.
- Disable the focus detail checkbox when detailed maps are not allowed in settings. Detailed mode supports custom pins without marking places through map clicks.
- Hide Regions, Subregions, Cities and Villages presets by default; they remain available in settings.
- Toggle the magnifier with the middle mouse button as well as F, and remove the small home controls.

### Updating the Windows application

1. Close the application and back up its folder.
2. Extract the new Windows ZIP into a new folder.
3. Copy the entire `data/user` folder from the old application into the new one, replacing the empty files included in the ZIP. This preserves CSV data, settings and photos. If you edited achievement definitions, also keep your `config/osiagniecia.csv`.
4. Open `Tracker Wyjazdow.exe` in the new folder.

External street maps and other online layers require internet access. Bundled map data and user files remain local.
