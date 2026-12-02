# Third-party notices

Original UI code is covered by the root MIT LICENSE. The following retain their
separate licenses and notices:

| Component | License | Notice / source |
| --- | --- | --- |
| Three.js r187 | MIT | [Vendor license](dist/vendor/LICENSE), [provenance](dist/vendor/README.md) |
| Spark 2.4.0 | MIT | [Vendor license](dist/vendor/SPARK-LICENSE), [provenance](dist/vendor/SPARK-README.md) |
| fzstd 0.1.1 | MIT | Full license in [vendored source](dist/vendor/scan-reader/vendor/fzstd.js) |
| Pumpkin! by Mavrick Hansen | CC BY 4.0 | [Asset notice](dist/assets/pumpkin-license.txt), [original](https://superspl.at/scene/2bc92c71) |
| OpenStreetMap geometry | ODbL | [Copyright and attribution](https://www.openstreetmap.org/copyright) |

The Pumpkin delivery files are a lossless compressed packaging of the original
capture. The viewer may transform, voxelize and apply optical effects to it.
Its data license is independent of the UI code license.

OpenStreetMap-derived outlines occur in the map/sample-site fixtures and the
online map requests. Keep the visible OpenStreetMap attribution when reusing
those datasets. Placeholder telemetry, cases and topology are synthetic demos.

The Noritake display names identify visual references, not an endorsement or
an electrical compatibility guarantee. The pixel font is generated from this
project's glyph artwork.

## OMNI SaaS workspace (`dist/omni/`)

| Component | License | Notice / source |
| --- | --- | --- |
| d3-geo 3.1.1 | ISC | [License](dist/omni/saas/vendor/d3-geo-3.1.1-LICENSE.txt), unmodified npm UMD build |
| d3-array 3.2.4 (includes InternMap 2.0.3) | ISC | [License](dist/omni/saas/vendor/d3-array-3.2.4-LICENSE.txt), [InternMap](dist/omni/saas/vendor/internmap-2.0.3-LICENSE.txt) |
| world-atlas 2.0.2 / Natural Earth 4.1.0 (110m) | ISC / public domain | [License](dist/omni/saas/vendor/world-atlas-2.0.2-LICENSE.txt), [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/) |
| topojson-client 3.1.0 (preparation only, not loaded) | ISC | [License](dist/omni/saas/vendor/topojson-client-3.1.0-LICENSE.txt) |

The World site view fetches OpenStreetMap buildings (ODbL) at runtime and shows the OSM attribution.
`dist/omni/saas/assets/world-110m.json` was generated from world-atlas `land-110m.json`
and `countries-110m.json`. Saved World locations and routes are demo data.
