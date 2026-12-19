# Per-area building overrides for `build_city.py`

Several area builders can work at the same time without editing shared files. Each area owns two files in
`public/models/city/`:

| File | What it holds |
|---|---|
| `override_<area>.json` | Per-building fixes (storeys, height, roof, colours, shopfront, ...), plus extra LOD0 cells |
| `famous_names_<area>.json` | Real venue names printed as sign **text** (same format as `famous_names.json`) |

Never edit another area's file, `rules.json` or `famous_names.json`. Overrides take effect only when the cells are
rebuilt with `blender/scripts/build_city.py` (see "Build" below).

## Format of `override_<area>.json`

```json
{
  "area": "ben_xe_lien_tinh",
  "buildings": [
    { "id": 463866449, "levels": 2, "height_m": 9.0, "roof": "ton", "roofCol": [0.52, 0.53, 0.54],
      "wallCol": "#E9E4D8", "shopfront": true, "signs": false, "balconies": false,
      "source": "<evidence file + section>", "confidence": "M" },
    { "id": "85151,168199,4", "exclude": true, "note": "replaced by a landmark model", "source": "<evidence>", "confidence": "H" },
    { "at": [929.7, 1663.3], "roof": "tile_profile", "levels": 3, "note": "inferred", "confidence": "L" }
  ],
  "lod0Cells": ["3_6"]
}
```

The values above only show the syntax. They are not survey data. The test files that were really used are in the
pipeline scratch folder, not here.

### Which footprint an entry targets (one of)

| Key | Meaning |
|---|---|
| `id` (number) | OSM way id of the footprint (`id` in `public/assets/geo/bld/c_<i>_<j>.json`), or the id of an inferred infill lot (`4000000xxx`, `public/assets/geo/infill.json`). `"w123"`, `"way/123"` and `"osm:123"` are accepted. |
| `id` or `key` (string `"x,z,n"`) | Footprint key for footprints without an id (MS ML outlines): `floor(p[0]*100+0.5),floor(p[1]*100+0.5),len(p)/2` of the record's raw `p` array. This is the same key that `road_trim.json` uses. |
| `at` `[x, z]` | Every footprint whose raw outline contains this point (game metres: x east, z south) |

Entries are matched against the raw records, before the road-edge trim and before plot subdivision. Plots cut from a
long row inherit the override of their row. The TCĐ hero zone (`rules.json` `hero`, built by `arch.js`) ignores
overrides. An entry without a usable `id`/`key`/`at` is logged and ignored.

### Fields (all optional)

| Field | Type / values | Effect in the build |
|---|---|---|
| `levels` | int ≥ 1 | Storeys (`floors`). Wins over every estimate (NĐQ zone types, hotel storeys, greenhouse). If `height_m` is not given, height = `levels × 3.3 + 0.6` m. The storey-height sanity rule (2.5–5.5 m) is skipped, so a tall hall with 1 level keeps its height. |
| `height_m` | metres | Wall height from the ground-floor level to the eave or roof slab (`h`, so `top = floor0 + h`). Without `levels`, storeys = `round(h / 3.3)`. |
| `minLevel` | int ≥ 0 | OSM `building:min_level`. The lowest N storeys are left out: the volume starts N × storey height above the ground floor, with no plinth and with a soffit slab under it. There is no street door or shopfront. `levels`/`height_m` count from the ground, as in OSM. The volume floats, so use it only for upper parts over a passage, overhangs, or bridges. |
| `foot` | absolute elevation, m | Bottom of the stone plinth / exposed lower storey (default: lowest ground under the footprint − 0.8). Clamped to ≤ `floor0`. |
| `floor0` | absolute elevation, m | Ground-floor level (default: highest ground under the footprint). |
| `roof` | `tile`, `ton` (= `metal`), `tile_profile`, `slate`, `film` | Pitched roof of that kind. `ton` gets corrugated sheet strips with rust and patches. `tile_profile` is tôn sóng ngói (pressed tile-profile sheet: stepped courses, painted colours). |
|  | `flat`, `flat_cap` (= `ton_cap`), `tile_cap` | Flat slab with parapet, tanks and stair hut. `flat` has no cap roof. `*_cap` adds a tôn or tile roof on steel posts over the terrace. |
| `pitched` | bool | Forces a pitched or a flat roof. An explicit `pitched` wins over `roof` (logged when they disagree). |
| `hip` | bool | Hipped (true) or gabled (false) main roof. |
| `roofCol` | colour | Main roof colour (pitched roof, cap roof, or slab top of a flat roof). Tôn still gets per-sheet rust variation on top. |
| `wallCol` | colour | Facade paint, used as given (no zone palette, no fading). Stains and weathering decals still apply. |
| `palette` | `core`, `sun`, `sea`, `rose`, `earth`, `villa`, `outer`, `pastel` | Pick the paint from that palette family (deterministic per building) when the exact colour is unknown. `wallCol` wins. |
| `style` | `0`/`tube`/`shophouse`/`nha_pho`, `1`/`villa`, `2`/`house`/`detached`, `3`/`greenhouse` | Building type. Sets the facade grammar: window sizes and bays, balconies, shutters, roof defaults. |
| `shopfront` | bool | Ground-floor shopfront on the front wall (roller shutter, interior, goods, awning, sign). `true` also works on villas and houses. |
| `shopOpen` | bool | `true` opens every shop bay of the building (no random closed roller shutter; by default 4 % of café/eatery/bar bays and 15 % of other shop bays are closed). Added 2026-12-15 for Khu Hòa Bình. |
| `balconies` | bool | `false` means no balconies. `true` means balconies on every upper floor of a tube house (style 0), or a first-floor centre balcony for the other styles. |
| `signs` | bool | `false` drops the generic fictional shop boards. Real names from `famous_names*.json` are not affected. |
| `exclude` | bool | Drops the footprint, for example because a landmark model replaces it. It still counts as a neighbour for party walls and is not road-trimmed. |
| `subdivide` | bool | `false` keeps a long row whole (no inferred 3.6–5.6 m plots). `true` has no effect beyond the default. |
| `note`, `source`, `confidence` | text | Used by nothing in the geometry. They are copied into the cell stats. When two files set them, the values are joined with ` | `. Give every fact a source and a confidence (H/M/L), or write "inferred". |

Colours: `[r, g, b]` with values 0..1 are linear multipliers in the same space as the `PASTEL` / `ROOF` tables in
`build_city.py`, and are used as given. A `"#rrggbb"` string or `[r, g, b]` with values 0..255 is treated as sRGB (for example
picked from a photo) and converted to linear.

Unknown fields, invalid values and bad `lod0Cells` entries are logged (`[city] override ...`) and ignored.

### Precedence

The build reads `rules.json` `override` first, then every `override_*.json` sorted by file name. For each field, a later
file wins. Each clash is logged:
`[city] override CONFLICT <id> <field>: a.json=2 -> b.json=3 (later file wins)`.
If two areas meet at a building, agree on who owns it instead of relying on the file order.

### `lod0Cells`

Full-detail LOD0 is normally built only for cells whose centre is within `--lod0r` (default 1250 m) of the origin.
Cells listed in any `lod0Cells` (`"i_j"`, the 250 m cell index, `i = floor(x/250)`, `j = floor(z/250)`) also get LOD0
when they are rebuilt with LOD 0 in `--lods` (the default is `0,1,2`).

The runtime (`src/buildings/cityModels.js`) loads only the LODs that `public/models/city/index.json` lists for a cell.
It then uses LOD0 when the camera is within 300 m of the cell centre. `build_city.py` now rewrites the index entry
of every cell it builds, setting it to the LOD files that exist in the output folder. It takes a lock file, so parallel builders
are safe, and it can be switched off with `--no-index`. A rebuilt `lod0Cells` cell therefore appears at LOD0 in the
game with no runtime change. This was tested on 2026-12-15: a scratch build of cell 3_6 was served to the game, and
cell 3_6 loaded at LOD0.

LOD0 is expensive. A dense cell is about 0.3–0.5 M triangles, about 8 MB, and takes 45–75 s to AO-bake. List only the cells
the player walks through.

## `famous_names_<area>.json`

This file uses the same format as `famous_names.json`:

```json
{ "places": [ { "id": "n1152317718", "name": "Bến xe liên tỉnh Đà Lạt", "x": 911.4, "z": 1739.1,
                "text": "BẾN XE LIÊN TỈNH ĐÀ LẠT", "bg": [0.1, 0.3, 0.6], "fg": [1, 1, 1], "src": "..." } ] }
```

The text goes on a board on the front wall of the footprint that contains the point, or of the nearest footprint within 6 m.
The rules are text only: no logos and no residents' personal data. `x`, `z` and `text` are required; `name` defaults to
`text`. If two files use the same `id`, the later file wins and the clash is logged.

## Build

```
blender -b --python-exit-code 1 -P blender/scripts/build_city.py -- --cells 3_6,3_7 --force --tag <area>
```

- Rebuild every cell that contains an overridden footprint. Also rebuild the 8 neighbouring cells if party walls change:
  a building's walls look at the 3×3 neighbourhood.
- `--tag <area>` makes the build write `manifest_<area>.json` and `road_trim_<area>.json`. Without it, every `--cells` run
  overwrites `manifest_cells.json`.
- The manifest has one entry per cell. `overrides` lists, for each overridden footprint, what was asked (`set`),
  what the build made of it (`got`: storeys, height, floor0, roof kind, colours, shop, balconies, ...), the source files,
  and note/source/confidence. `got` is `"excluded"` when the footprint was dropped. `lod0Forced: true` marks a
  `lod0Cells` cell outside the radius.
- Test builds should touch nothing in `public/`. Use `--override-dir <dir>`, or the environment variable `DALAT_OVERRIDE_DIR`.
  It reads `override_*.json` and `famous_names_*.json` from `<dir>` instead of `public/models/city`; the main
  `famous_names.json` is still read from `public/models/city`. Combine it with `--out <dir>`.

## Limits (runtime side, not handled here)

- `src/buildings/buildings.js` builds the player colliders from the raw geo footprints, so it does not read these
  files. An `exclude`d footprint keeps its invisible collider unless the landmark that replaces it also lists it. For a
  `build_landmarks.py` landmark, that means `exclude_ids` / `exclude_points` in its info JSON, which
  `heroLandmarks.js` reads at runtime through `public/models/landmarks/manifest.json`. A changed height does not
  change the collider.
- Footprint outlines cannot be changed here. To change one, use `exclude` plus a landmark model.
