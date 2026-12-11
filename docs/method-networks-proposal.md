# Method activity networks — proposal

Phase 1, item 3. **Nothing here is built yet.** Mark it up and send it back.

All seven construction methods currently resolve to `RC_RESIDENTIAL` and differ
only by a `structureDurationFactor` multiplier. Measured on the reference
project (12 houses, 1,560 m², 2 storeys, 1 crew):

| Method | Total | `ST1` structure | `EN1` envelope | `PL1` plaster |
|---|---|---|---|---|
| `PRECAST_CONCRETE` | 452 wd | 1,792 m² @ `PRECAST_ERECT` | **1,792 m² @ `PRECAST_ERECT`** | 6,004 m² = 101 d |
| `AAC_PANELS` | 500 wd | 437 m³ @ `CONCRETE_SLAB` | 1,792 m² @ `AAC_PANEL` | 6,004 m² = 101 d |
| `MODULAR` | 404 wd | 437 m³ @ `CONCRETE_SLAB` | **1,792 m² @ `MASONRY_BLOCK`** | 6,004 m² = 101 d |

Three defects these networks have to fix:

1. **Precast measures the same panels twice** — `ST1` and `EN1` are both
   `PRECAST_ERECT` over the identical 1,792 m². The frame and the envelope are
   the same elements.
2. **Modular lays blockwork by hand** — 72 days of `MASONRY_BLOCK` on a
   building whose walls arrive finished from a factory.
3. **101 days of wet plaster in every method** — identical whether the walls
   are AAC panels taking a 3 mm skim or factory-finished module interiors that
   need no plastering at all.

---

## Shared spine

Unchanged in all three: `D1`–`D4`, `M_DESIGN`, `P1`, `P2`, `M_PERMITS`, `S1`,
`E1`, `F1`, `F2`, `F3`, `R1`, `W1`, `M_WATERTIGHT`, `EX1`, `IN1`, `IN2`, `CM1`,
`HO1`, `HO2`, `M_COMPLETE`.

---

## 1. `AAC_PANELS` — 40 activities (was 40)

The smallest change: still a conventional site sequence, but dry-built walls
and a skim instead of render.

| Code | Name | Driver | Predecessors |
|---|---|---|---|
| `PR1` | **AAC Panel Supply & Delivery** *(was Structural Steel / Rebar)* | 28 calendar days | `M_DESIGN` |
| `ST1` | **Load-bearing Wall Panel Erection** *(was Superstructure)* | `WALL_PANELS` ÷ `AAC_PANEL` (80 m²/d) | `F1`, `PR1` |
| `ST3` | **Floor Panel Placement & Ring Beam** *(new)* | `FLOOR_PANELS` ÷ `AAC_FLOOR_PANEL` | `ST1` |
| `ST2` | **Roof Panel Placement** *(was Roof Slab)* | `ROOF_AREA` ÷ `AAC_FLOOR_PANEL` | `ST3` |
| `EN1` | ~~External Blockwork~~ | **removed** | — |
| `FA1` | **Thin-coat External Render** | `EXTERNAL_WALLS` ÷ `FACADE` | `ST2` |
| `PL1` | **Thin-coat Skim & Joint Filling** *(was Internal Plastering)* | `INTERNAL_WALLS` ÷ `AAC_SKIM` | `PA1` |
| `MEP1` | MEP Rough-in | faster chasing in AAC | unchanged |

**Why `EN1` goes.** With load-bearing AAC the external walls *are* the
structure. Keeping both counts the same 1,792 m² as structure and again as
envelope.

**Cycle.** The only wet element is the in-situ ring beam at each floor.
Proposed **3 days per floor**, against the 7 currently assumed — panel erection
itself is dry and needs no cure.

**Expected effect.** `PL1` falls from 101 days to roughly 25–30; `ST1` becomes
rate-driven rather than cycle-driven.

---

## 2. `PRECAST_CONCRETE` — 43 activities (was 40)

The real story is off-site casting running parallel to site works, which the
current network cannot express at all.

| Code | Name | Driver | Predecessors |
|---|---|---|---|
| `PR1` | **Precast Shop Drawings & Approval** *(was Structural Steel / Rebar)* | 35 calendar days | `D2` |
| `PR1b` | **Mould Fabrication & First-Off Approval** *(new)* | 21 calendar days | `PR1` |
| `PR1c` | **Precast Element Casting (factory)** *(new)* | `FRAME_AREA` ÷ `PRECAST_CAST` | `PR1b` |
| `PR1d` | **Delivery Sequencing & Transport** *(new)* | SS with erection | `PR1c` SS |
| `ST1` | **Precast Frame Erection** *(was Superstructure)* | `FRAME_AREA` ÷ `PRECAST_ERECT` | `F1`, `PR1d` |
| `ST3` | **Jointing, Grouting & Structural Topping** *(new)* | `TOPPING_AREA` ÷ `PRECAST_TOPPING` | `ST1` |
| `ST2` | **Precast Roof Units & Topping** *(was Roof Slab)* | `ROOF_AREA` ÷ `PRECAST_ERECT` | `ST3` |
| `EN1` | ~~External Blockwork~~ | **removed** — see question 2 | — |
| `FA1` | **Panel Joint Sealing & Making Good** *(was External Render)* | `JOINT_LENGTH` ÷ `PRECAST_JOINT` | `ST2` |
| `PL1` | Internal Plastering | reduced — precast soffits need skim only | unchanged |

**`FRAME_AREA` is a new quantity, separate from `EXTERNAL_WALLS`.** That is
what stops the double count.

**Cycle.** The in-situ structural topping is the only curing element.
Proposed **4 days per floor** against RC's 10.

**Not modelled, and it matters: craneage.** Precast erection is governed by
crane hours and lift sequence, not by how many fixers are on site. Adding crews
will shorten `ST1` in this model when it would not on site. Flagging rather
than silently getting it wrong — a crane constraint is Phase 2 work.

---

## 3. `MODULAR` — 42 activities (was 40)

Two parallel streams. This is the method that changes the shape of the
programme, not just its numbers.

### Factory stream (new — runs alongside foundations)

| Code | Name | Driver | Predecessors |
|---|---|---|---|
| `MF1` | **Module Design Freeze & Shop Drawings** | 30 calendar days | `D2`, `D4` |
| `MF2` | **Factory Slot Booking** | 42 calendar days | `MF1` |
| `MF3` | **Module Manufacture** | `MODULE_COUNT` ÷ `MODULE_MANUFACTURE` | `MF2` |
| `MF4` | **Factory Fit-out (MEP, finishes, FF&E)** | `MODULE_COUNT` ÷ `MODULE_FITOUT` | `MF3` SS+5 |
| `MF5` | **Factory QA & Sign-off** | 10 calendar days | `MF4` |
| `MF6` | **Transport & Site Delivery** | SS with setting, just-in-time | `MF5` |

### Site stream

| Code | Name | Driver | Predecessors |
|---|---|---|---|
| `CORE1` | **Stair & Lift Cores (in-situ)** *(new)* | floors × RC cycle | `F1` |
| `ST1` | **Module Setting (craneage)** *(was Superstructure)* | `MODULE_COUNT` ÷ `MODULE_SET` | `F1`, `MF6`, `CORE1` |
| `ST3` | **Inter-Module Structural Connections** *(new)* | `MODULE_COUNT` ÷ `MODULE_CONNECT` | `ST1` |
| `ST4` | **Inter-Module Seals & Weatherproofing** *(new)* | `JOINT_LENGTH` ÷ `MODULE_SEAL` | `ST3` → `M_WATERTIGHT` |
| `ST2` | **Roof Cap & Parapet** *(was Roof Slab)* | `ROOF_AREA` ÷ `ROOFING` | `ST3` |
| `EN1` | ~~External Blockwork~~ | **removed** — clad in factory | — |
| `FA1` | **Facade Making Good at Module Junctions** | `JOINT_LENGTH` ÷ `PRECAST_JOINT` | `ST4` |
| `MEP1` | **Riser & Horizontal MEP Connections** *(was MEP Rough-in)* | between modules only | `ST3` |
| `FN3` | **Site Touch-up & Making Good** *(was Painting)* | small | `FN5` |

**Removed from site, absorbed into `MF4`:** `PA1` partitions, `PL1` plastering,
`SC1` screed, `FN1` tiling, `FN2` joinery & kitchens, `FN4` sanitaryware.

**`CORE1` is the point most modular programmes get wrong.** The cores are
normally in-situ reinforced concrete, and modular does not remove their curing
cycle. On a real job the cores, not the modules, are frequently the critical
path. Making `ST1` wait on `CORE1` is deliberate.

**The critical path should move into the factory.** That is the honest answer
for modular and the thing the engine cannot currently express.

---

## New rates needed — all would be `ASSUMPTION – to be validated`

| Code | Unit | Proposed | Confidence |
|---|---|---|---|
| `AAC_FLOOR_PANEL` | m²/day | 120 | low |
| `AAC_SKIM` | m²/day | 200 | low |
| `PRECAST_CAST` | m²/day | 150 | **none — factory capacity, not a site rate** |
| `PRECAST_TOPPING` | m²/day | 250 | low |
| `PRECAST_JOINT` | m/day | 80 | low |
| `MODULE_MANUFACTURE` | modules/day | 2 | **none — entirely factory-dependent** |
| `MODULE_FITOUT` | modules/day | 1.5 | none |
| `MODULE_SET` | modules/day | 6 | medium — crane-limited |
| `MODULE_CONNECT` | modules/day | 4 | low |
| `MODULE_SEAL` | m/day | 60 | low |

The factory rates are the weakest. A module factory's output is a commercial
fact about one supplier, not a construction norm — it probably belongs on the
project, not in a library.

## New quantities needed

- `WALL_PANELS`, `FLOOR_PANELS` — AAC, split from the current wall area
- `FRAME_AREA`, `TOPPING_AREA` — precast, separate from `EXTERNAL_WALLS`
- `JOINT_LENGTH` — perimeter × floors, for sealing
- `MODULE_COUNT` — see question 3

---

## Four questions before I write any of it

1. **`AAC_PANELS`: load-bearing panels, or AAC infill on an RC frame?**
   Today it pours a full concrete frame *and* an AAC envelope, which is the
   infill reading. The proposal above assumes load-bearing. If you build infill,
   `ST1` stays an RC frame and only `EN1` and `PL1` change.

2. **`PRECAST_CONCRETE`: architectural precast with a finished face, or
   structural-only with separate cladding?** The proposal assumes architectural
   and removes `EN1`. Structural-only means `EN1` stays as a real cladding
   activity and only the quantity changes.

3. **`MODULAR`: how should module count be derived?** Either the form asks for
   it directly, or it comes from GFA ÷ a typical module area. If the latter, I
   need that figure — 18 m² and 30 m² give very different answers.

4. **`MODULAR`: are the cores in-situ RC?** Assumed yes, which puts a curing
   cycle back on the critical path.
