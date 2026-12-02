# Creating a special map for IKE Travel Tracker

Download the template in **Settings → Import and export → Special maps**.
Edit it, or give this guide and the template to ChatGPT. Import the finished
JSON file in the same settings page. Open it through **More → Special maps**.
The template is an example, not a map installed automatically.

## Prompt for ChatGPT

> Create a JSON special map for IKE Travel Tracker using the attached template
> and this guide. My theme and locations are: [describe your map]. Return one
> complete valid JSON file, without comments or Markdown fences. Keep format
> "ike-travel-tracker-map" and version 1. Use stable unique IDs, real WGS84
> coordinates in longitude, latitude order, appropriate bounding boxes, view
> assignments, marker categories, optional checklists and requiredChecks.
> Include only supported fields. URLs are allowed only in source citations.
> Do not add code, images, scripts,
> achievements, journal entries or changes to other parts of the application.
> Check that the coordinates are correct; flag uncertain locations separately
> in your explanation before creating the file.

## Format

- `format`: `"ike-travel-tracker-map"`; `version`: `1`.
- `id`: stable map ID, using a lowercase letter followed by lowercase letters,
  numbers or hyphens (maximum 64 characters). Importing the same ID updates the
  map and retains progress for unchanged pin and requirement IDs. Use a new ID
  for a separate map. View, marker, pin and requirement IDs use the same characters,
  but may contain up to 256 characters. IDs must be unique within their collection.
- `name`, optional `description` and `author`: plain text. Map content uses the
  author's language; application controls follow the selected interface language.
- Optional `icon`: `emoji` and hexadecimal `color` for the selection card.
  Emoji and colour are set only in this JSON file. The star adds a map to
  favourites; favourite maps stay at the beginning. The
  favourite choice is saved locally in the map folder's `card.json` and survives reimport.
- Optional `sources`: up to 100 objects with a required `name` and optional `url`
  (an `https://` or `http://` address). For example:
  `"sources": [{"name": "City heritage register", "url": "https://example.org/"}]`.
  Names without links are also supported, for example a book citation. The bottom
  **Sources** button appears only when the map includes at least one source.
  Links open only when clicked; they are never fetched automatically.
- `views`: 1–20 sidebar view buttons, like Poland/World in Bliza.
  Each has `id`, `name`, `area` and boolean `details`.
- `area`: `type`, `name`, `bounds`. Types: `world`, `continent`, `country`,
  `region`, `subregion`, `city`, `village`, `custom`. The type and name describe
  the area; **bounds determine its actual position and camera limits**. There is
  no online name lookup. Bounds are `[west, south, east, north]`, in degrees.
  West must be less than east, south less than north, longitude −180…180,
  latitude −85…85. World: `[-180, -85, 180, 85]`. Provide a tight bounding box for
  a city or region. Boundaries of places are not selectable in special maps.
- `details`: whether the view initially displays the fixed OpenStreetMap
  street-map layer. It needs internet and respects the global permission for
  detailed maps. A view can be used offline with the bundled country basemap.
- `markers`: 1–32 categories with `id`, `name`, a six-digit hexadecimal `color`
  (for example `#dc3545`) and a `symbol`: `circle`, `star`, `flag`, `castle`, `diamond`.
  Markers are circles containing the selected symbol. Legacy `pin` values are
  accepted and displayed as circles too. Found places get a purple circle with
  a check. The legend describes categories.
- `pins`: at most 2,000 pins, each with `id`, `name`, `position`, `marker` and
  `views`. `position` is `[longitude, latitude]`, **not the other way round**.
  `marker` references a marker category ID; `views` lists view IDs where this
  pin appears. Keep each pin within the bounds of its assigned views.
- Optional pin `description`: plain text, maximum 8,000 characters.
- Optional pin `requirements`: at most 100 objects with `id` and `label`.
  `requiredChecks` sets how many must be checked before marking the pin found.
  It defaults to 1 when a checklist exists, otherwise 0. Set it to the number
  of requirements to require them all. A pin below its threshold cannot remain
  found. Checklists and found status can be edited or undone later.

There is no file-size limit on special-map imports. Unknown fields, invalid references, unsupported
symbols, scripts and invalid coordinates are rejected. Treat AI-generated
coordinates as suggestions and verify important locations before sharing.

## Local storage and isolation

Imported definitions live in `data/user/special-maps/<map-id>/map.json`.
Their progress is saved immediately in the adjacent `progress.csv`. Copy the
entire `data/user` folder when moving the app. These files are ignored by Git
and excluded from Windows release archives; only the template is distributed.
In Import and export, each installed map has a **Manage** button. Its dialog
provides the map language, marker import/export, clear map data and map removal.
Language selection is disabled with an explanation when only one language exists.
Clearing removes saved markings and checklist answers, preserving the definition,
translations, language choice and favourite. Clearing and removal ask for confirmation.
Removal deletes the selected map and its own translations and saved data only.

Special-map pins and checklists never create atlas visits, pins, achievements,
journal entries, trips, photo-gallery content or other challenge progress.
The format is data only: no JavaScript, external resource loading, arbitrary
files, executable HTML or application commands are supported.

## Optional map downloads

Publish map JSON files as separate GitHub release attachments, alongside the
application ZIP. Give each map its own filename and download link. Users download
only the maps they want, then import them in **Settings → Import and export →
Special maps**. Do not place optional maps inside the Windows application ZIP.
The application never downloads or installs special maps automatically.

Imported maps in `data/user/special-maps` remain private and ignored by Git.
Share only the definition JSON, not `progress.csv`, `card.json` or a user's folder.

## Map languages

Each translated map is a complete JSON file with the same map `id` and an optional
`"language": {"code": "en", "name": "English"}` field (`pl` / `Polski`, etc.).
The first imported version becomes the base. Import other language versions through
**Settings → Import and export → Special maps**, just like any map.
They are added to the existing map, rather than replacing it or creating cards.
Map language is selected only in **Settings → Import and export → Manage**.
The selector is enabled when two or more versions exist.
Its choice is remembered for that map and does not change the application language.
Maps without `language` remain compatible and are labelled **Original**.

Translate names, descriptions, source citations and checklist labels. Keep all view,
marker, pin and requirement IDs, positions, view bounds and types, marker colours and
symbols, view assignments, detail defaults and required-check counts identical.
A translation with changed locations or rules is rejected. Updating the base map
retains progress for matching IDs; translations with outdated structure are hidden
until updated. Store translations in `languages/<code>.json` beside `map.json`.

## Saved markings and backups

Found status and checklist answers are saved automatically after every change in
that map's `progress.csv`. All languages share this file. Maps have no completion score, completion status
or percentage counter. The **Manage → Export markers** button downloads a JSON backup for this map, including its ID and all
saved checklist answers. **Manage → Import markers** restores a backup after confirmation,
replacing only this map's progress. Import the map definition first. A backup for
a different map, unknown points or invalid checklist answers is rejected before
any existing progress is changed. Map definitions and translations contain no
personal markings and can be shared separately from progress backups.

In **Settings → Data → Data and progress**, **Remove all special maps** appears
only when maps are installed and removes their definitions, translations and
markings after confirmation. The separate **Remove all custom languages** action
removes imported interface languages, keeping built-in English and Polish.
