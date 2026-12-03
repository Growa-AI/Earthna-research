# Growa CityView | Qatar Urban Green Intelligence

> **Product app (this repo):** Next.js CityView on Supabase **growagov** — see [`docs/APP.md`](docs/APP.md) and [`docs/PRODUCTIZATION.md`](docs/PRODUCTIZATION.md).  
> Run: `cp .env.example .env.local && npm install && npm run dev` (set `DEMO_MODE=true` for local UI without membership).  
> V18 HTML reference: [`prototype/Growa-CityView-V18.html`](prototype/Growa-CityView-V18.html).

**Version 18 — National GIS inventory, environmental intelligence and persistent 3D building outlines**  
**Status:** Interactive technical prototype / proof of concept *(product shell now in Next.js)*  
**Geographic scope:** State of Qatar, with detailed exploration of metropolitan Doha  
**Interface:** English · Desktop, tablet and smartphone

Growa CityView is a browser-based geospatial intelligence workspace designed to explore Qatar's urban green infrastructure, agricultural land, vegetation, surface temperatures and ecological indicators in a common interactive 2D/3D environment.

It combines the original Esri 3D city scene with official Qatar Centre for Geographic Information Systems (CGIS) services, satellite imagery services and Growa's client-side analytical and visualization methods. Users can discover official spatial records, fly to individual fields and parks, inspect their attributes, explore environmental layers, compare selected time windows and import project-specific research outputs.

The prototype supports the proposed Earthna urban green-space research workflow. It is not an assertion that the research contract has been completed, that every national feature has been surveyed, or that a third-party product named CityView has been integrated. Acceptance of Growa's viewer as an equivalent solution must be confirmed with the client.

## Contents

- [Quick start](#quick-start)
- [What is implemented](#what-is-implemented)
- [Using the application](#using-the-application)
- [National spatial inventory](#national-spatial-inventory)
- [Layer catalogue](#layer-catalogue)
- [Data sources and geographic coverage](#data-sources-and-geographic-coverage)
- [Scientific methodology](#scientific-methodology)
- [3D rendering and cartography](#3d-rendering-and-cartography)
- [Architecture](#architecture)
- [Configuration and performance](#configuration-and-performance)
- [Import and export](#import-and-export)
- [Validation, limitations and production readiness](#validation-limitations-and-production-readiness)
- [Troubleshooting](#troubleshooting)
- [Development roadmap](#development-roadmap)
- [Release history](#release-history)
- [Licensing and attribution](#licensing-and-attribution)

## Quick start

### Requirements

- The file `Growa-CityView-V18-Persistent-Edges.html`.
- A current browser with JavaScript, WebGL2 and hardware acceleration enabled. Chrome or Edge is recommended for initial desktop testing; other compatible browsers may work.
- An internet connection to the ArcGIS SDK CDN, the Esri imagery and scene services, and the relevant Qatar CGIS endpoints.
- An authorized Esri API key or organizational sign-in where required by the selected services.

No npm installation, Python environment, database, build step or local backend is required for this standalone prototype. The page is not an offline GIS database: its live data and basemap are obtained from external services at runtime.

### Run locally

1. Save the V18 HTML file on your computer.
2. Open the file in your browser.
3. The initial camera opens in an oblique 3D view of West Bay, Doha. The analytical scope remains national by default.
4. Wait for the Esri scene and the selected official green-space layers to load. Consult the source-status messages if a service is unavailable.
5. Open **National inventory** to search fields, parks and other official features, or select an environmental layer from **Layers**.

If your browser restricts local-file requests, serve the directory over HTTP instead. Python is optional and is used here only as a static file server:

```bash
python -m http.server 8000 --bind 127.0.0.1
```

Open:

```text
http://127.0.0.1:8000/Growa-CityView-V18-Persistent-Edges.html
```

For a hosted demonstration, publish the HTML on an HTTPS static host. Test the external services from the intended deployment origin; authentication, CORS rules and service availability may differ from a local browser session. Do not embed unrestricted production credentials in a public HTML file.

## What is implemented

| Capability | Implementation in V18 | Status |
|---|---|---|
| 3D city viewer | Esri WebScene and ArcGIS SceneView | Live service dependent |
| Default West Bay view | Oblique camera, 55° tilt, 15° heading, 1,800 m camera altitude | Implemented |
| National GIS inventory | Official feature IDs, searchable paginated records, geometry retrieval, fly-to | Live service dependent |
| Official map layers | 18 CGIS modes for vegetation, land use, planning and boundaries | Live service dependent |
| Satellite observations | NDVI, NDMI, land cover and green screening | Live preview, not validated research |
| Thermal analysis | Landsat surface-temperature preview, local Gi* and UTFVI | Exploratory |
| Historical explorer | Selectable years and seasonal date windows | Subject to source coverage |
| Thematic 3D surfaces | Geographic raster projected onto terrain, roofs and visible facades | Experimental, with fallback paths |
| Persistent black building edges | Native Esri edges and GPU depth-based fallback, including the original city view | Implemented; live verification required |
| Road and park linework | Native Esri vector basemap styling | Live service dependent |
| Visual super-resolution | Mask-normalized cubic B-spline reconstruction, up to 8× display scale | Implemented for numeric rasters |
| High-contrast color scales | Dedicated saturated spectral and thermal palettes | Implemented |
| Scientific polygon attributes | Seven modes for imported project GeoJSON | Requires validated input |
| National boundary mask | Union of available official municipality and zone polygons | Live service dependent |
| Export | Analysis metadata JSON and authorized per-source GeoJSON | Implemented, subject to rights and limits |
| Responsive interface | Desktop panels, mobile sheets, touch controls, adaptive rendering profiles | Implemented |
| Growa identity | Original SVG wordmark, official palette and DM Sans styling | Implemented |

The application does not contain a predownloaded national cadastre, a complete 1 m vegetation map, a validated ten-year thermal archive, or a production cloud processing system. It requests live records and imagery and computes selected preview metrics in the browser.

## Using the application

### Workspace navigation

The interface is organized around the 3D map and five workspace sections:

| Section | Purpose |
|---|---|
| **Layers** | Search and select thematic modes by category. The catalogue groups official GIS, satellite and vegetation, thermal analysis, planning and research outputs. |
| **Bounds** | Select official reference overlays, such as municipal and district boundaries, cadastral parcels, parks, vegetation and green zones. |
| **Time** | Select the year and season, then apply the time window to the active satellite layer. |
| **Display** | Configure opacity, surface projection, building edges, ground linework, interpolation and device performance. |
| **Data** | Access data sources, project GeoJSON import and available export controls. |

The details panel presents the active layer, its legend, available summary statistics, source information, scientific notes and selected feature information. Source status is displayed explicitly; unavailable data must not be interpreted as a zero-valued environmental observation.

### Map navigation

- Select **Original 3D city** to remove thematic coloring while retaining the city model and enabled black edges.
- Switch between **Top view** and **3D view** using the map toolbar.
- Select a predefined location: West Bay, Doha metro, Corniche, Aspire Park, Education City, Lusail, Al Wakrah, Al Rayyan, Al Shahaniya, Al Khor, Al Thakhira, Al Shamal, Dukhan, Mesaieed, Umm Salal or all Qatar.
- Switch between the Doha and Qatar analytical scopes independently of the camera location. Changing the scope also moves the camera to the corresponding overview.
- Click the map or an identifiable building to inspect available values and intersecting official records.
- Use the native Esri zoom, compass and navigation controls, docked away from the Growa toolbar.

On mobile, the map occupies the main workspace and the layers and details panels open on demand. Landscape orientation and adaptive GPU budgets are supported. Very large or complex scenes may still be limited by the device and browser.

## National spatial inventory

The inventory queries official services rather than extracting only the features visible in the current map viewport. It can therefore search national records while the camera is located in West Bay.

### Inventory categories

| Source collection | Interpretation |
|---|---|
| Named parks and reserves | Official landmark points; a point is not a parcel boundary. |
| Farms and plant nurseries | Official agricultural land-use parcels. |
| Cultivated fields | Mapped cultivated-area polygons, feature code `TGARCLAR`. |
| Mapped park polygons | Official cartographic park outlines. |
| Lawns, gardens and other vegetation | Mapped vegetation classes, potentially including scrub and rockery. |
| Mangroves | Mapped mangrove polygons. |
| Playgrounds and playing fields | Recreational surfaces, which may be artificial or bare. |
| Designated park parcels | Land-use designation, distinct from the mapped physical footprint. |
| Protected land-use areas | Official conservation-related designation. |
| Other agricultural and green parcels | Remaining land-use category 19 features, including facilities. |
| Other open-space parcels | Remaining recreation land-use features. |
| Sports facility parcels | Land-use category 16. |
| Planned green and conservation zones | Urban planning designations. |
| Other landscape features | Landscape polygons, including non-green surfaces. |

### Search and fly-to workflow

1. Open **National inventory** from the map toolbar or layers panel.
2. Search by available name or source record ID, or choose a category and municipality.
3. Review the returned source counts and paginated results (40 records per page).
4. Select a result. The application retrieves the corresponding official geometry in WGS84 and displays its available attributes.
5. The map flies to the polygon extent with an oblique camera, highlights its perimeter, and closes the inventory dialog. For point-only records, it flies to the official point instead.

Named records use available source names. Unnamed features are identified by their classification and source ID. A named park point may be matched to a uniquely intersecting official park polygon; where no unambiguous match exists, the original point is retained. The inventory can switch to Qatar scope when the selected feature lies outside the Doha study rectangle.

### Important data distinctions

- A cadastral parcel is a legal/spatial unit, not a measurement of vegetation.
- A mapped cultivated field is different from an agricultural holding or a land-use-designated farm.
- A park boundary may include paths, structures, lakes and bare ground.
- Planned green zones do not demonstrate the presence of existing vegetation.
- Named points, park polygons, vegetation polygons and land-use parcels may describe the same physical site. Counts from different sources must not be added to obtain a deduplicated national total.
- Returned records depend on source completeness, permissions, schemas, transfer limits and service availability. The prototype reports available source counts; it does not guarantee a complete census of every private garden, field or public green space in Qatar.

## Layer catalogue

V18 contains **33 primary modes**: 18 official CGIS modes, seven satellite/thermal modes, seven imported research modes and the original 3D city view. Additional official reference overlays can be enabled independently. The primary modes are alternatives, not 33 simultaneously active analytical rasters.

### Official Qatar GIS (18 modes)

| Mode ID | Description |
|---|---|
| `gov_green` | Combined official park, vegetation and mangrove inventory |
| `gov_parks` | Mapped parks |
| `gov_vegetation` | Mapped vegetation |
| `gov_mangrove` | Mangroves |
| `gov_playing` | Playgrounds and playing fields |
| `gov_landscape` | Landscape features |
| `gov_designated` | Designated parks and protected areas |
| `gov_recreation` | Open space and recreation land use |
| `gov_agriculture` | Agricultural and green land use |
| `gov_farms` | Farms and plant nurseries |
| `gov_sports` | Sports facilities |
| `gov_zoninggreen` | Planned greenbelts and conservation zones |
| `gov_landuse` | General land-use classes |
| `gov_zoning` | Urban planning zones |
| `gov_cadastre` | Approved cadastral parcel outlines |
| `gov_municipality` | Municipality boundaries |
| `gov_district` | District boundaries |
| `gov_zone` | Administrative zones |

### Satellite and thermal modes (7)

| Mode ID | Indicator | Output |
|---|---|---|
| `landcover` | Annual land cover | Discrete land-cover classes and approximate areas |
| `green` | Green vegetation screening | Trees, crops, flooded vegetation and separately displayed rangeland |
| `ndvi` | Normalized Difference Vegetation Index | Continuous vegetation-vigor preview |
| `ndmi` | Normalized Difference Moisture Index | Continuous spectral moisture proxy, or provider RGB fallback |
| `heat` | Land Surface Temperature (LST) | Surface-temperature preview in °C |
| `hotspot` | Local Getis-Ord Gi* | Exploratory spatial z-score-like statistic |
| `utfvi` | Urban Thermal Field Variance Index | Relative surface thermal contrast |

### Imported project research modes (7)

| Mode ID | Required GeoJSON property | Interpretation |
|---|---|---|
| `inventory` | `typology` | Validated green-space classification |
| `vegetation` | `vegetation_type` | Vegetation physiognomy / structural type |
| `canopy` | `canopy_pct` | Percentage canopy coverage |
| `water` | `water_signature` | Seasonal vegetation and water-use behavior |
| `biomass` | `biomass_proxy` | Relative biomass/carbon proxy, display range 0–100 |
| `cooling` | `cooling_delta_c` | Cooling difference in °C against a defined reference |
| `connectivity` | `dpc_pct` | Contribution to ecological connectivity |

These modes visualize supplied attributes. They do not automatically generate the corresponding validated research results. The original scene mode is `city`.

## Data sources and geographic coverage

### Basemap and city model

| Resource | Reference |
|---|---|
| ArcGIS Maps SDK for JavaScript | [Version 4.34 CDN](https://js.arcgis.com/4.34/) |
| Original 3D WebScene | [789e93843c704ba3a1fa7a84d59bc5c7](https://www.arcgis.com/home/item.html?id=789e93843c704ba3a1fa7a84d59bc5c7) |
| World Topographic Map vector basemap | [7dc6cea0b1764a1f9af2e679f642f0f5](https://www.arcgis.com/home/item.html?id=7dc6cea0b1764a1f9af2e679f642f0f5) |
| Optional authorized 3D model | User-supplied ArcGIS scene/layer URL or WebScene item ID |

The original 3D geometry is retained. The official CGIS city model may be configured if access is granted; it is not bundled with V18. The national analytical footprint does not certify complete national 3D building coverage.

### Official Qatar GIS services

Base URL: `https://services.gisqatar.org.qa/server/rest/services/Vector/`

| Service or layer path | Data |
|---|---|
| [Qatar_StreetMap_Hybrid_E/MapServer/19](https://services.gisqatar.org.qa/server/rest/services/Vector/Qatar_StreetMap_Hybrid_E/MapServer/19) | Vegetation and cultivated areas |
| [Qatar_StreetMap_Hybrid_E/MapServer/20](https://services.gisqatar.org.qa/server/rest/services/Vector/Qatar_StreetMap_Hybrid_E/MapServer/20) | Mangroves |
| [Qatar_StreetMap_Hybrid_E/MapServer/21](https://services.gisqatar.org.qa/server/rest/services/Vector/Qatar_StreetMap_Hybrid_E/MapServer/21) | Parks and recreational polygons |
| [Qatar_StreetMap_Hybrid_E/MapServer/23](https://services.gisqatar.org.qa/server/rest/services/Vector/Qatar_StreetMap_Hybrid_E/MapServer/23) | Landscape features |
| [Qatar_StreetMap_Hybrid_E/MapServer/29](https://services.gisqatar.org.qa/server/rest/services/Vector/Qatar_StreetMap_Hybrid_E/MapServer/29) | Named landmark records; selected subcategories |
| [General_Landuse_WGS84/MapServer/0](https://services.gisqatar.org.qa/server/rest/services/Vector/General_Landuse_WGS84/MapServer/0) | General land use and subcategories |
| [ZoningE/MapServer/0](https://services.gisqatar.org.qa/server/rest/services/Vector/ZoningE/MapServer/0) | Planning zones |
| [CadastrePlots/MapServer/0](https://services.gisqatar.org.qa/server/rest/services/Vector/CadastrePlots/MapServer/0) | Cadastral boundaries |
| [MunicipalityE/MapServer/0](https://services.gisqatar.org.qa/server/rest/services/Vector/MunicipalityE/MapServer/0) | Municipalities |
| [Zone_CadastrePlots_Qars/MapServer/0](https://services.gisqatar.org.qa/server/rest/services/Vector/Zone_CadastrePlots_Qars/MapServer/0) | Districts |
| [Zone_CadastrePlots_Qars/MapServer/2](https://services.gisqatar.org.qa/server/rest/services/Vector/Zone_CadastrePlots_Qars/MapServer/2) | Administrative zones |

Key source filters used by the application:

| Field | Filter or value | Meaning |
|---|---|---|
| `GFCODE` | `TGARCLAR` | Cultivated areas |
| `GFCODE` | `TGARPARK` | Parks |
| `GFCODE` | `TGARPLGD`, `TGARPLFD` | Playgrounds / playing fields |
| `LANDUSE` | `15` | Open space and recreation |
| `SUB_LANDUSE` | `1501`, `1502`, `1503` | Park, park with underground parking, protected area |
| `LANDUSE` | `16` | Sports facilities |
| `LANDUSE` | `19` | Agricultural and green areas |
| `SUB_LANDUSE` | `1901`, `1902` | Farm, plant nursery |
| `ZONING` | `OSR`, `OSRS`, `GB`, `EC`, `S` | Recreation, greenbelt, conservation and sports zones |
| `SUBCATEGORY` | `42`, `43`, `45` | Selected named park/reserve landmark records |

Useful supplementary references: [CGIS parks portal](https://www.gisqatar.org.qa/parks/) and [Qatar Open Data](https://www.data.gov.qa/). These are references, not an additional local data archive or a guarantee that their latest records are accessible through the application.

### Satellite services

| Dataset | Configured service | Role |
|---|---|---|
| Sentinel-2 multispectral imagery | [Sentinel2/ImageServer](https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer) | 2026 spectral previews, subject to coverage |
| Landsat multispectral imagery | [Landsat/MS/ImageServer](https://landsat.arcgis.com/arcgis/rest/services/Landsat/MS/ImageServer) | Historical spectral previews and thermal observations |
| Sentinel-2 10 m annual land cover | [Sentinel2_10m_LandCover/ImageServer](https://ic.imagery1.arcgis.com/arcgis/rest/services/Sentinel2_10m_LandCover/ImageServer) | Classification, vegetation screening and land mask |

The prototype uses ArcGIS imagery services directly. Google Earth Engine, independently processed raw satellite archives, Azure workers, a Python analytics backend and PostGIS are potential production components, **not runtime dependencies already implemented in this HTML file**.

### Study areas and coordinate systems

| Scope | WGS84 request envelope (west, south, east, north) | Interpretation |
|---|---|---|
| Doha | `51.35, 25.12, 51.68, 25.50` | Preliminary metropolitan rectangle, not an approved official research boundary |
| Qatar | `50.64, 24.35, 52.55, 26.65` | National request envelope including neighboring waters and potentially other countries before masking |

For national satellite data, the application attempts to retrieve and rasterize the union of available municipality and administrative-zone polygons. If neither boundary source is available, the application normally stops the national calculation. A user-controlled **Allow unmasked rectangle preview** override is available for explicitly exploratory viewing. Such output is not a national statistic. A partial mask and uncertain offshore coverage are identified in the status information.

Raster processing and texture registration use Web Mercator (`EPSG:3857`). Inventory geometry requests and GeoJSON import/export use geographic WGS84 coordinates (`EPSG:4326`), ordered longitude, latitude. The national administrative mask and the land-cover mask perform different tasks: one restricts geographic scope and the other screens water and invalid/non-land classes.

## Scientific methodology

### Temporal selection and raster retrieval

The time selector covers 2017–2026. Three date windows are supported:

| Selection | Acquisition dates |
|---|---|
| Summer | 1 June to 1 September, exclusive |
| Winter | 1 January to 1 March, exclusive |
| Annual | 1 January of the selected year to 1 January of the following year, exclusive |

Historical spectral requests use Landsat; spectral requests for 2026 use Sentinel-2. Thermal requests use Landsat. Annual land-cover requests use the selected year, capped at 2025. Changing the year does not change the acquisition date of the current 3D scene or the current official GIS layers.

The source imagery is selected and mosaicked using acquisition-date and scene-level cloud-cover metadata (up to 25% cloud cover). The prototype requests numeric single-band pixels through the ArcGIS imagery layer, checks the returned dimensions and geographic extent, applies the source validity mask, rejects implausible values and clips national rasters to the available official boundary. Numeric spectral values outside approximately −1 to +1 and surface temperatures outside −25 to 90 °C are rejected.

The date-window mosaic is not a pixel-level cloud-masked seasonal median or a harmonized decadal climatology. The current land-cover guide cannot independently guarantee that every historical thermal or optical pixel is cloud-free.

### Sampling resolution

| Numeric or categorical request | Doha target | Qatar target |
|---|---:|---:|
| Land cover and land guide | 10 m | 70 m |
| NDVI | 10 m | 120 m |
| NDMI | 20 m | 120 m |
| Land surface temperature | 100 m | 200 m |

These are requested nominal sampling distances, not certified effective spatial resolutions. The browser limits source requests to approximately 1,900 pixels on the longest dimension and may therefore use a coarser preview grid. The interface reports the resulting approximate sampling distance. Sensor resolution, mosaic quality, acquisition dates and preview resolution are separate concepts.

### Vegetation and moisture indices

**NDVI** is a normalized spectral indicator of green vegetation vigor:

```text
NDVI = (NIR - Red) / (NIR + Red)
```

The prototype requests the provider's `NDVI Raw` raster function. High values usually indicate active green vegetation; low values can correspond to bare land, built surfaces, sparse vegetation or other materials. NDVI is not a direct measurement of plant health, canopy height, leaf area or irrigation demand.

**NDMI** is a normalized near-infrared and shortwave-infrared moisture indicator:

```text
NDMI = (NIR - SWIR1) / (NIR + SWIR1)
```

The numeric NDMI request uses the provider's band-arithmetic function. If numeric NDMI cannot be obtained, a clearly identified provider-colorized RGB layer may be displayed instead. No numeric NDMI values or statistical distribution are inferred from the RGB fallback. NDMI is not a direct measurement of soil water content, irrigation volume or building moisture.

### Annual land cover and green-area screening

The prototype uses the provider's annual land-cover classification and retains its discrete categories:

| Code | Class |
|---:|---|
| 1 | Water |
| 2 | Trees |
| 4 | Flooded vegetation |
| 5 | Crops |
| 7 | Built area |
| 8 | Bare ground |
| 9 | Snow / ice |
| 10 | Clouds |
| 11 | Rangeland |

The green-screening view includes trees, crops, flooded vegetation and rangeland. Its strict vegetation-class fraction excludes rangeland, which is displayed and reported separately. Water, clouds and snow/ice are excluded from the classified land denominator. Area estimates use approximate latitude-dependent Web Mercator area correction.

```text
Green fraction (%) = 100 × (tree area + crop area + flooded vegetation area)
                     / valid classified land area
```

This is a screening estimate at the available grid scale, not a legal cadastral area calculation or a 1 m vegetation segmentation result. Do not add these areas to official park or farm parcel areas: the spatial concepts overlap.

### Land Surface Temperature (LST)

The thermal mode uses the Landsat imagery service's `Band 10 Surface Temperature in Celsius` function. Thermal values represent land-surface temperature estimates at the source's observation scale, not air temperature, indoor temperature, mean radiant temperature or a direct measurement of building facades.

The Landsat thermal sensor's effective spatial detail is not increased by resampling its output. Small parks, individual trees, narrow medians and roof materials can be mixed within a thermal pixel. A fine display texture does not resolve this limitation.

### Exploratory local Getis-Ord Gi*

The application calculates a local statistic from the masked thermal raster using a 3 × 3 neighborhood, including the center pixel. Valid neighboring cells are given equal weights; cells with fewer than five valid observations are excluded.

For global valid-pixel count `N`, mean `mu`, population standard deviation `sigma`, local valid-cell count `k` and local sum `sum_local`:

```text
Gi* = (sum_local - mu × k) / (sigma × sqrt((N × k - k²) / (N - 1)))
```

This implementation is an exploratory spatial contrast calculation. It does not provide p-values, significance classes, a calibrated neighborhood distance or multiple-comparison correction. National and Doha results can differ because the source grid and reference population differ. Do not label the output as statistically significant hot/cold spots without additional validation.

### Urban Thermal Field Variance Index (UTFVI)

The prototype computes UTFVI from valid masked LST observations, using Kelvin for the denominator:

```text
Ts_K = Ts_C + 273.15
UTFVI = (Ts_K - mean_Ts_K) / Ts_K
```

Positive values indicate a surface warmer than the selected valid-land mean; negative values indicate a cooler surface. The reference mean depends on the study area and time window. The index is a relative surface-temperature indicator, not a calibrated human thermal-stress or comfort index such as UTCI or PET.

### Project-specific ecological and agronomic indicators

The research import modes support the following outputs once they have been generated and validated outside the current HTML prototype:

- Green-space polygon inventory and morphology, including linear connectors, wide green axes and networked green spaces.
- Vegetation physiognomy, canopy coverage and documented vegetation classification.
- Water-use signatures based on seasonal spectral behavior and other corroborating data.
- Relative above-ground biomass and carbon proxies, without implying tonnes of biomass or carbon.
- Cooling deltas against documented, comparable reference surfaces.
- Ecological connectivity and per-polygon dPC attributes. MESH and patch-density calculations are not implemented in V18 and must be supplied by a separate analytical workflow.

The application is therefore a visualization and exploratory-analysis foundation, not a complete automated urban ecology research pipeline.

## 3D rendering and cartography

### Original Esri geometry

Growa CityView loads the configured Esri WebScene and retains its existing 3D objects, terrain and supported textures. It does not replace the city with generated extruded boxes. An explicitly selected `topo-3d` alternative and an authorized custom scene/layer URL are available in map settings.

### Native 2D vector linework

The World Topographic Map vector style is adapted to emphasize roads, paths, parks, water boundaries and other supported urban features with black linework. Only one native 2D basemap is used when this style is active. The original 3D model layers are preserved. There is no second OpenStreetMap basemap superimposed on Esri.

Ground linework can be enabled or disabled, adjusted in width and reduced to major features. The renderer preserves dark cartographic strokes during thematic coloring. These map features are not equivalent to a certified survey; their source accuracy and acquisition dates may differ from the 3D model.

### Persistent building outlines (V18)

The black edges are independent of the selected environmental raster and are enabled by default. The application first attempts to add native solid 3D edge symbols to compatible object renderers while preserving their original materials. Where the scene cannot be completely styled through compatible native object renderers, an experimental GPU pass can emphasize visible depth discontinuities and surface-orientation changes.

The edge control remains available in the original city view, with thematic layers active and during navigation. The default building edge width is 1 pixel; the user can select a width up to 3 pixels or disable the effect. Native renderer compatibility, scene content and GPU support determine actual coverage. Edges emphasize visible geometry; they do not represent legal building boundaries or a separate building-footprint survey.

### Environmental raster projection

The default thematic surface mode is **3D surface · preserve shading**. The application uses the Esri SDK's experimental `RenderNode` and depth buffer to reconstruct visible surface positions, convert them into the registered raster coordinate space, and sample a georeferenced texture at the corresponding horizontal position.

The same display texture is used for the ground and supported visible 3D surfaces. The original geometric model is preserved. No-data areas are left uncolored. This is a contextual environmental visualization: a facade and roof may inherit the same horizontal-location value, even though their actual physical conditions differ.

| Rendering mode | Behavior |
|---|---|
| **3D surface · preserve shading** | Applies thematic color while retaining shading and geometric context. |
| **3D surface · full thematic color** | Emphasizes the thematic color over the original surface appearance. |
| **Native ground · registration reference** | Uses the native ArcGIS georeferenced ground layer for comparison. |
| **Surface sampling · compatibility** | Uses SDK surface intersections as an alternate display path when the GPU method is unavailable. |
| **Object renderer · fallback** | Uses queryable 3D object IDs and sampled or precomputed environmental values. |

The streamed-object fallback samples a building's horizontal mesh extent center or, for NDVI, its surrounding neighborhood. It processes only compatible, currently streamed objects within a device-dependent limit (up to 4,000 per layer in the high-quality profile). A compatible authorized SceneLayer with precomputed numeric fields can instead be styled across that layer, without the streamed-object query limit. This does not certify that the source contains every building.

### Geographic registration

The GPU path uses explicit Web Mercator texture extents, camera-local coordinates and depth-based perspective reconstruction. A registration audit compares reconstructed positions with native Esri surface coordinates at sampled screen locations. If the audit detects a failure, the GPU projection is disabled in favor of a fallback or native reference display. An insufficient or unavailable audit is reported as unverified rather than treated as a success.

Use **Native ground · registration reference** to isolate alignment problems. Registration verifies display-coordinate consistency, not the positional accuracy of the source imagery or the completeness of the scene.

### Visual super-resolution

Continuous numeric rasters use separable, mask-normalized cubic B-spline reconstruction on a finer display grid. The process includes a land-cover guide to reduce interpolation into water and preserves invalid source-data regions. Texture sampling is continuous rather than nearest-neighbor in the smoothed modes. Categorical classes are kept discrete; provider RGB fallback can be visually interpolated but cannot recover original numeric values.

| Display quality | Description |
|---|---|
| Native grid | Original preview pixels |
| Adaptive SR ×4 | Finer interpolated display texture, subject to device limits |
| Ultra SR ×8 | Maximum configured visual reconstruction, subject to device limits |

The worker-based reconstruction has a local fallback when workers are unavailable. The highest device profile caps display textures at 4,096 pixels per side and 12 million pixels. These are visual reconstruction techniques, **not trained AI super-resolution models and not new high-resolution measurements**. Source numeric values and analytic statistics remain separate from the display texture.

### High-contrast scales (V17)

The renderer uses dedicated, more saturated color palettes for numeric environmental layers:

| Indicator | Display scale | Color direction |
|---|---|---|
| LST | 15–65 °C | Deep blue → cyan → yellow → orange → dark red |
| NDVI | −0.2–0.8 | Brown → yellow → light green → dark green |
| NDMI | −0.6–0.6 | Brown → cream → turquoise → deep blue |
| Local Gi* | −3–3 | Blue → light neutral → orange → red |
| UTFVI | −0.04–0.04 | Blue → light neutral → orange → dark red |

Values beyond these fixed display bounds are saturated at the corresponding end of the color ramp, rather than removed from the underlying numeric statistics. Categorical maps and provider-colorized NDMI have their own styling. The application also contains a per-indicator nonlinear contrast function; however, the current `palette()` descriptors do not pass their `kind` to that function through all rendering paths. The palettes themselves are enhanced, but nonlinear contrast and consistent color-to-legend mapping should be reviewed before production release. This README documents the current behavior rather than claiming that adaptive contrast is fully operational.

## Architecture

V18 is a self-contained HTML document with embedded CSS and JavaScript. External dependencies are loaded at runtime. It has no separate API server or persistent database.

```mermaid
flowchart TD
    A[Esri WebScene and vector basemap] --> B[ArcGIS SceneView]
    C[Official CGIS feature services] --> D[National inventory and GIS reference layers]
    E[Sentinel and Landsat imagery services] --> F[Numeric raster retrieval and geographic masks]
    F --> G[Browser analytics: statistics, Gi*, UTFVI]
    G --> H[Visual reconstruction and color mapping]
    I[Validated WGS84 project GeoJSON] --> J[Project attribute rendering]
    H --> K[Native ground layer and 3D surface projection]
    J --> B
    J --> K
    K --> B
    D --> B
    B --> L[Growa interactive workspace]
    D --> M[Authorized GeoJSON export]
    G --> N[Analysis metadata JSON]
```

### Main code responsibilities

| Identifier in the HTML | Responsibility |
|---|---|
| `services`, `boxes`, `cameras` | External imagery services, study envelopes and camera presets |
| `GOVCAT`, `govModes`, `GOV` | Official layer configuration, source state and national GIS functions |
| `modes`, `S` | Primary mode definitions and current application state |
| `sdk()`, `connect()` | Load SDK modules, configure scene and establish the interactive map |
| `fetchNationalPolygons()`, `nationalMask()`, `clipNational()` | Official national-boundary masking |
| `rasterSpec()`, `fetchRaster()`, `landMask()` | Date-window imagery requests, numeric pixel validation and masking |
| `stats()`, `derive()`, `lcAreaStats()` | Exploratory statistics, thermal indices and classified area estimates |
| `palette()`, `makeRamp()`, `reconstructRaster()`, `reconstructAsync()` | Color mapping and display-only raster reconstruction |
| `setupProjection()`, `activateProjection()`, `setProjection()` | Surface projection and rendering mode selection |
| `projectionFrame()` | Camera-local geographic projection calculations |
| `applyNativeBuildingEdges()` | Persistent native building edge styling |
| `geoRenderer()`, `showProject()` | Imported research-polygon visualization |
| `INV_DEFS`, `INV`, `invLoadIndex()`, `invGetGeometry()`, `invFly()` | National search, paginated inventory and geometry-based navigation |
| `applyMode()` | Load and display the selected primary mode |
| `displayBudget()`, `syncResponsive()` | Adaptive device performance and responsive interface |

The code uses request revisions, timeouts and cancellation checks to reduce stale updates when changing layers or scenes. Imagery results and boundary masks are cached in memory with bounded cache sizes. These mechanisms do not replace production monitoring or automated regression testing.

### Growa brand integration

The interface uses the original Growa SVG wordmark, DM Sans when available, and the official brand colors:

| Token | Hex |
|---|---|
| Ink | `#111E13` |
| Sage | `#6C8952` |
| Cream | `#EEF4C9` |
| White | `#FFFFFF` |

The design is adapted from the Growa Qatar Gov repository's brand components, color tokens and navigation conventions. Interface brand colors are distinct from scientific map palettes. The HTML remains standalone; it has not been merged into the Growa Qatar Gov Next.js application.

## Configuration and performance

### Map settings

Open the settings dialog to configure the authorized data sources:

| Setting | Default or behavior |
|---|---|
| WebScene item ID | `789e93843c704ba3a1fa7a84d59bc5c7` |
| Authorized SceneServer / layer URL | Optional HTTPS URL; adds a user-supplied authorized layer |
| Esri API key | Empty; optional, kept in the active page session |
| Alternative basemap/scene | Off; explicitly enables the Esri `topo-3d` alternative |
| Full-layer thermal field | Optional numeric field on a compatible SceneLayer |
| Full-layer NDVI / NDMI field | Optional numeric fields on a compatible SceneLayer |
| Full-layer local Gi* / UTFVI field | Optional numeric fields on a compatible SceneLayer |

Field-name templates can contain `YEAR` and `SEASON`; the selected values replace those tokens. For example, `lst_YEAR_SEASON` would resolve to `lst_2026_summer`. This is an illustrative naming convention, not an existing field in the supplied scene. Field names must match an authorized dataset and must use the same measurement semantics, source and date window as the corresponding ground layer.

### Device performance profiles

| Profile | Texture side limit | Texture pixel limit | Surface sampling budget | Streamed IDs per object layer |
|---|---:|---:|---:|---:|
| Battery saver | 2,048 | 3.4 million | 4,800 | 1,200 |
| Balanced | 3,072 | 6.5 million | 9,000 | 2,500 |
| High quality | 4,096 | 12 million | 17,000 | 4,000 |

Auto mode selects a profile using device characteristics and viewport/input information. These limits are upper budgets, not guaranteed actual output sizes or frame rates. The mobile profile reduces rendering workload and display reconstruction, not the requested analytical input resolution. The active scene's rendering quality and feature streaming may still vary by device.

Other display settings include thematic opacity (default 78%), original 3D object visibility, thematic projection, automatic refresh of sampled building colors, building outline width (default 1 px), ground edge width (default 1.4 px), and cartographic detail.

## Import and export

### Import validated research GeoJSON

Choose **Data → Import validated GeoJSON** and select a nonempty WGS84 GeoJSON `FeatureCollection` containing only `Polygon` or `MultiPolygon` geometries. Use longitude/latitude coordinate order. Property names are case-sensitive for the configured research modes.

A polygon does not need every attribute. Missing properties remain unclassified. The application does not independently verify the scientific provenance, coordinate accuracy or validity of every supplied polygon; those checks are the responsibility of the data producer.

| Property | Expected value |
|---|---|
| `name` | Optional feature name |
| `typology` | String, e.g. `linear_connector`, `wide_green_axis`, `networked_green` |
| `vegetation_type` | Documented string category |
| `canopy_pct` | Numeric percentage, normally 0–100 |
| `water_signature` | Documented string category |
| `biomass_proxy` | Numeric relative indicator within the configured 0–100 display range |
| `cooling_delta_c` | Numeric cooling difference in °C, configured display range −5 to 10 |
| `dpc_pct` | Numeric connectivity contribution percentage, normally 0–100 |

A minimal illustrative input structure is shown below. Its coordinates and attributes are fabricated solely to demonstrate the schema; they are not survey observations or a real park boundary.

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": {
        "name": "Illustrative test polygon",
        "typology": "networked_green",
        "vegetation_type": "mixed_vegetation",
        "canopy_pct": 35,
        "water_signature": "persistent_green",
        "biomass_proxy": 48,
        "cooling_delta_c": 2.5,
        "dpc_pct": 1.2
      },
      "geometry": {
        "type": "Polygon",
        "coordinates": [[[51.50, 25.29], [51.501, 25.29], [51.501, 25.291], [51.50, 25.291], [51.50, 25.29]]]
      }
    }
  ]
}
```

### Export analysis metadata

The JSON analysis export records the selected scene, scope, time window, source specification, available numerical statistics, raster dimensions and extent, approximate sampling distance, boundary-mask status, display reconstruction parameters, cartographic state, official source references and available building-association metadata.

The export is labeled `EXPLORATORY_NOT_VALIDATED`. It is metadata, not a downloadable GeoTIFF, a validated research report or a complete national raster archive. Source satellite imagery is not redistributed by this export.

### Export official geometries

Select an official GIS mode and its individual source, confirm that you have permission to export/reuse the data, and use the GeoJSON export control. The application requests the source record IDs, then retrieves WGS84 geometries in batches of 200. The browser export safety limit is 12,000 records per source request; larger datasets require an authorized external batch GIS workflow.

The export is per source and preserves source overlaps. It is not a deduplicated national inventory. A successful public REST request does not itself grant commercial reuse, bulk-export or redistribution rights.

## Validation, limitations and production readiness

### Current release boundaries

| Area | What must still be verified |
|---|---|
| Live ArcGIS scene | Item accessibility, actual Doha/Qatar 3D coverage, materials, native building edges and GPU compatibility |
| Official CGIS services | Source availability, schema, count completeness, spatial accuracy, update dates and export rights |
| Geographic registration | Live alignment of the native scene, ground layer and 3D thematic projection at multiple camera positions |
| Satellite archive | Sufficient historical scenes, actual acquisition dates, sensor harmonization, cloud masks and valid-area coverage |
| National boundary | Completeness of available administrative geometries, including islands and coastal areas |
| Green-space inventory | Licensed VHR data, complete 1 m inventory, reconciliation with official records and independent accuracy assessment |
| Environmental research | Scientifically calibrated vegetation, moisture, thermal and ecological methods and documented uncertainty |
| Mobile deployment | Real-device GPU stability, memory use and frame rate on supported phones and tablets |
| Data governance | Commercial data rights, authorized credentials, retention policy and client access controls |
| Tender acceptance | Approved definition of CityView, study area, acceptance criteria, delivery schedule and required support period |

Previous release iterations used local syntax checks, simulated service responses and responsive-layout checks. This README was prepared by inspecting the V18 source, not by running a new end-to-end live-service acceptance test. It does not certify that any external service or specific 3D scene currently works from every network, or that the prototype passes scientific validation.

### Suggested acceptance checks

Before presenting or deploying the prototype:

1. Open the page in the target browser and verify that the initial camera is West Bay in 3D while the national scope is selected.
2. Select the original city mode and confirm that black building edges remain visible without any environmental map.
3. Activate and deactivate thematic maps; verify that building and ground linework remain legible and that switching modes restores the appropriate appearance.
4. Compare numeric map placement in native ground mode and the 3D surface mode at known shoreline, road and building locations. Repeat after zooming and rotating.
5. Check the source status, date window, valid-cell coverage and actual preview sampling distance for each numeric raster.
6. Select records from each inventory category, including outside Doha. Verify source IDs, names, geometry extent, highlight and fly-to destination against official GIS records.
7. Test source failures, unavailable credentials, missing attributes, empty imagery windows and partial national boundaries. Verify that no fabricated data are substituted.
8. Import a known test GeoJSON and verify attributes, coordinate order, classification and missing-value behavior. Test authorized source export and metadata JSON export.
9. Exercise both portrait and landscape layouts on real mobile devices, including the native control placement and memory limits.
10. Obtain approval of the scientific methodology, licensing and contractual deliverables before treating results as operational or research-grade.

### Relationship to the Earthna research workflow

| Proposed research component | Current V18 coverage | Further production work |
|---|---|---|
| National exploratory land-use, vegetation and thermal screening | Interactive source-based previews | Validated national statistics, temporal composites and documented processing |
| Doha green-space inventory and typology | Official polygons and inventory browser; imported research attributes | Licensed high-resolution imagery, 1 m inventory, typology rules, deduplication and field/independent validation |
| Per-polygon characterization | Attribute visualization for supplied canopy, vegetation, moisture and biomass proxies | Generate and validate metrics for the full inventory |
| Ecological connectivity and fragmentation | Import and display of `dpc_pct` | Calculate dPC, effective mesh size and patch density under approved ecological assumptions |
| Urban heat island and historical change | Date-window LST, exploratory Gi* and UTFVI; imported cooling deltas | Validated decadal stack, district analysis, top-200 polygon analysis and uncertainty estimates |
| Web viewer and dashboards | Functional standalone prototype | Confirm equivalence to CityView, authorized hosting, secured tenant, testing and agreed support |
| Scientific methodology and report | On-screen methodology notes and metadata exports | Formal reproducible methodology, completed research results and final report |

This table describes the intended project relationship; it is not a contractual compliance certification. The final scope, deadlines and deliverables must be taken from the approved procurement documents and subsequent written clarifications.

## Troubleshooting

| Symptom | Action |
|---|---|
| Scene remains unavailable | Check internet access, the SDK CDN, WebScene item access and credentials. Verify the item in the original ArcGIS viewer. Reconnect using an authorized scene if necessary. |
| The viewer fails on a mobile device | Enable hardware acceleration where supported, close other GPU-intensive tabs, choose Battery saver and use a supported WebGL2 browser. |
| A government inventory is empty | Check per-source coverage and errors, clear restrictive search filters, retry the query and confirm that the official service accepts the configured schema and permissions. Empty results do not establish absence of green spaces. |
| A park has no name | Some polygon records are unnamed. Use the classification and source ID; the named-landmark collection is a separate source. |
| A named park flies to a point | An unambiguous corresponding polygon may not have been returned. The application retains the official point instead of inventing a boundary. |
| National imagery fails to load | Check the official boundary services and raster access. Use the unmasked rectangle override only for explicitly labeled exploratory viewing, not national reporting. |
| A historical window has no valid pixels | Try another year or season and inspect the source status. Do not interpret a missing acquisition as zero vegetation or temperature. |
| Buildings remain uncolored | Check thematic projection and original 3D building visibility. Try compatibility mode or an authorized queryable SceneLayer; use native ground mode to confirm the raster itself is registered. |
| Black edges are missing | Enable the building outline control. Check whether the original layer supports native edges or whether GPU fallback is available. |
| Environmental maps appear displaced | Run the registration check and compare native ground mode against the thematic 3D mode. Report the source layer, location, camera tilt, time window and audit status. Do not apply a global coordinate offset as a substitute for fixing registration. |
| Maps appear pixelated | Select Adaptive SR ×4 or Ultra SR ×8 where the device permits it. Remember that smoothing cannot recover physically unresolved detail. |
| NDMI shows colors but no numbers | The provider RGB fallback is active. Numeric measurements and statistics are unavailable for that request. |
| An imported layer is empty or unclassified | Check GeoJSON geometry types, WGS84 longitude/latitude order, exact property names, numeric value types and configured display ranges. |
| GeoJSON export is blocked | Confirm authorization, select a connected source, and reduce the export scope or use an approved batch workflow for more than 12,000 records. |

## Development roadmap

The recommended production architecture separates the analytical pipeline from the web renderer. The following are future work, not features already implemented in V18:

- Obtain authorized access to the original Esri/CGIS 3D models and licensed high-resolution orthophotos or satellite imagery. Audit resolution, dates and coverage against the approved study area.
- Build a versioned, deduplicated spatial inventory, separating functional green-space boundaries, legal parcels, actual vegetation patches and planned green areas.
- Implement reproducible server-side Earth observation pipelines, including cloud/shadow masking, sensor harmonization, seasonal composites, quality metrics and provenance. Python, Google Earth Engine and Azure workers are possible components.
- Produce a validated 1 m vegetation inventory using licensed VHR input, appropriate GeoAI models and independent local validation. Preserve the distinction between measured data and interpolated display detail.
- Calculate ecological connectivity, fragmentation, canopy, water-use, biomass and per-polygon cooling metrics. Introduce quality flags and uncertainty for small or unresolved polygons.
- Precompute building-level contextual attributes in an authorized spatial join; publish compatible SceneLayers or other licensed, queryable 3D services.
- Move stable datasets into a geospatial data infrastructure, such as PostGIS, cloud object storage, raster tile services and documented APIs. Separate source assets from derived products.
- Integrate the standalone viewer into the existing Growa Next.js platform, with authenticated client workspaces, role-based access, operational monitoring and approved hosting.
- Correct and test nonlinear color mapping and legend consistency across native, GPU and object-renderer paths; add live geographic-registration and mobile regression tests.
- Deliver the approved scientific methodology, research report, data package and client access period in accordance with the final contract.

## Release history

| Version | Main change |
|---|---|
| V1–V3 | Initial viewer, city-wide environmental previews and object-based building coloring |
| V4 | Experimental depth-based thematic surface projection |
| V5 | Black 3D building edges |
| V6 | Continuous raster reconstruction and display-only super-resolution |
| V7–V9 | Evolution of ground linework; V9 replaces duplicate cartography with native Esri vector styling |
| V10–V11 | Mobile workspace, device profiles and geographic registration audit |
| V12 | Growa brand integration |
| V13 | National official GIS modes and administrative raster masking |
| V14 | Searchable national inventory, source counts, paginated results, fly-to and reorganized workspace |
| V15 | Initial oblique West Bay camera |
| V16 | Native control positioning and overlap prevention |
| V17 | Higher-contrast environmental palettes |
| V18 | Persistent black building outlines, including original city mode |

Release entries describe design changes carried forward to V18. They do not constitute separate live-service acceptance certificates.

## Licensing and attribution

Growa CityView uses third-party geographic data, SDKs and services. Their respective licenses, terms of use, attribution requirements and commercial restrictions remain applicable.

- ArcGIS Maps SDK for JavaScript, WebScene, vector basemap and imagery services: Esri and their applicable data providers.
- Official Qatar GIS geometries and classifications: Qatar CGIS / relevant government authorities.
- Satellite imagery and derived products: applicable Sentinel, Landsat and land-cover data providers, including ESA/Copernicus, USGS/NASA, Impact Observatory, Microsoft and Esri as relevant to the selected service.
- Growa identity: Growa brand assets and design conventions.

Keep required service attributions visible. Confirm permissions for commercial display, processing, derived products, caching, bulk access, hosting and redistribution before tender delivery. The page does not establish ownership of third-party data. No open-source license is asserted for the Growa prototype by this README.

### Technical references

- [ArcGIS Maps SDK for JavaScript](https://developers.arcgis.com/javascript/latest/)
- [ArcGIS SceneView](https://developers.arcgis.com/javascript/latest/api-reference/esri-views-SceneView.html)
- [ArcGIS ImageryLayer](https://developers.arcgis.com/javascript/latest/api-reference/esri-layers-ImageryLayer.html)
- [ArcGIS FeatureLayer](https://developers.arcgis.com/javascript/latest/api-reference/esri-layers-FeatureLayer.html)
- [ArcGIS SceneLayer](https://developers.arcgis.com/javascript/latest/api-reference/esri-layers-SceneLayer.html)
- [ArcGIS pricing and service access](https://developers.arcgis.com/pricing/)
- [Qatar CGIS REST services](https://services.gisqatar.org.qa/server/rest/services/Vector/)
- [Growa Qatar Gov design reference](https://github.com/GiuBlockchainDEV/v0-growa-qatar-gov) (private repository; authorized access required)

---

**Growa CityView V18** — A national geospatial intelligence prototype for interactive exploration of Qatar's urban and agricultural environments. Scientific accuracy, source provenance and authorized data use take precedence over visual detail.
