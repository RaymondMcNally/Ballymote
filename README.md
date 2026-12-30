# Ballymote · Comm[unity] Spaces: Bridging the Void

Static website for ARCT06004 Architecture Design Studio 1, Project 2 (ATU Sligo, Department of Architecture), 2026/27.
A home, a community outreach space and a farmers market on the REG-1 regeneration site, Abbey Terrace / Teeling Street, Ballymote, Co. Sligo.
Built from the Gleniff Mill site (same code for contours, sun, model kit, Your model, projection and admin), with Ballymote data and buildings.

## Publish on GitHub Pages
1. Create a repository (e.g. `Ballymote-Site`) and upload the contents of this folder to the root.
2. Settings → Pages → Deploy from branch → `main` / root.
3. The site appears at `https://<user>.github.io/<repo>/`. Admin: `admin.html` (not linked from the student pages).

To test locally: `python3 -m http.server 8000` in this folder, then http://localhost:8000.

## Pages
- `index.html` — Start here: the five stages with dates, the Stage 2 tasks (A2 analysis, sequence of views, A3 dossier, group context model), what to analyse (SDGs 11 and 13), the dossier headings with sources, base underlays, SDGs, guides, reading.
- `stage1.html` — Stage 1: Dwelling (John Street, Sligo).
- `contours.html` — reading the ground: the town built in 1 m sheets with buildings, interval and datum (m OD), six Ballymote features, gradient and section tool (sections draw every building cut, to roof level), Teeling Street elevation from the data, water, cut and fill, quiz.
- `contour-game.html` — Plan to section; stage 4 uses the Ballymote ground (`js/contour-game-data.js`).
- `sun.html` — sun and shadow with the buildings (roof levels from the lidar), hours of sun, aspect, 3D sun path with the town, Markree weather data, rainfall chart and wind rose tool, street microclimate.
- `kit.html` — the group context model: contour layers cut on a tile grid, plus the buildings as laser-cut stacked blocks, hand-made blocks from printed templates, or footprints only. Each building stands on the layer under its lowest corner; every layer above has a hole for it (0.3 mm clearance) and its footprint and number are engraved on the layer it stands on. Downloads: laser sheets ZIP (ground and block sheets, schedule CSV), assembly guide PDF (with "Who builds what: one tile each" and the building schedule), building templates PDF, schedule CSV, contour DXF. 3D assembly guide with the blocks.
- `model.html` — Your model: any square, at 1:100 to 1:1000, as laser layers (with building blocks or engraved footprints), waffle, relief, 3D print, mould, CNC or hand-cut card; plan PDF with numbered footprints.
- `precedents.html` (Stage 3), `concept.html` (Stage 4: concept and site strategy, parti sheet maker over Ballymote, intent helper), `design.html` (Stage 5: programme, schedule of accommodation, submission, sustainability, models, portfolio).
- `advanced.html` — About the data (`lidar.html`), Projection (`project.html`, georeferenced in ITM so GIS layers land in place), and planned scan pages (`splat.html`, `sections.html`: placeholders until the town is scanned).
- `admin.html` + `access.json` — staff switches. Stage 3, 4 and 5 pages open on their dates (from) or when switched on; the splat and sections pages are off until a scan exists. Storage keys are `ballymote-*`, so this site and the Gleniff site don't share staff settings on the same github.io address.

## Data
- `data/site.json` — site pack: 0.4 m grid of the ground (m OD), features (REG-1 boundary, roads, named buildings), ITM origin.
- `data/dem.json` — 1 m grid for the plan pages; `data/buildings.json` — 125 buildings: footprint, number, use, lowest and mean ground, roof level, height, estimated flag; roads; the site outline.
- `img/hillshade.png`, `downloads/base/*.pdf` (1:200 A2, 1:500 A1, 1:1000 A3 underlays).
- Model area: 300 × 200 m, south-west corner ITM 566012 E, 815622 N.
- Ground: OPW 2011 lidar, 2 m DTM (Irish Public Sector Data, CC BY 4.0). Buildings: © OpenStreetMap contributors (ODbL), heights from the lidar (DSM − DTM). From the As Water Arrives town data (SligoTown_Site_Models, `data/towns/ballymote`).
- Rebuild: `python3 tools/make_ballymote.py <path to data/towns/ballymote>` then `python3 tools/make_base_ballymote.py`.
- The REG-1 outline is traced from the Stage 2 brief's aerial photograph (about 1,070 m²; brief 1,103 m²). Buildings that stood on it in 2011 are left out.

## Dates
Provisional: the 2025/26 programme moved to the same weekdays in 2027. Edit them in `index.html` (stages strip and hero), each stage page's hero, `window.STAGE2` in `concept.html`, the day buttons in `sun.html`, and the `from` dates in `access.json` (or on the admin page).
