# Calibration report — Buildora scheduling engine

**Engine files read:** `/Users/sandro/Projects/Buildora/src/engine/assumptions.ts`, `/Users/sandro/Projects/Buildora/src/engine/productivity.ts`, `/Users/sandro/Projects/Buildora/src/engine/weather.ts` (plus `constants.ts`, `activityRates.ts`, `durationCalculator.ts` for the assumption→code bindings).

**Scope note on verification.** 144 research items were verified across three blocks. Counting the verifiers' own per-item verdicts gives **137 CONFIRMED, 6 MISQUOTED, 1 UNVERIFIABLE, 0 FABRICATED**. The figure first written here - 131 CONFIRMED, 12 MISQUOTED - was the synthesising agent's recount and does not match the per-verdict record; the per-verdict count is authoritative and is what `src/engine/normative.ts` cites. Section 1 carries only CONFIRMED items and the MISQUOTED items where the corrected value is used and labelled. Everything struck out is in Section 2.

**Convention.** Figures I computed are marked **[DERIVED]** and are not published by any source. Where two sources disagree I print both.

---

## 1. What the evidence supports

### 1.1 Germany

| Parameter | Value | Scope | N/O | Source | Year |
|---|---|---|---|---|---|
| Permit→completion, new dwellings in residential buildings | 27 months | National mean. Permit issue → completion. **Excludes** design and permitting; **includes** post-permit idle time before start | Observed | Destatis PM Nr. 174, 22 May 2026 (PD26\_174\_31121) | 2025 |
| Same, trend series | 2020 = 20; 2022 = 22; 2023 = 24; 2024 = 26; 2025 = 27 months | As above. No 2021 figure published | Observed | PD26\_174; PD25\_183 (23 May 2025); PD23\_199 (23 May 2023) | 2020–25 |
| Permit→completion by building type | EFH 26, ZFH 30, MFH (3+ dwellings, excl. Wohnheime) 35 months; all residential 27 | **Thüringen only**, 660 buildings / 1,445 dwellings. Federal breakdown does not exist | Observed | Thür. Landesamt f. Statistik PM 131/2026 | 2025 |
| Same, prior year | EFH 24, ZFH 34, MFH 35; all 26 | Thüringen, 1,193 buildings / 2,595 dwellings | Observed | PM 131/2026 (same table) | 2024 |
| Prefab vs conventional | 2025: all 20 / 29; EFH 18 / 28; ZFH 31 / 30; MFH 38 / 35. 2024: all 21 / 28; EFH 20 / 26; ZFH 24 / 37; MFH 29 / 37 | Thüringen. Fertigteilbau vs konventionelle Bauart | Observed | PM 131/2026 | 2024–25 |
| Duration **distribution** (not mean) | EFH: <6 mo 3.3%; 6–12 mo 19.4%; 1–2 yr 33.7%; ≥2 yr 43.7%. MFH: ≤1 yr 4.8%; 1–2 yr 16.1%; >2 yr 79.0% | Thüringen 2025. Published bands: <6, 6–<12, 12–<18, 18–<24, 24–<30, 30–<36, ≥36 months. **The only duration distribution published for Germany** | Observed | PM 131/2026, body text (Wohnheime excluded) | 2025 |
| Bauüberhang, permitted-not-complete | 760,700 dwellings; 307,200 under construction; 158,600 of those rohbaufertig | 31.12.2025, all permitted dwellings incl. never-started and lapsed | Observed | PD26\_174 | 2025 |
| Same, prior year | 759,700; 330,000 under construction; 179,200 unter Dach. All-time high 928,500 (1995) | 31.12.2024 | Observed | PD25\_183 | 2024 |
| Overhang by stage **and building type** | Wohngebäude 591,301 dwellings / 235,994 not started / 195,955 rohbaufertig. 1 dwg 121,681/47,901/45,027. 2 dwg 51,652/19,438/20,160. 3+ dwg 397,978/161,185/123,456 | 31.12.2022, **new buildings only**. Fachserie 5 R.1, Tab. 5.2 (series discontinued after 2022) | Observed | Destatis Fachserie 5 Reihe 1, Art. 2050100227004 | 2022 |
| Overhang by stage, residential **and non-residential**, 5-yr panel | Wohngebäude (new) 2021–25: 15,266 / 14,877 / 12,945 / 10,915 / 10,240 buildings; not started 5,369 / 5,309 / 4,941 / 4,411 / 4,462. Nichtwohngebäude: 3,589 / 3,589 / 3,638 / 3,394 / 3,396; not started 1,535 / 1,499 / 1,538 / 1,444 / 1,505 | Hessen. Tabellen 2–3 additionally cross permit vintage × Bauzustand × Gebäudeart | Observed | Hess. Stat. Landesamt F II 3 - j/25 | 2021–25 |
| Permit processing, large city | 233 days receipt→permit; 67 days from completeness; 50 days to reach completeness; 64% of applications filed incomplete | Dortmund. Permitting only. Calendar days. City's own figures, no reference year stated | Observed | Stadt Dortmund newsroom, 7 Oct 2026 | 2026 |
| Permit processing, well-resourced city | 45 days simplified procedure; 75 days Sonderbauten; ~30 days heritage decision | Wiesbaden. Permitting only. **Not comparable with Dortmund — different clock start** | Observed | LH Wiesbaden PM "Schneller und digitaler: Serviceoffensive der Bauaufsicht zeigt Wirkung", 17 Mar 2026 | 2025 |
| Deemed-approval deadline | 3 weeks + 3 months, extendable once | **Bayern only**, residential buildings in the vereinfachtes Verfahren (Art. 59 BayBO) | Normative | Art. 68(2) BayBO; Art. 42a(2) BayVwVfG | 2026 |
| Cross-Länder deadline range | 1 month · 3 months · 3 mo + 2 wk · 3 mo + 3 wk · 3 + 2 mo · 10 wk + 1 mo. Genehmigungsfiktion row: 2 / 13 / 1 Länder | All 16 Länder, 1 Oct 2025. Values **must not** be bound to named Länder | Normative | DIHK Beschleunigungsmonitor Bauordnungen (summary row 33 \| 21 \| 42) | 2025 |
| Masonry labour, large-format clay element | 0.27 h/m² (0.02 + 0.25); 1.54 / 1.35 / 1.12 h/m³ at 17.5 / 20.0 / 24.0 cm. Gegliedert 0.32 h/m² | Planelement-T500, thin-bed, with Verlegehilfe. **Crew of 2.** Mauerarbeiten only; excludes transport to site and weather | Normative | ARH, Handbuch Arbeitsorganisation Bau, p.19 | 2010 |
| Masonry labour, hollow clay brick | 11.5 cm: 6 DF 0.37 h/m² (3.22 h/m³); 8 DF 0.35. 24 cm: 0.43–0.68. 30 cm: 0.44–0.80. 36.5–49 cm: 0.51–0.96 | Hochlochziegel, Normalbett, no Verlegehilfe. **Crew of 4** (3 Maurer + 1 Helfer/Kranfahrer) | Normative | ARH, pp.21–24 | 2010 |
| Masonry labour, hand-laid small format | DF 0.66 h/m² (5.74 h/m³); NF 0.62; 2 DF 0.53; 4 DF 0.49; 5 DF 0.44 | Kleinformate, mortared perpends, by hand. Crew of 4 | Normative | ARH, p.57 | 2010 |
| Crew size behind the ARH hours | 2 workers (Planelemente w/ Verlegehilfe); 4 (3 Maurer + 1 Helfer/Kranfahrer) for Hochloch- and Kleinformate. Pro-rata crane-driver hours **already inside** the stated hours | Applies to every ARH masonry table | Normative | ARH, pp.18, 20, 56 | 2010 |
| What an ARH hour contains | tt + tw = tg; + tv + ter = te. Measured by Multimoment at 1.0-minute interval, minimum one full shift | **Waiting, distribution and recovery allowances are already inside the h/unit.** Weather stoppages and transport to site are not | Normative | ARH, pp.9–10 | 2010 |
| Earlier ARH edition, cross-check | 0.30 h/m² volles; 0.36 gegliedertes | Planziegelelemente, 2-man crew with mini-crane | Normative | baulinks.de, quoting ARH / Inst. f. Zeitwirtschaft | 2004 |
| Fresh-concrete minimum at placing | Air +5 to −3 °C → concrete +5 °C (+10 °C if cement < 240 kg/m³ or LH cement). Air < −3 °C → +10 °C held ≥ 3 days | Placing and early protection only | Normative | VDZ Zement-Merkblatt B 21, Tafel 1 (citing DIN 1045-3:2012-03); same table in Heidelberg Materials NLT 16 | 2014 |
| Threshold at which German rules engage | "Niedrige Temperaturen … ≤ 5 °C" | DIN EN 13670:2011-03 + DIN 1045-3:2012-03 | Normative | VDZ B 21, Part A §1 | 2014 |
| Single freeze-through permitted | ≥ +10 °C at placing and for 3 further days, **or** 5 N/mm² proven | Young concrete | Normative | VDZ B 21; Heidelberg NLT 16 (attributing DIN 1045-3) | 2012–14 |
| Hot-weather maximum | Fresh concrete ≤ +30 °C in general. ZTV-W LB 215: 25 °C for massive members; ZTV-Ing: 25 °C for tunnels, at the point of delivery | Quoted requirement is reliable; **the "Abschnitt 2.8" clause number is not verified** | Normative | VDZ B 21, Part B §1 | 2014 |
| Minimum curing duration | Surface temp >25 °C: 1/2/2/3 d · 25–15 °C: 1/2/4/5 d · 15–10 °C: 2/4/7/10 d · 10–5 °C: **3/6/10/15 d** (columns = strength development r = fcm2/fcm28 at >0.50 / >0.30 / >0.15 / <0.15) | Concrete curing, exposure classes except X0, XC1, XM. Air temperature may be used instead of surface temperature | Normative | DIN 1045-3 Table 2 — **MISQUOTED, corrected:** the reproduced text is the archived 2001-07 lineage, not 2012-03; current edition is **DIN 1045-3:2023-08**. The 5–10 °C row (3/6/10/15) is independently confirmed for the current regime by VDZ B 21 Tafel 2 | 2001 text / 2014 corroboration |
| Curing extension in cold | Curing must be **extended by the time** the concrete surface stays below 5 °C | Direct schedule-extension rule: cold days are added to the critical path | Normative | DIN 1045-3 8.7.4(3) + Tab. 2 fn. b (same edition caveat); restated for current regime in VDZ B 21 Tafel 2 fn.1 | as above |
| Placing-rate constraints in winter | Skip placing ≥ 6 min/m³. Concrete cools 0.5–3 K per 15 min transport; up to 3 K per 100 m of pump line. Site waiting ≤ 15 min (a target, exceedable in hard-to-judge conditions) | Betonieren only | Normative / good practice | Heidelberg Materials NLT 16 (Nov 2012) | 2012 |
| Masonry in frost — the rule set | (1) frost → only with special protection e.g. enclosure; (2) no antifreeze admixtures; (3) no frozen materials; (4) protect fresh masonry; (5) no work on frozen masonry; (6) no de-icing salts; (7) remove frost-damaged masonry before building on. VOB/C ATV DIN 18330 §3.1.2: only by agreement with the client, with special measures | **Sets no numeric air-temperature limit.** A −6 °C mortar claim covers workability of the mortar only | Normative | KALKSANDSTEIN Merkblatt "Mauern im Winterhalbjahr", Dec 2021 (restating DIN EN 1996-2/NA) | 2021 |
| Waterproofing in cold | Processing and through-drying generally > +5 °C (some products +1 °C); curing up to four days during which component temperature must not fall below +5/+1 °C | Plastic-modified bitumen thick coatings | Trade press / good practice | Forum Verlag Herkert, 21 Dec 2016 | 2016 |
| Weather and time extension in contract | Ordinary seasonal weather expected at tender is **not** a hindrance (§6(2)2). Abnormal weather extends time under §6(2)1c. Extension = duration of hindrance **plus a surcharge for resuming work and for shift into an unfavourable season** (§6(4)). Either party may terminate after >3 months interruption (§6(7)) | VOB/B; edition not stated by the source, and 2012/2016/2019 differ | Normative | VOB/B §6 (dejure.org) | 2019 |
| Compensable weather stoppage | Schlechtwetterzeit = 1 December to 31 March. Loss must be exclusively weather-caused and cost ≥ 1 hour of the working day | **§101 SGB III contains no temperature, precipitation or wind threshold whatsoever** (verified: 0 hits) | Normative | § 101 SGB III | 2026 |

### 1.2 Kazakhstan

| Parameter | Value | Scope | N/O | Source | Year |
|---|---|---|---|---|---|
| **What the duration norm measures** | From the start of on-site preparatory works (`внутриплощадочные подготовительные работы`) to the commissioning date (`ввод в эксплуатацию`). Start date recorded by an act between client and contractor | **Excludes design, АПЗ, technical conditions, expertise and all permitting** | Normative | СН РК 1.03-01-2023, cl. 5.7 | 2023 |
| Normative duration, 9-storey residential, 4,000 m² | Large-block 5.5 (0.5/1/3/1); monolithic 6.5 (0.5/1/4/1); brick & small blocks 8 (1/1/4.5/1.5). At 7,000 m²: large-block 7 (0.5/1/4/1.5) | Months, split preparatory / below-ground / above-ground / finishing. Site works only | Normative | СП РК 1.03-102-2014\*, Табл. Б.5.1.1 row 7 | 2014 (brick row amd. 2018) |
| Normative duration, 5-storey, 7,000 m² | Large-block 7 (0.5/1/4.5/1); **volumetric-block 4.5 (1/1/2/0.5)**; monolithic 8 (1/1/5/1); brick 9 (1/1/5.5/1.5). 5,000 m² brick 7 (0.5/1/4/1.5), задел K = 11 26 42 58 73 88 100% | As above | Normative | Табл. Б.5.1.1 row 6 | 2014/2018 |
| Normative duration, 1–2 storey | 1-st 200 m²: large-block 3 (0.5/0.5/1.5/0.5); monolithic 4; brick 4; timber beam 4 / panel 3 / frame 3. 2-st 300 m²: large-block 4 (0.5/0.5/2/1); monolithic 5; brick 5.5; timber 5.5 / 3.5 / 4.5 | Months. Garden house threshold is 60 m² footprint (USSR used 50) | Normative | Табл. Б.5.1.1 rows 2–3 | 2014 |
| Normative duration, schools | 900 pupils / 51.4 thsd m³ → 20 months (prep 3). 1,200 / 56.1 → 21 (prep 3). **50 pupils / 9.4 → 7 (prep 1); 300 / 30.5 → 13 (prep 2)** | Capacity **and building volume**, not floor area | Normative | СП РК 1.03-102-2014\*, Табл. Б.5.4.1 item 5. The 50/300-pupil rows were wrongly listed as unobtainable; verification recovered them | 2014 |
| Normative duration, kindergartens | 25 places / 5.0 thsd m³ → 4 (prep 1); 50 / 6.4 → 5 (1); 90 / 8.2 → 6 (1); 140 / 9.8 → 6.5 (1); 240 / 13.7 → 7.5 (1); 280–320 / 16.5 → 9 (1.5) | As above. **Recovered in verification** — the research wrongly reported these cells unreadable | Normative | Табл. Б.5.4.1 item 1 | 2014 |
| Normative duration, offices | ≤50 staff / 7.2 thsd m³ → 8 (prep 1); ≤100 / 8.5 → 8 (1); 200 / 13.9 → 10 (1); 400 / 24.4 → 12 (1.5) | **Recovered in verification.** Durations are identical to the Soviet table; only the volumes per staff member were enlarged | Normative | Табл. Б.5.2.1 item 2 | 2014 |
| Boarding schools, dormitories, teaching blocks | Children's homes 146–150 places / 15 thsd m³ → 10 (1); 175–200 / 22 → 12 (2). Dormitories 50–80 / 3 → 4 (1); 120 / 4 → 5 (1); 160–200 / 5–6 → 6 (1); 280 / 10 → 8 (1.5). Teaching blocks 540–720 / 8 → 7 (1). School annexes 4 / 6 / 9 rooms → 4 / 4 / 5 (0.5) | Months (of which preparatory) | Normative | Табл. Б.5.4.1 items 6, 7, 8, 12 | 2014 |
| Shift-work coefficients | Baseline: main machines on **two shifts**, other works on **1.5 shifts** average. All work on two shifts → **×0.9**; three shifts → **×0.8** | Embedded in every tabulated duration | Normative | СН РК 1.03-01-2023, cl. 5.3 | 2023 |
| Site, terrain and seismic coefficients | Particularly complex/constrained site, dense urban fabric, heritage setting → **1.1**. Mountains ≥1,500 m → per ПОС, **max +30%**. Desert/semi-desert (July mean >27 °C, <300 mm/yr) → **1.1**. Seismicity ≥7 → **1.05** | 4.8–4.10 are *recommended*; **only 4.11 (seismic) is prescriptive**. Cl. 4.13: where several apply, **only one** may be taken into the calculation | Normative | СП РК 1.03-101-2013\*, cl. 4.8–4.13 | 2013 (amd. 2019) |
| Residential storey/settlement coefficients | Rural housing without farm outbuildings → **0.7**. Buildings **up to four storeys inclusive** in towns and urban settlements → **0.7**. Technological break between substructure completion and superstructure start: **≤3 months** (under phased development), and the two legs together must not exceed the normative duration | Modifies the tabulated site-works duration | Normative | СП РК 1.03-102-2014\*, cl. 9.1.2–9.1.5 | 2014 |
| Preparatory period as a share | "15–25% of the whole construction duration" | Applies to the **formula-derived** duration (cl. 12), not the tabulated rows. Formula is Тн = f(C), C in million tenge | Normative | СП РК 1.03-102-2014\*, cl. 12.1, 12.3 | 2014 |
| Задел (WIP) curve | Cumulative % of estimate cost by quarter (or month for residential and education): above the line capital investment, below the line construction-and-installation works. K = readiness, В = interim commissioning, З = K − В | Directly usable as an S-curve prior. Example, 900-pupil school: K = 3 4 5 7 10 12 14 17 19 22 23 27 30 34 35 41 43 49 52 58 … 100 | Normative | СН РК 1.03-01-2023, cl. 5.5–5.6; Part II tables | 2023 |
| Current norm identity | **СН РК 1.03-01-2023** (Part I, industrial), approved by Order No. 5-НҚ of 6 Nov 2023, in force from that date, replacing СН РК 1.03-01-2016. **СН РК 1.03-02-2014** (Part II, non-industrial: housing, schools, offices) in force from 2015-07-01 | Part II is the governing document for housing. No 2023 re-issue of Part II found | Normative | ЕГФНТД catalogue (catalogue label stale: reads 2016, serves the 2023 file) | 2023 / 2014 |
| АПЗ validity pegged to normative duration | АПЗ and technical conditions are valid "for the whole term of the normative construction duration" approved in the design documentation. Beyond three years, validity extends only on proof of construction start (talon of the СМР notification **and** technical-supervision reports, for 1st/2nd responsibility levels); without it they lapse at three years | **The normative duration is not advisory planning data — it is the clock on which the initial permit expires** | Normative | Правила, Order No. 265 of 29 May 2026 (reg. 38830), cl. 10 | 2026 |
| АПЗ / technical-conditions lead times | АПЗ + technical conditions: **9 working days** (not technically complex) / **15** (complex). Initial materials: 15 / 17. Utility technical conditions: **5 / 10 working days**; reasoned refusal 2 days | Permitting only. Working days | Normative | Order No. 265, cl. 25, 29 | 2026 |
| Expertise (комплексная вневедомственная экспертиза) | **15** working days (estimate corrections incl. ≥10% resource-cost rise); **30** (3rd responsibility level; corrections changing methodology); **45** (1st and 2nd levels; unfinished and unauthorised construction); **60** (national/interstate significance, unique objects). Extension of 15 wd only for the 45-day class; none for the others. Completeness check 2 wd (5 for secret projects). Stage splits 7/3/5 · 15/5/5/5 · 20/10/5/10 · 30/15/5/10. Expert accompaniment 30 (3rd) / 45 (1st–2nd) wd per stage, max four stages | Permitting only, outside the duration-norm window. Differentiated by responsibility level | Normative | Правила, Order No. 240 of 15 May 2026 (reg. 38739), cl. 12, 12-1, 28–34, 82, 88 (as amended by Order No. 486 of 29 Sep 2026) | 2026 |
| Construction-start notification | Notification of the architectural-construction control body is a mandatory stage. Exempt: 3rd-responsibility-level objects and reconstruction of ≤2-storey individual houses — **except in zones of heightened seismic, mudflow, landslide or avalanche hazard** | **MISQUOTED, corrected.** The research omitted the seismic exclusion. Almaty and the Almaty/Zhetysu belt are in that zone, so low-rise housing there is **not** exempt and still needs design, expertise and notification | Normative | Order No. 265, cl. 5, 6 | 2026 |
| Housing commissioned, Astana | 2023: 3,934.804; 2024: 4,435.867 (112.7% of 2023); 2025: 4,904.965 thousand m² | Total floor area, all residential incl. self-build. Output, **not duration** | Observed | Bureau of National Statistics, indicator 163206 (xlsx) | 2003–25 |
| Housing commissioned, Almaty | 2023: 2,677.068; 2024: 2,555.652 (95.5%); 2025: 2,657.442 thousand m² | As above. Astana commissioned ~1.85× Almaty's area in 2025 | Observed | BNS 163206; annual release 04.07.2025 | 2003–25 |
| Monthly construction-works volume | 2025, million tenge: Jan 140,491 · Feb 267,617 · Mar 606,707 · Apr 423,598 · May 562,633 · Jun 1,311,875 · Jul 789,407 · Aug 797,989 · Sep 1,595,200 · Oct 835,370 · Nov 909,220 · Dec 2,606,855 | National. **Shape is dominated by quarter-end contract certification, not weather** (Jun +132%, Jul −42%, Sep +104%, Oct −49%, Dec +192%; same pattern in 2024 and 2026). Only defensible reading: Jan–Feb are the lowest-volume months | Observed | BNS, indicator 162101 | 2024–26 |
| Monthly housing commissioning | 2025, thousand m²: 766 · 1,167 · 1,796 · 1,153 · 1,139 · 1,912 · 1,447 · 1,555 · 1,916 · 1,759 · 2,338 · 3,150. January 2024 = 1,048; January 2026 = 1,091 | National. **Far flatter than works volume — buildings are handed over through the Kazakh winter** | Observed | BNS, indicator 163206 monthly | 2024–26 |
| Astana climate normals | Monthly mean °C: −14.5 · −13.6 · −6.0 · +6.5 · +14.5 · +19.6 · +20.6 · +19.1 · +12.6 · +5.0 · −5.2 · −12.0 (year +3.9). Mean of daily minima: −18.7 · −18.0 · −10.4 · +1.2 · +8.2 · +13.4 · +14.9 · +13.0 · +6.8 · +0.5 · −8.7 · −16.0 | Station 35188. **Aggregator, not Kazhydromet; no averaging period stated.** Kazhydromet's own January norm for Astana is quoted as −14.5 °C, matching exactly | Observed | pogodaiklimat.ru/climate/35188 | n.d. |
| Almaty climate normals | Monthly mean °C: −4.6 · −2.4 · +4.5 · +12.1 · +17.1 · +22.1 · +24.4 · +23.3 · +18.0 · +10.6 · +2.9 · −2.7 (year +10.4). Mean of daily minima: −8.1 · −6.2 · −0.2 · +6.8 · +11.5 · +16.4 · +18.6 · +17.3 · +12.0 · +5.3 · −1.0 · −6.1 | Station 36870. Same caveats. **January mean is 9.9 °C warmer than Astana's** | Observed | pogodaiklimat.ru/climate/36870 | n.d. |
| Permitting elapsed time, Almaty | 18 procedures, **101.5 days**, cost 2.0% of warehouse value, quality index 13.0. Expert review leg = 14 days. Comparators: ECA 16.0 proc / 170.1 d; OECD high income 12.7 / 153.1 | **Standardised single-storey warehouse case study**, not real projects. Covers formalities, water/sewerage connection, technical passport, title registration — **not** the physical build. Asterisked procedures run in parallel, so legs do not sum. Series discontinued 2021 | Observed (standardised) | World Bank Doing Business 2019, Kazakhstan profile | 2019 |
| Actual duration, one identifiable project | **17 months** — ЖК «Дармен-1», Astana (Baikonyr district), started January 2025, handed over by 26 July 2026. Two entrances, 158 apartments | Single project, news report. Scope of the 17 months not itemised. **Spans two complete Astana winters** | Observed | Informburo.kz, 26 July 2026 | 2026 |
| Actual schedule slip | ЖК Kok-Tobe, Astana: start Q3 2022; targets 03.10.2023→Q4 2023, 22.01.2024→Q1 2024, 03.04.2024→Q2 2024, now Q4 2026, **construction frozen**. 12 storeys, monolithic frame. ЖК Qurmangazy: 29.01.2026→Q1 2026, 01.05.2026→Q2 2026, now Q4 2026, building. 8 blocks × 12 storeys, brick | Developer-declared dates logged by a listings portal, not verified site milestones. Quarter granularity | Observed (declared) | kn.kz | 2026 |
| Winter concreting as practised in Astana | Normal set without protection to ~+5 °C. +5…−5 °C: antifreeze admixtures + insulated formwork. −5…−15 °C: admixtures + thermos method or electric heating. Below −15…−20 °C: active heating, enclosure, pre-heated mix; **concrete stated as placed at −25 °C**. Distripping strength in **3–4 days at +20 °C vs 10–14 days at +5 °C**; near 0 °C hydration almost stops. Freezing before critical strength costs 20–50% of strength. Critical strength 50% (M200–M300), 70% (M100–M150), 80% (prestressed). PNSV wire 40–60 m per m³, +30…+50 °C | **Commercial supplier guidance, not a Kazakh standard.** Page is internally inconsistent on where electric heating starts (summary −5…−15, its own method table −10…−15). Cites only materials standards (ГОСТ 24211, 26633) | Practice | Qurylys Beton (Astana) | n.d. |
| Former Kazakh winter-concreting clause | СНиП РК 5.03-37-2005, §5.10 "Производство бетонных работ при отрицательных температурах воздуха" — **cancelled** by Order No. 320-НҚ of 25 Dec 2017 | Document status only; the clause text is paywalled and **no Kazakh numeric threshold was obtained** | Normative (status) | prg.kz | 2017 |
| Resource-norm base | ЭСН РК 8.04-01-2022 (building works), 8.04-02-2022 (equipment installation), 8.04-03-2022 (commissioning), 8.05-01-2022 (repair); СЦЗТ РК 8.04-13-2025/2026; СЦЭМ РК 8.04-11-2026; НДЦС РК 8.04-03-2024/2025; НДЦС РК 8.02-01-2025; УСН РК 8.02-03-2026 | Series identity only. Served as .rar archives; **no чел.-ч per unit was obtained** | Normative (inventory) | ЕГФНТД catalogue. "ЭСН РК 8.04-01-2024 (Сборник 14)" **does not exist** and is struck out | 2022–26 |

### 1.3 Georgia

Georgia's central finding is an absence, and it is load-bearing enough to belong in this section rather than the next.

| Parameter | Value | Scope | N/O | Source | Year |
|---|---|---|---|---|---|
| **Construction permit validity = the duration** | "A construction permit shall be issued with a reasonable validity determined by the **construction organisation project**." **No number is fixed in law.** The validity period is a mandatory printed element of every permit, and the holder must build within it | Georgia has **no published duration norm.** The designer declares the duration and it then becomes legally binding per permit | Normative | Code on Spatial Planning, Architectural and Construction Activities, Art. 111(1); Decree No. 255, Arts. 25(2)(დ), 26(1)(ბ) | 2018 / 2019 |
| Soviet norms kept alive — **but not the duration norm** | Pre-1992 СНиП/СН/ВСН/ЕНиР/ВНиР/ПУЭ may be used until Georgian equivalents are approved. The annex lists ~74 SNiP. **СНиП 1.04.03-85 "Нормы продолжительности строительства" is absent from the list** | Verified by exhaustive check: the list runs 1.02.01-85, 1.02.07-87, then jumps to 2.01.01-82 | Normative | Order No. 1-1/251 of 18 Feb 2011 (amd. No. 1-1/970, 2012) | 2011 |
| National technical regulations | Five, by annex: concrete and RC structures; foundations; earthquake-resistant construction; external water supply and sewerage; construction climatology. **None concerns duration, scheduling or project organisation** | In force 01/01/2014; consolidated 15/06/2026 (Decree No. 263) | Normative | Government Decree No. 71 of 15 Jan 2014 | 2014 |
| Eurocode adoption | Eurocodes 4, 5, 7 admitted 17/10/2023 (Decree No. 412); Eurocode 6 (masonry, incl. Part 2 execution) admitted 27/06/2025 (Decree No. 236) | Decree-by-decree, not a blanket act | Normative | matsne.gov.ge | 2023 / 2025 |
| Permit stages and statutory limits | Two stages by default, three on request. **Stage I 10 working days** (extendable ≤3 months; deemed approved if missed). **Stage II 20 wd**, or **5 wd** in the 3-stage procedure (extension ≤20 wd, ≤30 wd in a heritage zone; deemed issued if missed). **Architectural design 17 wd** (deemed approved if missed) | Administrative decision only. Excludes applicant preparation and all site works | Normative | Code, Arts. 101–102, 104, 107, 108 | 2018 |
| Validities | Terms of use of a land parcel: **3 years** before stage II. Approved architectural design: **5 years** | Caps the gaps inside the permitting chain | Normative | Code, Arts. 105, 108(6) | 2018 |
| Commissioning limits | **15 wd** (Class II); **15 wd** (Class III ≤1,500 m²) / **20 wd** (>1,500 m²); **30 wd** (Class IV). Deemed commissioned if missed. **Class I is not subject to commissioning at all** | Administrative decision at the end of construction | Normative | Decree No. 255, Art. 31(3)–(4); Code Art. 139(1) | 2019 |
| Notification route | Simple notification 5 wd; detailed notification 10 wd | | Normative | Decree No. 255, Art. 24(2) | 2019 |
| Post-permit tail to commissioning | Must submit for commissioning **within 6 months after the permit term expires** | Sits after the permit term and before commissioning | Normative | Decree No. 255, Art. 26(1)(თ) | 2019 |
| Conservation (mothballing) | Triggered by suspension of >6 months. **The running of the permit term is suspended** from submission of the conservation act. Maximum **3 years** (1 year in special-regulation zones) | Makes calendar time and permit time diverge. **Conserved projects are right-censored, not slow** | Normative | Decree No. 255, Art. 28(7)–(9) | 2019 |
| Extension / overrun | Incomplete at expiry → apply for a new permit; or extend as a permit change if no works needing a new permit were done, applying before expiry with a schedule of remaining works. **No maximum extension length and no cap on the number of extensions** | | Normative | Code, Art. 112 | 2018 |
| Operation gated on commissioning | A building may not be operated, and electricity and gas may not be supplied, until the commissioning act issues | **Commissioning, not physical completion, is the operative endpoint.** A Georgian duration target should be permit issue → commissioning act | Normative | Code, Art. 139¹ | 2018 |
| Planning-driven suspension | Permit procedures may be frozen while an urban development plan is drafted, **≤12 months** | Applicant-independent delay variance | Normative | Code, Art. 48(1) | 2018 |
| Legalisation regimes | Tbilisi and Batumi: apply within **2 years** of the article's entry into force; decision within **6 months**, missed deadline = refusal | Routes already-built structures to commissioning without a normal permit term — **produces spurious near-zero or negative durations in exactly the two cities with the most data** | Normative | Code, Arts. 141³, 141⁷ | 2018 |
| Permits and completions | 2025: 11,578 permits (−4.2%) for 11,397.2 thsd m² (−5.3%); 3,393 objects completed (−5.9%) for 3,509.1 thsd m² (+8.1%). 2024: 12,080 permits (+7.1%) for 12,040.4 thsd m² (+28.4%); 3,604 completed (+13.3%) for 3,245.6 thsd m² (−1.4%). Jan–Jun 2026: 5,391 permits for 5,275.7 thsd m²; 1,459 objects for 1,546.2 thsd m². Tbilisi 46–49% of permits, 32–36% of completions | Permits include new construction **and reconstruction**. **No duration variable in any edition** | Observed | Geostat releases 30.01.2026 / 30.01.2025 / 30.07.2026 | 2024–26 |
| Permitting elapsed time, Tbilisi | 11 procedures, **63 days**, cost 0.3%, quality index 9.0, rank 21, score 81.0 | Standardised warehouse case. Permitting, water/sewerage connection and registration only — **not** the build. (Electricity is a separate indicator: 3 procedures, 71 days.) Series discontinued 2021 after data-integrity findings, in which Georgia's rank was itself contested | Observed (standardised) | World Bank Doing Business 2020, Georgia profile | 2020 |
| Normative climatic region | Tbilisi (Vake): region **IIIგ** — mean January 0 to +2 °C, mean July +25 to +28 °C. Batumi (city): **IIIბ** — mean January +2 to +6 °C, mean July +22 to +28 °C. Barometric pressure: Tbilisi 970 hPa, Batumi 1010 hPa | **Regional bands assigned to the zone, not station-specific observed means.** Neither city is in a cold-weather-shutdown zone on these norms | Normative | Order No. 1-1/1743 of 25 Aug 2008, "Construction Climatology" (PN 01.05-08), in force 01/11/2008 | 2008 |
| Absolute minimum air temperature | Tbilisi: January −16.3 °C (year −16.3). Batumi airport: January −6.1, February −7.5 (year −7.5) | Observation period 1961–2010, National Environmental Agency database | Observed | Kartvelishvili et al., Tbilisi 2018, Table 1.6 | 2018 |
| Mean minimum, Batumi airport | 4.1 · 4.3 · 5.6 · 9 · 12.9 · 16.9 · 19.7 · 19.9 · 16.9 · 13.2 · 9.4 · 6.2 (year 11.5) | 1961–1990 and 1961–2010. **No month with a mean minimum below freezing** | Observed | Kartvelishvili et al., Table 1.5 | 2018 |
| Reference period of the normative climate | Climatic normal period 1961–1990; the SNiP-derived norms still used in practice rest on data **up to and including 1961**, placing Georgia in the 4th climatic zone with Armenia and Azerbaijan | The normative climate inputs predate 1961 observations and do not capture climate change | Observed / commentary | Kartvelishvili et al., Introduction | 2018 |
| **Weather stoppage thresholds** | Elevated installation in the open prohibited at **wind ≥15 m/s**, in thunderstorms, and in visibility-limiting fog. Moving/installing panels must stop at **wind ≥10 m/s**. Roofing prohibited at ≥15 m/s and in fog. Uncovered electric welding prohibited in rain or snow. Pile driving from floating plant prohibited above sea state 2 | **These are the only weather stoppages in Georgian construction regulation. There is no temperature threshold and no winter clause** (verified by targeted search) | Normative | Government Decree No. 361 of 27 May 2014, Arts. 8(3), 10(8), 11(4), 15(3) | 2014 |
| Working-hours constraint | Daytime construction is exempt from the noise regulation. Night = **23:00–08:00**. Night limits that bind: 30 dBA in dwellings; 45 dBA adjoining residential buildings ≤6 floors; 50 dBA >6 floors | The practical constraint on multi-shift working, hence on duration compression. No seasonal restriction. Instrument is internally inconsistent: Art. 2 splits day 08:00–19:00 / evening 19:00–23:00, Art. 3(3) gives day as 08:00–23:00 | Normative | Government Decree No. 398 of 15 Aug 2017 (consolidated 28/10/2024) | 2017 |
| Milestone reporting suspended | Liability for failing to file a milestone report is suspended **until 31 December 2025** | The only instrument that would generate stage-level dates has been unenforced. A reported extension to 31/12/2026 is **unconfirmed** | Normative | Code, Art. 141⁵(1) | 2018 |

### 1.4 Cross-cutting thresholds and benchmarks

| Parameter | Value | Scope | N/O | Source | Year |
|---|---|---|---|---|---|
| Cold-weather concreting trigger | "Conditions of cold weather concreting exist when the air temperature has fallen to, or is expected to fall below, **40 °F (4 °C)** during the protection period." Placement temperature should not exceed Table 5.1 values by more than 20 °F. Surface temperature, not ambient, determines protection effectiveness; corners and edges are the vulnerable points | US. Triggers protection measures, **not a stop-work order** | Normative | ACI 306R-16, cl. 1.1, 2.2, 3.1(c), 4.3, 4.4 (**corrected clause numbers**; the research cited "Chapter 3" and "2.1") | 2016 |
| CIS winter-concreting definition | Work at **mean daily air temperature below 5 °C AND minimum daily below 0 °C**. Possible to −40 °C; "in practice mastered to −15…−20 °C" | **A two-condition daily test — materially stricter than the single-threshold ACI/EN tests and will flag fewer days from the same normals** | Normative (recommendatory) | МДС 12-48.2009, Введение | 2009 |
| Critical strength before freezing | Without antifreeze admixtures ≥**5 MPa**; with them ≥20% of design strength. Table 1 raises this to 50 / 70 / 80% of design strength for B7.5–B10 in weather-exposed / water-saturated freeze-thaw / prestressed members | Agrees exactly with the German 5 N/mm² criterion | Normative | МДС 12-48.2009, cl. 3.7, Table 1 | 2009 |
| Heating/cooling rate limits | Heating ≤6 °C/h (cooling-surface modulus 4–6) and ≤10 °C/h (7–10); cooling ≤3 and ≤5 °C/h. Air-to-concrete temperature difference 50–60 °C, max 95 °C | **Sets the minimum achievable cycle time for a winter pour** | Normative | МДС 12-48.2009, cl. 3.4 | 2009 |
| Cold-weather masonry bands | <40 °F (4.4 °C): no glass unit masonry; **do not lay units below 20 °F (−6.7 °C)** or with frozen moisture/ice/snow; do not heat water or aggregates above 140 °F. 40→32 °F: heat sand **or** water, mortar 40–120 °F, protect 24 h with weather-resistant membrane. 32→25 °F: heat sand **and** water; grout 70–120 °F. 25→20 °F: heat masonry surfaces to 40 °F before grouting; **windbreaks/enclosures when wind >15 mph (24 km/h)**; blankets 24 h, 48 h if grouted. **≤20 °F: enclosure AND auxiliary heat to keep the enclosed area above 32 °F**, 24 h (48 h grouted) | Construction bands keyed to **ambient at installation**; protection bands to **anticipated mean daily** (ungrouted) or **daily minimum** (grouted). A cold-weather plan is a **required project submittal** if site temperatures are anticipated below 40 °F | Normative | TMS 602/ASCE 6 as reproduced in IMI Technology Brief Table 1 (the brief prints "ACI 531.1") | 2015 |
| Hot-weather masonry | >100 °F, or >90 °F with wind >8 mph: mortar below 120 °F, sand damp. >115 °F, or >105 °F with wind >8 mph: shade materials and plant, cool mixing water (ice permitted before use). Fog-spray new masonry **3×/day for 3 days** when mean daily >100 °F (or >90 °F with wind >8 mph). Mortar used within 2 hours. Normal = 40–100 °F | Fog-spray is a direct labour and sequencing cost | Normative | TMS 602 via BIA Technical Note 1, June 2018 | 2018 |
| Coating application | Surface temperature should exceed the **dew point of ambient air by at least 3 °C** immediately before, during application and during curing. Below 0 °C ambient, check the surface for ice. Corrosion begins on blast-cleaned steel at 60–70% RH. The 3 °C margin matters more than any fixed RH figure | **A humidity-driven stoppage, not a temperature-driven one — it bites on a mild damp day and not on a cold dry one.** Do not attach an ISO clause number | Normative-derived | Teknos Handbook for Corrosion Protection | ~2017 |
| Tower crane, climbing | "At the time of climbing, the maximum wind velocity above the highest tower section shall not exceed **20 mph (9 m/s)**, or as recommended by the manufacturer." Gust effects shall be considered | Climbing/jacking only, **not** normal lifting. Measured above the highest tower section. Crane climbing is normally on the critical path of a tall building | Normative | ASME B30.3 para. 3-1.6(d), via Florida Building Commission interim report | 2026 |
| Tower crane, in service | **No numeric limit exists in either standard.** ASME B30.3 3-1.1.2(b) delegates in-service wind to the manufacturer or a qualified person; 3-1.1.5 refers out-of-service to ASCE/SEI 7. EN 14439:2006 requires FEM 1.005 for out-of-service stability and specifies "maximum operating wind speed as specified by the manufacturer" | Verified exhaustively: the string "m/s" occurs **zero times** in EN 14439:2006. The commonly quoted 20 m/s figure is a manufacturer convention, **not** a code requirement | Normative (negative) | EN 14439:2006 cl. 5.2.1; ASME B30.3 | 2006 |
| **Weather → lost hours, the only fully numeric national ruleset** | **Cold:** from −10 °C including windchill (worked example: −1 °C with 18.4 km/h = −10 °C). **Heat:** hours above +32.5 °C in the shade count; three consecutive such hours = rest of day. **Rain:** from 1.0 mm; moderate rain >30 min or a short heavy shower = 1 hour; heavy rain >30 min = rest of day. **Snow:** depth measured at 07:00 — 5 cm = 1 hour, ≥15 cm = 2 hours, ≥30 cm = whole day; ≥30 min of snowfall = 1 hour. **Wind:** hourly mean ≥30 km/h or gust ≥60 km/h = 1 hour; three consecutive = rest of day. Workers wait on site max 3 hours; compensation 60% of wage | **Austrian, not German.** Temperature always measured in the shade at the nearest GeoSphere Austria station, not on site. Every criterion is a measurable meteorological quantity at a fixed station, so **the rules can be run directly over hourly normals or reanalysis to compute expected weather-lost hours per month per location** | Normative | BUAK Schlechtwetterkriterien under the BSchEG, Stand 21.10.2026 | 2026 |
| US observed duration, start→completion | 2025, average months: 1 unit — total **7.4**, built for sale 6.1, contractor built 10.5, owner built 12.8. 2+ units — total **16.5**, 2–4 units 12.7, 5–9 units 19.0, 10–19 units 16.3, 20+ units 19.1. Trend: 1-unit 6.0 (2013) → 8.6 (2023) → 7.4 (2025); 20+ units 11.8 (2012) → 19.4 (2024) | **Start of construction to completion. Excludes design and permitting**, which are published separately. Permit-issuing places only | Observed | US Census Bureau / HUD, Survey of Construction | 2025 |
| US observed permit→start lag | 2025: 1 unit — total **1.4** months; 2+ units — total **2.4**. Same-month = zero; **negative values (−1) occur and are used**, because many jurisdictions allow ground-breaking before the final permit | The clean decomposition: 1.4 + 7.4 = 8.8 months permit→completion for 1-unit buildings, published as two parts so they can be added or not | Observed | US Census Bureau / HUD | 2025 |
| Bromilow T = K·C^B, fitted values | Australia 287.0/0.30 (n=329) and 313.0/0.30 (370); Ireland 219.0/0.47/R²0.58 (25); Yeong 269.0/0.22 (87); Ng 130.9/0.31/0.58 (93). USA 26.8/0.20/0.34 (580); 19.0/0.39/0.74 (55). UK 486.7/0.21/0.68 (661). Hong Kong 152.0/0.22/0.85 (111). Malaysia 518.0/0.35 (51); 328.0/0.25 (301); 269.0/0.32/0.41 (51). S.Korea 341.0/0.18/0.76 (34). China 42.4/0.29/0.52 (72). Bosnia 70.0/0.52/0.39 (29); 79.0/0.41/0.51 (24); 0.1/0.55/0.73 (75). Slovakia 384.0/0.26/0.77 (28). Nigeria 27.0/0.13/0.18; 63.0/0.26/0.21 (87); 2.8/0.54/0.54 (32). Vietnam 98.1/0.34/0.44 (public), 87.2/0.35/0.38 (private). Turkey 161.7/0.58/0.93 (**n=7**); 209.0/0.35/0.26 (424–530). Kuwait 28.8/0.19/0.80 (113); 7.9/0.28/0.85 (74). India 4.4/0.28/0.37 (50); **58.0/0.50/0.71 (107, HRK)**. Ghana 3.2/0.38/0.38 (62). Bangladesh 5.0/0.27/0.65 (35); 156.0/0.36/0.65 (63). Indonesia, 8 regional fits (n=105 total): K 6.68–99.3, B −0.13–0.36, R² 0.01–0.83 | T in days, C final cost. **K is currency-specific and not comparable across rows.** Scope of T varies by study and is not harmonised | Academic, fitted to observed | Sönmez, Dikmen & Akbıyıklı, *Teknik Dergi* 2020, Paper 571, Table 1 (adapted from Kenley 2003) | 2020 |
| Bromilow, own fits | Educational T = 196.43·C^0.252; hospitals T = 159.57·C^0.362; Bayram (2017) T = 209·C^0.350. **R² = 0.60 all projects; 0.87 hospitals (highest); 0.54 social housing (lowest). Sub-periods: 2003–2010 R² 0.70 and 0.67; 2010–2018 R² 0.56 and 0.50** | 460 Turkish superstructure projects, 1999–2018. **Explicitly models number of non-working days (climatic) and exchange rates as covariates** | Academic | Sönmez et al. 2020 | 2020 |
| Theoretical limit on B | **B = 1 − α**, where 1−α is the scaling exponent between critical-path length L and activity count N (L ~ N^(1−α), 0 ≤ α < 1). Hence 0 < B ≤ 1; "There is no unique value of B for all projects"; B → 1 for low parallelism, B → 0 for high parallelism. Forecasting duration from cost "should be limited to projects with high SP%", where SP% = 100(L−1)/(N−1) | **The exponent is a property of the activity network's serial/parallel ratio, not of the country** | Academic (derivation) | Vazquez, arXiv:2409.00110 | 2024 |
| ANN accuracy ceiling | Average MAPE **12.22%** (first analysis averaged 29.9%); average MAPE on test data across ten models **14.92%**, range 3.47%–26.91%. n = 135 completed Saudi projects. Inputs: contract cost, contract duration, sector (public/semi-public/private). **Project type tested and dropped (p = 0.666)** | Output = final contract duration incl. approved extensions. Authors state the model cannot be transferred to different project types. Raw data on request only | Academic | Alsugair et al., *Applied Sciences* 13(14):8078 | 2023 |

---

## 2. What could not be sourced

This is the section that stops someone trusting a gap. Items are grouped by how much they cost the engine.

### 2.1 Struck out by verification (do not use)

| Claim | Verdict | What is actually true |
|---|---|---|
| DIN 1045-3:2012-03 "Anwendungsregeln zu DIN EN 13670", clause 8.7.4(3) and Table 2 | **MISQUOTED** | The reproduced text is the archived pre-EN-13670 edition (references DIN 1045-1/-2:2001-07 only). In 2012-03 curing sits under "Zu 8.5", not 8.7.4. **DIN 1045-3:2012-03 is itself withdrawn and replaced by DIN 1045-3:2023-08.** Citing "DIN 1045-3, 8.7.4(3)" as live normative in 2026 points at a doubly superseded clause number. The *substance* survives via VDZ B 21; re-derive the clause references from the 2023-08 edition before any of it reaches a programme |
| Hand-laid small-format masonry needs "about 5× the man-hours per m²" of Planelement work | **MISQUOTED** | ARH Richtzeiten are man-hours per unit. **[DERIVED]** The true ratio is 0.66/0.27 = **2.44× man-hours** and 0.165/0.135 = **1.22× elapsed duration** at the norm's own crew sizes. The 5× figure double-counts the 4:2 crew ratio and would over-provision masonry badly |
| Kazakh notification exemption for 3rd-level objects and ≤2-storey houses | **MISQUOTED** | Does not apply in zones of heightened seismic, mudflow, landslide or avalanche hazard. **Almaty low-rise housing is not exempt** |
| Kazakh commissioning one-day legs (Order No. 265 cl. 57) | **MISQUOTED** | Apply only where the object is accepted **by the owner alone**. An apartment block is commissioned under Art. 135 of the Construction Code, which that source does not reproduce |
| Kazakh expertise "45 working days per stage for individual (private) housing projects" | **MISQUOTED** | Cl. 78 governs objects **requiring special regulation and urban-planning regimentation**, not private housing. The other 14 day-counts in that item verify verbatim |
| ЕНиР Е4 crew composition "4th×1, 3rd×2, 2nd×1" | **MISQUOTED** | Monтажник конструкций 5th, 4th, 3rd and 2nd grade, one each, plus crane operator 6th grade. Headcount unchanged (4+1), so man-hour totals hold; wage/skill-mix calculations break. Also: the second figure in each ЕНиР pair is the crane operator's norm in **маш.-ч**, not чел.-ч |
| ЭСН РК 8.04-01-2024 (Сборник 14) | **MISQUOTED** | Does not exist in the ЕГФНТД catalogue. No ЭСН РК 8.04-01 edition after 2022 exists |
| "Astana's mean of daily minima stays below 0 °C for five months against three in Almaty" | **MISQUOTED** | Almaty is also **five** (Nov −1.0 through Mar −0.2). The cities differ in the **depth** of winter (January mean-min −18.7 vs −8.1), not its length |
| Kazakh ПОС document values: −5 °C formwork pre-heating, −31.2 °C coldest five-day for Astana, and clause attributions to СН РК 1.03-00-2022 / СП РК 2.04-01-2017 | **UNVERIFIABLE** | Shipped with an empty source_url. Access reproduced as HTTP 401 (hearings.ndbecology.gov.kz) / HTTP 500 (ecoportal.kz). The **document identifiers** check out against the official catalogue — except "СНиП РК 1.03-06-2002 Пособие по разработке проектов организации строительства", which returns zero hits. **Do not cite any of these numbers as a norm reference** |
| Citation hygiene, corrected and carried through Section 1 | — | Destatis PD26\_174 = **22** (not 19) May 2026; PD25\_183 = **23** (not 20) May 2025. DIHK summary row = **33 \| 21 \| 42** (three assessment columns), not "33 21 4 2". Wiesbaden release title = "Schneller und digitaler: Serviceoffensive der Bauaufsicht zeigt Wirkung". Heidelberg Tab. 1 sourced to **DBV-Rundschreiben Nr. 211 (Dec 2006)**, not the DBV-Merkblatt. The Bundestag "mehrere Monate" phrase is the **FDP questioners' preamble**, not a government statement. Thüringen MFH distribution percentages are from the **body text** (Wohnheime excluded); the chart's 3+ series includes Wohnheime and reads 3.1 / 1.6 / 18.8 / 76.6%. NYC Milestones "CONSTRUCTION" rows = **142,350** (142,315 adds an unstated non-null filter). The Bromilow table transcription **omitted one printed row** (India / Car & Radujković 2010, now restored above; itself odd — Croatian authors and kuna under an "India" label). Doing Business construction permits includes water/sewerage but **not electricity**. The Fachserie PDF only resolves with `?__blob=publicationFile&v=3`. The Indonesian "B = −0.13 with R² = 0.01" pairing is wrong — the B = −0.13 row has R² = 0.05 |

### 2.2 Found nowhere, and it costs the engine

**No project-level duration dataset exists in open form for Germany, Kazakhstan or Georgia.** That is the single largest gap and it is confirmed three times over.

Germany:
- No **federal** breakdown of permit→completion duration by EFH / ZFH / MFH. Destatis publishes exactly one national number per year. The building-type gradient exists only at Land level (Thüringen).
- **No official duration figure in months for non-residential buildings anywhere in Germany**, federal or Land. Destatis's figure is explicitly "Neubauwohnungen in Wohngebäuden". Non-residential appears only as stocks by construction stage (Hessen). A German non-residential duration must be modelled from the permit-vintage × Bauzustand cross-tabs, not quoted.
- **No Destatis figure for permit → construction start.** The research's own framing asserted Destatis reports this; it does not. The Bauüberhang survey records only a construction-progress *category* at each 31 December, never a start date — confirmed verbatim in the IT.NRW Qualitätsbericht. Treat any German "permit to start" average as derived, not published.
- **No official permit-processing time by Bundesland.** "Die Bundesregierung hat hierzu keine Kenntnis" (BT-Drs. 19/21471, verbatim). A Baden-Württemberg Landtag inquiry of 28.5.2026 asks for exactly this district by district 2020–2025 and contains the questions only. Only municipal self-reports exist, and they are not a sample and must not be pooled.
- No duration breakdown by **floor area** band.
- **Numeric h/m² for formwork, h/t for reinforcement, h/m³ for concreting.** The Baunetz page publishes the composition formula AW_STB = AW_S,MW × sg,bwk + AW_BW,MW × bwg,bwk + AW_BT,MW and the units only, citing Hofstadler p.302. The values are behind the ARH-Tabelle Systemschalung Decken (€105) and Rahmenschalung Wände (€90). **No openly readable numeric value was found, and none should be filled in from memory.**
- Numeric Aufwandswerte for **earthworks, roofing/flat-roof waterproofing, render, screed, drywall, window installation**. REFA Baubetrieb and ZVSHK Zeittafeln: nothing readable. Kalksandstein Richtzeiten: blocked.
- Typical **Schalungsgrad (m²/m³) and Bewehrungsgrad (t/m³)**.
- **Rohbau-versus-Ausbau duration split** for typical German residential buildings, from any primary source.
- **Numeric temperature limits in the VOB/C ATV texts themselves** — DIN 18350 (render), DIN 18353 (screed), DIN 18363 (painting). Only tables of contents are public. **Treat every "+5 °C / 72 hours frost-free" figure for screed, render and paint as unsourced until the ATV text is read.** The same applies to EN 1996-2's masonry temperatures: the 0 °C / 30 °C figures often attributed to it are unconfirmed.
- The text of **DIN EN 13670** and of **EN 1996-2**. Both paywalled.
- **ACI 306R-16 Table 5.1** (minimum concrete temperature as placed, by section thickness). The publisher preview ends at printed p.4; the table is on p.5. The commonly quoted 55/50/45/40 °F values are **not verified**.
- **СП 70.13330.2012** and **СП 15.13330** full texts. No verified CIS masonry cold-weather threshold exists in this material.
- **MEWP and working-at-height wind limits.** IPAF's EN 280 12.5 m/s page and WorkSafe Queensland both returned HTTP 403. **No verified numeric working-at-height wind threshold. Do not cite 12.5 m/s.** Likewise the UK CPA 16.5 m/s crane recommendation: unverified.

Kazakhstan:
- **No dataset of actual (observed) construction durations.** Nothing from the Bureau of National Statistics or any permit portal gives per-project start and completion dates. Everything normative above is what a standard says a project *should* take.
- **No quotable чел.-ч per unit from any current Kazakh ЭСН РК 8.04-01 collection.** Served as .rar only. The СН РК 8.02 series of 2002 is paywalled.
- **No in-force Kazakh numeric temperature threshold for winter concrete, masonry or finishing.** The Kazakh clause was §5.10 of СНиП РК 5.03-37-2005, cancelled 25.12.2017. Every threshold found with a clause attached belongs to Russian СНиП 3.03.01-87 / СП 70.13330.2012 or Belarusian СН 1.03.01-2019 and **must not be presented as Kazakh**.
- **No official Kazhydromet normals table** for Astana with a stated averaging period, and in particular **no published count of days below 0, −5, −10 or −15 °C** and no dates of transition of daily mean through 0, +5, +8, +10 °C. My Astana and Almaty normals come from a third-party aggregator with no stated period of record.
- **No Kazakhstan-specific quantified winter productivity penalty.** The only quantified figure anywhere is a Russian developer's 15–20% claim, which is Russia and a single practitioner's estimate. Do not import it.
- No monthly construction-volume or commissioning series **disaggregated to Astana or Almaty**. National monthly only (from Jan 2024); regional breakdowns annual only. Astana's winter seasonality cannot be separated from Almaty's or from the quarter-end reporting artefact.
- **No paired start and completion dates for a sample large enough to be a distribution.** Exactly one clean duration (Дармен-1, 17 months) and two slip histories. Listing portals publish a completion deadline and almost never a start date.
- No formal statement that Part II (СН РК 1.03-02-2014) has been re-issued to match the 2023 re-issue of Part I.
- The official text of the Construction Code. The code number 253-VIII of 09.01.2026 rests on secondary listings. (The reported adilet TLS failure was local tooling — adilet.zan.kz responds normally but is a single-page app and needs a browser.)

Georgia:
- **Any published normative construction duration norm for residential buildings. Verified absent from all three places it could be**: the 2011 permitted-Soviet-norms annex (no 1.04.03-85), Decree No. 71's five technical regulations (none concerns duration), and the Code itself (Art. 111(1) defers to each project's own ПОС). **No Russian, Kazakh or Armenian figure was substituted, and none should be.**
- **Any Geostat statistic on construction duration, permit→completion time, or construction start dates.** None in any edition opened. Geostat's detailed data is paywalled; whether the per-object microdata carries dates is unknown and is the single highest-value thing to ask Geostat directly.
- The full tables of **Annex 5 "Construction climatology"** to Decree No. 71 (~13.2 MB) — the likely home of official station-level design temperatures, heating-period durations and soil freezing depths for Tbilisi and Batumi. Located but not opened.
- Adoption decrees for **Eurocodes 0, 1, 2, 3 and 8**. Eurocode 8 (seismic) is the important gap in a highly seismic country.
- **Station-level mean monthly air temperature normals for Tbilisi and Batumi.** Table 1.1/1.2 did not extract in a quotable form, and secondary weather sites disagreed by several degrees for Batumi in January. Deliberately not reconstructed.
- Official National Environmental Agency normals tables with a stated reference period.
- Any **seasonal restriction** on construction work in Georgian regulation, including a Batumi/Adjara tourist-season ban. Searched in Georgian and Russian across four instruments. **Recorded as an absence, not asserted as a prohibition.**
- Any municipal act restricting construction working hours in Tbilisi or Batumi.
- A statutory maximum for the length or number of permit extensions, and the Government act Art. 112(7) refers to.

Cross-cutting:
- **Published Bromilow K and B values for Germany, Kazakhstan or Georgia. None exist** in the compiled cross-country literature or by separate search. A Bromilow prior for these three must be **fitted, not looked up**.
- **No research dataset is actually open.** Alsugair (135 Saudi projects) is on-request only. Sönmez (460 Turkish projects) publishes equations and R² but not data. The Mendeley "Construction Schedule data set" (DOI 10.17632/9g5ntn3n4f.1, CC BY 4.0, Sept 2025) has the right licence but its landing page lists no files, no record count and no field names — **unverified, do not count it as available training data**.
- No Kaggle or Zenodo dataset of real construction project durations.
- Project-level German permit microdata with completion dates. FDZ catalogue pages for EVAS 31111/31121/31131 returned HTTP 404; availability, years and access mode unconfirmed. Access would in any case be on-site or controlled remote, not a download.

### 2.3 Wrongly given up on — recoverable with better tooling

The research's own "could not find" lists were partly false, and a programme built on them would be needlessly impoverished:

- **The Kazakh duration tables are in hand.** The research block on Astana/Almaty called the Б.5.x.x tables "the highest-value missing artefact". The official PDF has a usable text layer; pypdf extracts the whole of Приложение Б. The kindergarten rows, office rows, and 50/300-pupil school rows all extract cleanly and are in Section 1 above.
- **Kazakh office durations are identical to the Soviet ones** (8/8/10/12 months, prep 1/1/1/1.5). Kazakhstan enlarged the building volume per staff member but did not change the durations at all. That is a finding, not a gap.
- The only genuinely hard blocker is **hearings.ndbecology.gov.kz LoadFile → HTTP 401**. That is a portal-access problem, not a data-availability problem.

---

## 3. Calibration

### 3.1 Assumptions that can now be replaced with a sourced value

| Assumption id | Current value | Proposed value | Source | Country |
|---|---|---|---|---|
| `ASTANA_CLIMATE` | `[-14.5, -13.5, -6.5, 5.5, 13.5, 19.5, 21.0, 19.0, 13.0, 5.0, -5.0, -12.0]` | `[-14.5, -13.6, -6.0, 6.5, 14.5, 19.6, 20.6, 19.1, 12.6, 5.0, -5.2, -12.0]` | pogodaiklimat station 35188 (CONFIRMED verbatim; Kazhydromet's own January norm −14.5 °C matches) | Kazakhstan — Astana |
| `ASTANA_CLIMATE` → new `ALMATY` climate | **No Almaty climate exists.** `climateForCity()` returns `undefined`, so an Almaty project is scheduled with no weather at all | `[-4.6, -2.4, 4.5, 12.1, 17.1, 22.1, 24.4, 23.3, 18.0, 10.6, 2.9, -2.7]`, name "Almaty, Kazakhstan" | pogodaiklimat station 36870 (CONFIRMED verbatim) | Kazakhstan — Almaty |
| `WEATHER_THRESHOLDS` — concrete/`FOUNDATIONS`/`STRUCTURE` at +5 °C | +5 °C mean, treated as a **stop** | Keep +5 °C as the **trigger for winter measures**, not a stop. Three independent systems agree on the trigger: VDZ B 21 "≤ 5 °C"; ACI 306R-16 "40 °F (4 °C)"; МДС 12-48.2009 (mean daily <5 °C **and** min daily <0 °C) | VDZ B 21; ACI 306R-16 cl. 1.1; МДС 12-48.2009 | All three (German, US and CIS rules; the CIS lineage is the one Kazakhstan and Georgia inherited) |
| `WEATHER_THRESHOLDS` — mortar/`ENVELOPE` at +5 °C | +5 °C mean | **+5 °C is unsupported for masonry.** The only numeric masonry threshold found is **do not lay units below −6.7 °C (20 °F)**, with graded protection regimes above it. DIN EN 1996-2/NA, per the KALKSANDSTEIN leaflet, sets **no numeric air-temperature limit at all** | TMS 602 via IMI Table 1; KALKSANDSTEIN Merkblatt Dec 2021 | US normative + German association (nothing Kazakh or Georgian exists) |
| `WEATHER_THRESHOLDS` — membranes/`ROOF` at +5 °C | +5 °C mean | **+5 °C is supported for bitumen thick coatings specifically** (some products +1 °C), and the component must stay above +5/+1 °C for up to four days of curing. This is the one trade where the engine's figure is right for the right reason | Forum Verlag Herkert, 21 Dec 2016 | Germany |
| `WEATHER_THRESHOLDS` — render/painting/`FACADE` at +5 °C | +5 °C mean | **Replace with a dew-point rule, not a temperature rule: surface ≥ 3 °C above the ambient dew point before, during and after application.** Every German "+5 °C for render/paint" figure traces to forum material with inconsistent standard references and could not be verified against any ATV text | Teknos Handbook (ISO 12944 lineage; do not cite a clause number) | Cross-cutting |
| `METHOD_MODIFIERS.structureDurationFactor` (in `constants.ts`, **not registered as an assumption**) | RC 1.00 · masonry 0.85 · steel 0.70 · timber 0.60 · precast 0.65 · modular 0.50 · AAC panels 0.75 · AAC blocks 0.80 · hybrid 0.72 | **[DERIVED]** from Табл. Б.5.1.1, above-ground leg, monolithic = 1.00: 9-storey 4,000 m² — large-block **0.75**, brick/small blocks **1.125**. 5-storey 7,000 m² — large-block **0.90**, volumetric-block **0.40**, brick **1.10**. USSR 9-storey 3,000 m² — large-panel **0.444**, volumetric **0.333**, brick **1.00** | СП РК 1.03-102-2014\* Табл. Б.5.1.1; СНиП 1.04.03-85\* Часть II З.1\* | Kazakhstan (and USSR for the panel/volumetric rows the Kazakh table dropped) |
| `STRUCTURE_CYCLE_DAYS_PER_FLOOR` (in `constants.ts`, **not registered**) | RC 10 days/floor, flat, temperature-independent | Make the cure component temperature-dependent. Minimum curing: 1/2/2/3 d above 25 °C; 1/2/4/5 d at 25–15 °C; 2/4/7/10 d at 15–10 °C; **3/6/10/15 d at 10–5 °C** (by strength development). And curing **must be extended by the time the surface stays below 5 °C**. Astana practice: distripping strength in **3–4 days at +20 °C vs 10–14 days at +5 °C** | DIN 1045-3 Table 2 (edition caveat; the 5–10 °C row corroborated by VDZ B 21 Tafel 2); Qurylys Beton | Germany normative + Astana practice |
| `SITE_SETUP` (flat 7 working days in `durationCalculator.ts`) | 7 working days, constant for every project | Scale with the object. Kazakh tabulated preparatory periods: 0.5 months for a 9-storey 4,000 m² block (**[DERIVED]** ≈ 11 working days on a 5-day week), 1 month for a 5-storey 7,000 m² monolithic block (≈22 wd), **3 months for a 900-pupil school (≈65 wd)**. The flat 7 is roughly right for a small block and wrong by a factor of 9 for a school | СП РК 1.03-102-2014\* Табл. Б.5.1.1, Б.5.4.1 | Kazakhstan |
| **New:** shift-work coefficient | **No shift model at all.** The engine has `workingDaysPerWeek` and a `workingWeek` mask but nothing for shifts per day | Baseline = main machines two shifts, other works 1.5 shifts. All work on two shifts → **×0.9**; three shifts → **×0.8** | СН РК 1.03-01-2023, cl. 5.3 | Kazakhstan (normative, binding) |
| **New:** site, terrain and seismic coefficients | **None.** The engine has no site-condition multiplier | Constrained/dense/heritage site **1.1**; mountains ≥1,500 m **max +30%**; desert/semi-desert **1.1**; seismicity ≥7 **1.05**. Cl. 4.13: **only one** may be applied | СП РК 1.03-101-2013\* cl. 4.8–4.13 | Kazakhstan. Directly bites on Almaty (seismic ≥7) |
| **New:** low-rise / rural coefficient | **None** | **0.7** for buildings up to four storeys inclusive in towns and urban settlements; **0.7** for rural housing without farm outbuildings | СП РК 1.03-102-2014\* cl. 9.1.3–9.1.4 | Kazakhstan |
| **New:** maximum technological break | **None.** The CPM solver has no maximum lag | **≤3 months** between completion of substructure works and start of superstructure (under phased development), and the two legs together must not exceed the normative duration | СП РК 1.03-102-2014\* cl. 9.1.5 | Kazakhstan |
| `DEFAULT_PERMIT_WEEKS` = 6 calendar weeks (`PERMIT_APPROVAL`) and `CALENDAR_DAY_PERIODS.BUILDING_PERMIT` = 21 calendar days | 42 + 21 = **63 calendar days** of consent in total, globally, for every project in every country | See 3.2 — this is the clearest design gap in the engine | — | — |
| `DEFAULT_RATES.MASONRY_BLOCK` / `AAC_BLOCK` / `AAC_PANEL` | 25 / 40 / 80 m² per day per crew (crew sizes 4 / 4 / 4), CREW basis, **no source** | See 3.3 — ARH calibrates the *ratio*, not the absolute | ARH pp.19, 21–24, 57 | Germany |

### 3.2 The permit gap, named explicitly

The engine carries **one global consent duration**: `PERMIT_APPROVAL` at 6 calendar weeks plus `BUILDING_PERMIT` at 21 calendar days, 63 calendar days in all, identical for Astana, Tbilisi and Berlin — which `DEFAULT_PERMIT_WEEKS`'s own comment already admits ("Astana, Dubai and Berlin differ by months"). The research now quantifies the error, and it is worse than a scale factor, because **the three countries do not even measure in the same unit**:

| | Statutory | Observed | Unit |
|---|---|---|---|
| **Germany** | Bayern: 3 weeks + 3 months, extendable once (≈**105 calendar days** before extension). Cross-Länder range 1 month to 3+2 months | Dortmund **233 days** receipt→permit (67 from completeness, 50 to reach completeness, 64% filed incomplete); Wiesbaden **45 days** simplified / **75** Sonderbauten | Calendar days |
| **Kazakhstan** | АПЗ + technical conditions **9 or 15 wd**; utility conditions **5 or 10 wd**; expertise **15 / 30 / 45 / 60 wd** by responsibility level; completeness check **2 wd** | Doing Business 2019 Almaty: 18 procedures, **101.5 days** (standardised warehouse; legs run in parallel and do not sum) | **Working** days in statute, calendar in the benchmark |
| **Georgia** | Stage I **10 wd** (+3 months extension); stage II **20 wd** or **5 wd** in the 3-stage route; architectural design **17 wd**; commissioning **15 / 15–20 / 30 wd**; notification **5 / 10 wd** | Doing Business 2020 Tbilisi: 11 procedures, **63 days** (standardised warehouse, incl. water/sewerage and registration) | **Working** days in statute |

Three consequences the engine must absorb:

1. **The 63-day figure is right for Georgia by coincidence and wrong everywhere else.** The engine's total happens to equal Doing Business 2020's Tbilisi figure, but DB counts 11 procedures including utility connection and title registration, so the agreement is numerological. Germany's observed receipt-to-permit in a large city is **233 days — 3.7× the engine's whole consent allowance.**
2. **Working days vs calendar days is a real conversion error, not a rounding one.** Georgian and Kazakh statutory periods are in working days; the engine's `CALENDAR_DAY_PERIODS` and `calendarDaysToWorkingDays()` assume calendar. Feeding "10 working days" through `calendarDaysToWorkingDays(10, 5)` yields 8 working days — the engine would *shorten* a statutory period by converting it.
3. **Germany has no permitting statistic to calibrate against at all.** "Die Bundesregierung hat hierzu keine Kenntnis." The defensible German prior is the **statutory** deadline (3 weeks + 3 months under the Genehmigungsfiktion, extendable once) with a long right tail, sanity-checked against Dortmund and Wiesbaden — which must be used as a *bracket*, never averaged, because their clocks start at different events and the source says so explicitly.

### 3.3 Three further design gaps the evidence exposes

**(a) The weather model cannot distinguish Astana from Almaty.** **[DERIVED]** Running `isWeatherBlocked()` over the verified normals:

| | +5 °C trades blocked | −5 °C earthworks blocked |
|---|---|---|
| Engine's typed-in Astana | Jan, Feb, Mar, Nov, Dec (5) | Jan, Feb, Mar, Dec (4) |
| Verified Astana (35188) | Jan, Feb, Mar, Nov, Dec (5) | Jan, Feb, Mar, **Nov**, Dec (**5**) |
| Verified Almaty (36870) | Jan, Feb, Mar, Nov, Dec (**5**) | **none (0)** |

Replacing the climate array therefore changes almost nothing for the concrete trades — but **November flips from workable to blocked for earthworks in Astana** (−5.0 → −5.2 crosses the strict `<` test), and **Astana and Almaty come out with identical five-month concrete seasons despite a 9.9 °C gap in January mean.** A model that assigns the same winter to a −14.5 °C January and a −4.6 °C January is not reporting climate; it is reporting the coincidence that both cities have five months below +5 °C. The right fix is not a better array — it is a better rule (see (b)).

**(b) `WEATHER_ON_MONTHLY_MEANS` and `WEATHER_DEFERS_NOT_STRETCHES` are contradicted by every source and by the output data.** No published rule anywhere operates on monthly means. МДС 12-48.2009's test is explicitly a **two-condition daily** test. BUAK — the only fully numeric legally operative ruleset found — works on **hourly measured quantities at a named station**. And empirically: Kazakh national housing commissioning in January is 766–1,091 thousand m² (2024–26), and ЖК «Дармен-1» completed in 17 months spanning **two complete Astana winters**. An engine that shuts Astana down for five months a year cannot reproduce a real Astana project. The sourced replacement is a three-layer model: (i) **+5 °C triggers measures**, not a stop; (ii) the **cure cycle lengthens** — 3–4 days at +20 °C vs 10–14 at +5 °C, and DIN's curing extension by the time the surface is below 5 °C; (iii) a **hard floor** only where one exists — masonry units not laid below −6.7 °C. Where the engine today deletes five months, the evidence says it should be lengthening the floor cycle by roughly 3× and pricing enclosure and heating.

**(c) `METHOD_MODIFIERS` has the sign wrong for masonry, and applies one factor where the data says the factor depends on building type.** Two independent lines:

- **[DERIVED]** On the Kazakh norm's above-ground leg, brick and small-block construction is **slower** than in-situ monolithic — 1.125 (9-storey 4,000 m²) and 1.10 (5-storey 7,000 m²) — where the engine books `MASONRY_BLOCKWORK` at **0.85, i.e. faster**. The USSR table gives brick at 1.00. Nothing in the material supports masonry being faster than RC. Conversely `MODULAR` at 0.50 is well corroborated: volumetric-block construction comes out at 0.40 on the above-ground leg and 0.5625 on the total, and 0.333 in the USSR table. `PRECAST_CONCRETE` at 0.65 is *conservative* against large-panel at 0.444.
- **[DERIVED]** From Thüringen, prefab ÷ conventional on permit→completion: 2025 — all 0.69, EFH 0.643, ZFH 1.033, MFH 1.086. 2024 — all 0.75, EFH 0.769, ZFH 0.649, MFH 0.784. **Only the EFH ratio rests on a sample worth anything** (552 and 998 buildings) and it sits at 0.64–0.77, bracketing the engine's `PRECAST_CONCRETE` 0.65 and `TIMBER_FRAME` 0.60 neatly. The ZFH and MFH ratios sit on 44–110 buildings and **reverse sign between the two years** (0.65 → 1.03 and 0.78 → 1.09). I would use the EFH band and explicitly refuse to apply a prefab advantage to multi-dwelling buildings: the engine applies one factor per method regardless of building type, and the data says the factor's magnitude — and for small samples its sign — depends on the building type.

**(d) ARH calibrates the method ratio, not the m²/day.** The engine's masonry rates are m²/day per crew; ARH publishes man-hours per m² with a stated reference crew. The bridge needs a shift length, which **no source in this material supplies** — so the absolute conversion cannot be grounded. What *is* grounded is the ratio: **[DERIVED]** hand-laid small format needs **2.44× the man-hours** and **1.22× the elapsed time** of large-format laid with a lifting aid, because the gain is taken mostly in labour (crew of 4 → crew of 2), not in programme. If an 8-hour shift is assumed — **my input, not a sourced figure** — the engine's `MASONRY_BLOCK` at 25 m²/day for a crew of 4 implies a **4.1-hour working day** against the ARH norm, i.e. roughly half the normative output. Caveats that cut the other way: ARH already contains waiting, distribution and recovery allowances but **excludes** transport to site and weather, and ARH covers clay brick where the engine's codes are concrete block and AAC — so this calibrates order of magnitude, not a replacement value. And a general warning the engine should heed: since ARH hours already include those allowances, **adding a further productivity-loss factor on top double-counts them.**

### 3.4 Assumptions that remain unvalidated

Nothing in this research bears on any of the following. They are still `ASSUMPTION – to be validated`, and saying so plainly is the point of this section:

`PERMIT_HOLIDAYS_IGNORED` · `NO_BASEMENT_SLAB_DPM` (800 m²/day) · `DPM_PRECEDES_SLAB` · `CALENDAR_DAY_PERIODS` procurement legs (frame 28, MEP 45, windows 56 calendar days — market- and order-book-dependent, and no source was sought or found) · `METHOD_RATES` (AAC floor panel 120, AAC skim 200, precast topping 250, precast joint 80 m/day, module set 6, module connect 4, module seal 60 m/day) · `FACTORY_RATES` (precast casting 150 m²/day, module manufacture 2/day, module fit-out 1.5/day) · `METHOD_CYCLES` (AAC ring beam 3 d/floor, precast topping 4 d/floor) · `CORE_MIN_FLOORS` (4 storeys) · `DEFAULT_MODULES_PER_UNIT` · `BASEMENT_DEPTH_M` (3.5 m) · `BASEMENT_WALL_M2_PER_DAY` (30) · `BASEMENT_WALL_CYCLE_DAYS_PER_LEVEL` (10) · `LOCATION_SPLIT_RULE` · `CREW_POOL_IS_ACTIVITY_CODE` · `PROJECT_LEVEL_PHASES` · `EARTHWORKS_PER_LOCATION` · `FIXED_DURATION_APPORTIONED` · `MAX_LOCATIONS` (40) · `WEATHER_DEFER_CAP` (500 days) · `AI_PREFILL_CONFIDENCE` · `AI_EFFORT` · `KZ_HOLIDAYS_FIXED_ONLY` (nothing here touches Kazakh holiday law, Kurban Ait, Constitution Day or weekend substitution) · `PHASE_MIN_TEMP_C.EARTHWORKS` at −5 °C (**no source found for any earthworks temperature threshold**) · `COLD_TOLERANT_ACTIVITIES` at −20 °C (**no source found for any dry-erection temperature threshold**; МДС 12-48.2009's "as a rule to −20 °C" is a limit on heated-wire *concreting* and borrowing it for steel erection would be a misuse).

`CRANEAGE_NOT_MODELLED` is partially informed but not valued: ASME B30.3 gives a hard **9 m/s climbing limit**, and EN 14439 and ASME both **delegate the in-service limit to the manufacturer**, so crane availability should be modelled as a distribution over manufacturer limits driven by wind — but no source gives a crane *productivity* figure, so the underlying assumption (that precast erection and module setting scale with crews) stands unvalidated.

---

## 4. What machine learning can and cannot do here

I will be blunt, because the evidence is blunt: **adequate open training data exists, but not for Germany, Kazakhstan or Georgia, and not for the duration this engine computes.**

### 4.1 Is there a public dataset that could train a duration model?

**For the three target countries: no.** Confirmed three times independently. What exists, ranked:

| Rank | Dataset | What it contains | Why it falls short |
|---|---|---|---|
| 1 | **Thüringen duration distributions** (PM 131/2026, plus 2025 and 2024 editions) | Completed new residential buildings by Gebäudeart (1 / 2 / 3+ dwellings, Wohnheime) × **seven permit→completion bands** × Bauweise (prefab/conventional), with means per cell, two years per document. Cell-by-cell verified: band counts reconcile exactly to building totals | **Grouped/binned data.** Enough to fit a parametric duration distribution (lognormal/Weibull) per building type; **no per-project features** |
| 2 | **Hessen Bauüberhang F II 3**, Tabellen 2–3 | Outstanding stock cross-tabulated by **Genehmigungszeitraum × Bauzustand × Gebäudeart**, separately for residential and **non-residential**. Equivalents exist for Bayern and Sachsen-Anhalt, so a multi-Land panel is assemblable | **Right-censored cohort data** — the correct input for a discrete-time hazard model of permit→start and start→completion, and the **only** such structure covering non-residential. Gives a censored stock, not a mean |
| 3 | **Destatis GENESIS theme 311** (31111 permits, 31121 completions, 31131 overhang), + regionalstatistik.de to Kreis level | Machine-readable, REST API | **No duration variable.** Counts, dwellings, Rauminhalt and construction stage only. Fachserie discontinued after 2022, so pre-2023 and post-2022 need different retrieval paths |
| 4 | **Kazakh BNS dynamic tables** (xlsx over a stable API: 163206 annual regional, 162101 monthly works, 163206 monthly commissioning) | Output volumes and completion events, Astana and Almaty rows | **No project identity, no start date, no duration.** A duration distribution cannot be derived at any aggregation. Seasonal and regional priors only |
| 5 | **kn.kz / krisha.kz** "История срока сдачи" | A scrapable panel of (project, revision date, declared completion quarter) triples across the Astana catalogue | Quarter granularity; **construction start usually absent, so you learn SLIP not DURATION**; values are developer claims, so a model fitted to them learns **developer optimism** — a real signal, but not build time. Check terms of use before scraping |
| 6 | **Georgian per-permit validity periods** | Decree No. 255 Art. 25(2)(დ) makes the validity period a **mandatory printed element of every Georgian permit**, derived from the project's own ПОС. Every permit therefore carries a designer-declared, legally binding duration | **The strongest Georgia-specific feature available anywhere** — and no municipality was confirmed to publish a register as open data. data.gov.ge searches returned nothing. Tbilisi City Hall (46–49% of national permits) is the obvious target |
| 7 | **Kazakh ПОС corpus** (ecoportal.kz, hearings.ndbecology.gov.kz) | Hundreds of real project documents per city, each stating object type, capacity, storeys, structural system, location, **the derived normative duration with the governing clause cited**, design climate data, and a mandatory winter-works section | **Planned durations derived from the norms, not ground truth.** A model trained on it reproduces the 1985 Soviet tables with Kazakh amendments. Useful for learning the norm-application function and extracting covariates at scale. Currently HTTP 401 |
| 8 | **US municipal permit data** — Austin (2,389,648 records; **163,162 new-construction building permits with both dates and valuation > 0**; public domain), SF (1,299,509; 750,707 with issued+completed; **only 11,104 — 0.85% — with a true construction-start date**; PDDL), NYC Milestones (**497,727 rows / 8,970 projects**, baseline *and* actual per milestone, 206,794 with changed end dates, 142,350 construction rows), NYC DOB (3,093,458; 1,659,537 with approved+signoff, **dates stored as text so that is an upper bound**), NYC variance (22,464 rows with `reason_for_forecast_completion_change` — **the only open source of labelled delay causes**) | Genuinely usable, verified by live API query | **Wrong countries** and **wrong duration** — see 4.4 |
| 9 | **US Census / HUD Survey of Construction** | The authoritative aggregate benchmark, and the only source that cleanly separates authorization→start from start→completion with a published methodology | Not project-level |

### 4.2 What the literature reports as achievable, and by what method

- **ANN on cost + duration + sector, n = 135** (Alsugair et al. 2023): average **MAPE 12.22%**; average on test data across ten models **14.92%**, spanning 3.47% to 26.91%. Project type was tested and **dropped** (p = 0.666). The authors state the model cannot be transferred to different project types.
- **Bromilow power law on 460 real projects over 1999–2018** (Sönmez et al. 2020): **R² = 0.60** overall, 0.87 for hospitals, 0.54 for social housing — degrading from 0.70/0.67 in 2003–2010 to 0.56/0.50 in 2010–2018 as volatility rose. Notably one of very few studies treating **weather-driven non-working days as an explicit covariate**, which is direct empirical support for linking the climate thresholds in Section 1.4 to the duration model.
- **Published Bromilow R² across 30+ country studies: 0.01 to 0.93** — mostly a function of sample size and homogeneity, not of country. The Turkish R² = 0.93 is on **n = 7** and the Indonesian regional fits range R² 0.01–0.83 on 8 regions totalling n = 105, with B values from −0.13 to 0.36 — including **negative exponents**, which are physically meaningless and are what small regional samples produce.

Treat **12–15% MAPE** as the realistic ceiling for a small-sample cost-driven model and **R² ≈ 0.50–0.60** for a cost-only power law. Claims below that in the literature come from samples of 100–200 projects and should be read as in-sample artefacts.

### 4.3 Bromilow T = K·C^B — and why a country-level K and B is the wrong object

The full compiled table is in Section 1.4. The two facts that matter here:

1. **There are no published K or B values for Germany, Kazakhstan or Georgia.** None in the cross-country compilation, none by separate search. A Bromilow prior for these three must be **fitted from your own records, not looked up.** One row in the compilation is corrupt (B = 46.05) and must not be used; another (India / Car & Radujković, K = 58.0, B = 0.50, n = 107) is labelled "India" while carrying Croatian authors and kuna — a reminder that the compilation is itself secondary.
2. **Vazquez (2024) derives B = 1 − α**, where 1−α is the scaling exponent between critical-path length and activity count. Hence B is a property of **the project's activity-network topology — its serial/parallel ratio — not of the country.** "There is no unique value of B for all projects": B → 1 for sequential projects, B → 0 for heavily parallelised ones, and cost-based forecasting "should be limited to projects with high SP%".

That second point is the most important methodological finding in the whole brief **for this engine specifically**, and it cuts in the engine's favour. Buildora already builds an explicit activity network with a CPM solver — it *knows* L and N, so it can compute SP% = 100(L−1)/(N−1) for any project it generates. A Bromilow fit would throw that away and replace it with a single exponent. **The engine should not be reaching for Bromilow at all; it is already operating at a higher resolution than Bromilow's input.** Bromilow's legitimate use here is as a *sanity check* on total duration, not as a duration model.

### 4.4 The three problems that make the usable data less useful than it looks

**(a) Wrong countries.** Every usable project-level dataset is US municipal. A model trained on Austin and New York, transferred to Germany, Kazakhstan and Georgia on faith, has a transfer gap larger than any architecture choice. Nothing in the German, Kazakh or Georgian official statistics closes it: Destatis publishes aggregates and records no start date at all; Kazakh BNS publishes output volumes; Geostat publishes counts and areas.

**(b) Wrong duration.** The US permit datasets measure **permit issue → permit closeout**, an administrative interval. It excludes design and pre-application entirely and its tail is contaminated by post-occupancy paperwork — Austin's new-residential p90 is 558 days against a median of 263, with a maximum of 4,799 days. That is not the same quantity as the Census Survey of Construction's **surveyed** 7.4 months start-to-completion, and neither is what this engine computes, which is **on-site working days from site setup to handover**. Three different intervals, and the engine's is the narrowest. Specifically:
- Destatis's 27 months is **permit → completion** and absorbs pre-start idle time. **[DERIVED]** 453,500 of 760,700 permitted dwellings (**59.6%**) had not started at 31.12.2025, and 429,700 of 759,700 (**56.6%**) at 31.12.2024 — and Destatis states outright that it has no information on how many have been abandoned. The narrower, correctly scoped figure is the Fachserie's new-buildings-only share: **[DERIVED]** 235,994 of 591,301 = **39.9%** not started at 31.12.2022. **The research material contains both, they differ by 17–20 points, and the difference is scope (all permitted measures vs new buildings only). For a new-build duration model, use the Fachserie's 39.9%.** Either way: the 7-month rise from 20 to 27 months between 2020 and 2025 is **not a productivity signal**, and a model trained on that headline conflates "how long a building takes to build" with "how long a developer sits on a permit".
- Kazakhstan's norm window runs from on-site preparatory works to commissioning (cl. 5.7) and **excludes** АПЗ, technical conditions and expertise. **Norm-based and permit-to-completion data are not the same quantity and must not be pooled.**
- Georgia's operative endpoint is the **commissioning act**, not physical completion (Art. 139¹). Conservation suspends the permit clock for up to three years, so conserved projects are **right-censored, not slow**; and the Tbilisi and Batumi legalisation regimes route already-built structures to commissioning with no normal permit term, producing **spurious near-zero or negative durations in exactly the two cities with the most data**.

**(c) Kazakhstan's own series have diverged from their Soviet parent in ways that are large, not cosmetic.** A ~900-pupil school is 20 months under СП РК 1.03-102-2014 against 11–12 months for ~844 pupils under СНиП 1.04.03-85\* — though note the Kazakh building is **51.4 thousand m³ against 30 thousand m³**, roughly 1.7× the volume, so the Kazakh norm is genuinely slacker per pupil but not the clean doubling it first appears. The seismic coefficient for ≥7-ball zones is a flat **1.05** in Kazakhstan against **1.1 for residential** in the Soviet norm. Offices, by contrast, kept **identical durations** and only grew in volume per staff member. **Blending the two series would corrupt the model**; they must be separate features or separate datasets.

### 4.5 What you would need to collect from your own projects

Grounded in what the literature's successful fits actually used:

**How many records.** The defensible fits in this material start around **n = 100** and are stable from ~**n = 300**: Sönmez R² = 0.60 at n = 460; Alsugair 12–15% MAPE at n = 135; Kaka & Price at n = 661; Hoffman at n = 580. The warning cases are the small ones: Odabaşı R² = 0.93 at **n = 7** (an overfit), the Bosnian fits at n = 24–29 spread R² 0.39–0.73, and the Indonesian regional fits at ~13 projects per region produce **negative exponents and R² = 0.01**. Below ~50 records per building-type × method cell, **do not fit — calibrate**. Given that Buildora would need separate cells for at least residential/non-residential × RC/masonry/precast/modular × Kazakhstan/Germany, the honest target is **300–500 completed projects before a model beats the norms**, and realistically 100+ per cell you want to predict in.

**Which fields.** The datasets that work carry these, and the ones that fail are missing the starred items:
- ★ **Construction start date** (not permit date) — the field SF has for 0.85% of rows and Kazakh listing portals do not publish at all. Without it you learn slip, not duration.
- ★ **Completion/handover date**, distinguished from administrative closeout — Austin's 4,799-day tail is what happens when you conflate them.
- ★ **Baseline vs actual per milestone** — NYC Milestones is the only open dataset with this, and it is what turns a duration model into a *delay* model.
- Final cost (Bromilow's C) and contract cost, in a stated currency with a stated date — K is currency-specific and Sönmez found exchange-rate regime materially changed the fit.
- Gross floor area, storeys above and below ground, dwelling/unit count, building type, structural method.
- **Serial/parallel ratio or activity count and critical-path length** — per Vazquez, the single feature most likely to explain variance that cost cannot, and the one Buildora can already compute.
- Location to at least city level, for the climate join.
- **Reason for each schedule revision**, free text — NYC's `reason_for_forecast_completion_change` is the only labelled delay-cause data in existence, and you would be generating your own.
- Conservation/suspension periods, flagged as censoring rather than slowness.

**Over what period.** Sönmez's fit degraded from R² 0.70 (2003–2010) to 0.50 (2010–2018) as cost volatility rose, and Destatis's German series moved 7 months in 5 years. **A model must span the volatility regime it will predict in**, which in practice means at least 5 years of records and re-fitting as the regime moves. Records from a single boom or a single freeze will not transfer.

### 4.6 The honest conclusion

**For Kazakhstan, calibration against the published norms is not merely better than a model — it is the correct answer, and a model would be wrong even if it fitted well.** СП РК 1.03-102-2014 gives exactly what this engine computes: duration in months by building type, capacity/area **and structural method**, split into preparatory / below-ground / above-ground / finishing — a split that maps onto the engine's own phases — plus задел S-curves by month, shift coefficients, seismic and terrain coefficients, and a low-rise coefficient. And it is **legally binding in a way no model can be**: the validity of the АПЗ and technical conditions is pegged to the approved normative duration (Order No. 265 cl. 10). A Kazakh project whose programme disagrees with the norm has a permit problem, not an accuracy problem. **Fitting a model to Kazakh data and ignoring the norm would produce a schedule that is both less accurate and less legal.**

**For Germany, calibration also beats a model, but for the opposite reason: the published figure measures the wrong thing.** The 27-month series is real, verified and useless as a target, because it is permit→completion with ~40–60% of permitted dwellings never started. The genuinely valuable German artefacts are the **Thüringen binned distributions** (fit a lognormal or Weibull per building type) and the **Hessen permit-vintage × Bauzustand cohort** (fit a discrete-time hazard model for permit→start and start→completion, including non-residential). Both are aggregate; neither needs ML; both are better than anything a model trained on Austin would give you.

**For Georgia, there is nothing to calibrate against and nothing to train on.** No duration norm, no Geostat duration variable, no open permit register. The only route is the per-permit validity field, which is a *declared* duration, and the milestone reports, whose filing obligation was unenforced until at least 31 December 2025. Georgia should be scheduled from the engine's own quantity-and-rate derivation with the statutory permitting legs bolted on, and the uncertainty stated to the user.

**And do not promise "perfect."** The published state of the art is 12–15% MAPE and R² ≈ 0.60, nobody has demonstrated better out-of-sample in a new country, and Vazquez gives the theoretical reason why a single national exponent cannot exist. The engine's existing architecture — explicit quantities, explicit rates, an explicit network — is *more* defensible than a fitted model, and the honest improvement path is to source its constants, not to replace it with a regression.

---

## 5. Recommended next steps, ordered by accuracy gained per unit of effort

1. **Fix the working-days/calendar-days unit error on statutory periods.** Georgian and Kazakh statutory limits are in *working* days; `CALENDAR_DAY_PERIODS` and `calendarDaysToWorkingDays()` assume calendar, so the engine currently *shortens* a statutory period by converting it (10 wd → 8 wd). An hour's work, and it is a straight correctness bug, not a calibration judgement.

2. **Make the consent period country-specific and admit the engine has no German anchor.** Replace the single 63-calendar-day global consent with the three stacks in §3.2. Germany gets the statutory Genehmigungsfiktion (3 weeks + 3 months) with a long right tail bracketed by Dortmund 233 and Wiesbaden 45 — **never averaged**. Cheap, high-impact, and it retires the most misleading number in `assumptions.ts`.

3. **Load the Kazakh normative tables as a validation harness, not as the engine.** Every row in §1.2 is a test case the engine's quantity-and-rate derivation should reproduce within a tolerance, with the phase split checked against preparatory / below-ground / above-ground / finishing. This is the single highest-value item: it converts an unvalidated engine into a validated one for the one country with real projects, costs no modelling, and the tables are already extracted. Add the шift (0.9/0.8), seismic (1.05), terrain and low-rise (0.7) coefficients as explicit, registered multipliers — with cl. 4.13's "only one may apply" rule enforced.

4. **Correct `METHOD_MODIFIERS.structureDurationFactor` for masonry and register it as an assumption.** Masonry is currently 0.85 (faster than RC) where both the Kazakh and Soviet norms put brick at 1.10–1.125 and 1.00. Nothing in the material supports masonry being faster than in-situ concrete. While there, note that `METHOD_MODIFIERS` and `STRUCTURE_CYCLE_DAYS_PER_FLOOR` live in `constants.ts` and are **not in `ENGINE_ASSUMPTIONS`** — so the engine's own promise that "no duration may appear in a schedule without a traceable origin" is not currently kept for its method factors. Registering them costs nothing and is the cheapest honesty improvement available.

5. **Replace the weather model's stop with a slowdown.** Three layers, all sourced: +5 °C triggers measures; the floor cycle lengthens (3–4 days at +20 °C vs 10–14 at +5 °C, plus DIN's extension by the time the surface is below 5 °C); a hard floor only for masonry units below −6.7 °C. This retires `WEATHER_DEFERS_NOT_STRETCHES` and `WEATHER_ON_MONTHLY_MEANS`, both of which the evidence contradicts, and it is the change that would most improve a real Astana programme — because the current model cannot reproduce a project that actually happened (Дармен-1, 17 months through two winters).

6. **Add Almaty, then drop the monthly-mean rule.** The array is a ten-minute change. But §3.3(a) shows why it is nearly cosmetic: the monthly-mean rule gives Astana and Almaty **identical five-month concrete seasons** despite a 9.9 °C January gap. The real fix is to run the BUAK criteria — the only fully numeric published ruleset — over hourly data for each city and derive expected weather-lost hours per month. That is a bigger job and belongs after step 5.

7. **Make `SITE_SETUP` scale with the object.** The flat 7 working days is roughly right for a small residential block (≈11 wd in the Kazakh table) and wrong by a factor of nine for a school (3 months ≈ 65 wd). Note the Kazakh norm contradicts itself here: cl. 12.3 says the preparatory period is 15–25% of the total, while the tabulated rows run **[DERIVED]** 9.1% (9-storey large-block), 12.5% (5-storey monolithic) and 16.7% (1-storey 200 m²). **I would use the tabulated rows**, because cl. 12.3 is explicitly written for the formula method used *when no table row exists*, and the engine will usually have a table row.

8. **Load the задел K-curves into `sCurve.ts` as a published progress prior.** The engine currently weights its planned curve by activity duration, which is defensible but unsourced. The Kazakh norm publishes cumulative percent-of-cost by month for residential and education objects — a directly usable, normative S-curve. Moderate effort, and it is the only sourced progress curve in the material.

9. **Buy the ARH formwork and reinforcement tables (€195 for Systemschalung Decken + Rahmenschalung Wände).** This is the cheapest route to the single biggest unsourced block in the productivity library — there is no numeric h/m² formwork, h/t reinforcement or h/m³ concreting figure anywhere in the open literature, the Baunetz page publishes only the composition formula, and the gap must not be filled from memory. Pair with the Kalksandstein and Gesamtausgabe Hochbau volumes if masonry matters.

10. **Ask Geostat directly whether its paywalled per-object microdata carries dates**, and check whether Tbilisi City Hall publishes a permit register. Georgia's per-permit validity field is the only Georgia-specific duration feature in existence, and Tbilisi is 46–49% of national permits. One email, potentially unlocking the only Georgian dataset.

11. **Unblock the Kazakh ПОС corpus** (resolve hearings.ndbecology.gov.kz HTTP 401; install a PDF text extractor). Hundreds of Astana and Almaty project documents each carrying building attributes, the normative duration, the clause it was justified against, design climate data and a winter-works section. It teaches the engine the **norm-application function** and gives covariates at scale — not ground truth on actual durations, which must be said plainly whenever it is used.

12. **Start collecting your own records now, to the field list in §4.5.** Nothing else on this list produces a model, and every month of delay is a month of records not captured. Start with construction start date, handover date, baseline-vs-actual per milestone, and the reason for every revision — the four fields that every public dataset is missing and that only you can generate.

13. **Fit a Bromilow curve last, if at all, and only as a sanity check.** Per Vazquez, B is a property of the activity network's serial/parallel ratio, not of the country — and Buildora already computes that network. Fitting a single national exponent would be a step down in resolution from what the engine already does. If a check on total duration is wanted, compute SP% from the generated network and use it to bound expected B rather than fitting one.

---

## 6. Corrections applied after adversarial review (2026-12-15)

The calibration was reviewed by an independent adversarial pass instructed to
refute rather than confirm. It returned 35 candidate findings; 32 were
confirmed, 3 refuted. Everything below was wrong in the first implementation
of this calibration and has been fixed. It is recorded because a calibration
whose errors are invisible is worth less than one whose errors are listed.

### Arithmetic that did not do what it said

| What | Effect |
|---|---|
| The winter stretch was charged per **elapsed** day of a span that already contained the previous pass's allowance, so the cold was charged on top of itself. With a factor above 2 there was **no fixed point** — a 20-day winter frame activity ran 28 → 68 → 124 → 202 → 311 → 464 days and stopped only because the iteration limit ran out. | Weather days on an Astana 9-storey frame were **282**; they are **101**. The stretch is now charged on work content, which lands on the correct fixed point (elapsed = factor × content) in a single pass. |
| The graded cure table was unreachable. `coldMonthFactor` returned 1 above the +5 °C measures threshold and only then consulted the table, where every temperature below +5 fell through to the deepest band — a step function, with the 15–10 °C and 10–5 °C rows dead. | A cure lengthens from about +15 °C down; measures begin at +5 °C. Two different temperatures, now treated separately. |
| `F2` (basement walls) carried a `+5` entry in the cold-tolerant map meaning "not tolerant". When thresholds became regimes, that +5 was read as a hard **stop**, so basement walls in a precast or modular job lost their whole winter — reinstating, for one activity, the deleted-season behaviour this work exists to remove. | Now excluded explicitly; F2 takes its phase's regime in any network. |
| The low-rise ×0.7 coefficient read `numberOfFloors`, which per-location scheduling sets to **1** on every per-floor copy of a stack. Every activity of a nine-storey tower qualified as low-rise. | A silent 30% discount on the whole programme, appearing only when a planner turned per-location scheduling on. Now reads the building's own storey count. |
| The задел overlay read one period early (the published figures are cumulative percentages at the **end** of each month) and never reached production at all, because the live caller did not pass a building type. | Both fixed; the only external check on the engine's S-curve shape now actually runs. |

### Sources cited for things they do not say

| What | Correction |
|---|---|
| The Kazakh expertise leg cited **Order No. 265 cl. 78** — a clause verification had specifically **struck out**. | The periods come from Правила, Order No. 240 of 15 May 2026 (reg. 38739), cl. 12, 12-1, 28–34, 82, 88. |
| The Georgia consent profile summed 10 + 17 + 20 = 47 working days, taking legs from **both** permit routes at once. | The two-stage default is 10 + 20 = 30; the three-stage route is 10 + 17 + 5 = 32. Either is defensible; their sum is not. |
| `PREPARATORY_PERIOD_INSTITUTIONAL` collapsed the 50-pupil and 300-pupil rows into one 1-month band, losing the fact that 300 pupils is **2** months — and keyed on floor area where the norm keys on **building volume**. | Three bands restored; the volume-to-area conversion is now a registered assumption rather than a silent one. |
| `ZADEL_CURVE_SCHOOL` turned the source extract's "… 100" ellipsis into two adjacent data points, inventing a 42-point jump in one month. | The series now stops where the reading stops and marks the rest absent. |
| The method factors and preparatory periods were filed as "SOURCED – published figure" when both are **derived** — the norm publishes months, not ratios. | A `DERIVED` kind now exists, and the distinction reaches the Sources sheet. |
| The winter-measures surcharges (1.25 / 1.30 / 1.20) sat inside entries whose only annotation was a normative citation, though **no source gives a winter-measures surcharge for any trade**. | Registered as `WINTER_MEASURES_FACTOR`, labelled an assumption. |
| The +5 °C trigger was cited to VDZ B 21 **Tafel 1**, which is the fresh-concrete placing minimum, not the measures threshold. | Re-cited to Part A §1. |
| `MASONRY_STOP_TEMP` claimed to be "the only genuine numeric stop temperature found for any trade" while the same file set a +1 °C stop for roof membranes. | Reworded: masonry is the only floor on the *work*; the membrane figure is a product's minimum application temperature. |

### Refuted, and therefore left alone

- That `COLD_CURE_FACTOR` is mislabelled as normative. The 3× is the quotient of two rows of a standard's minimum-curing table, not an engine computation, and the practice provenance is named in the source string the Sources sheet prints.
- That defaulting Kazakh expertise to the 3rd responsibility level is wrong. **Nothing in this research states the criteria that assign a building to a level**, so 45 working days would assert a classification the evidence does not support. The 30 stands, now labelled an assumption with its alternatives named.
- That the middle duration return path fails to re-impose a floor after the coefficient.

### Still open

The engine measures **1.7–2.1× the norm** across all eight Табл. Б.5.1.1 rows at
four crews. Correcting the method cycles tightened the spread and fixed the
ordering but did not move the level. The leading hypothesis remains that the
norm's durations assume two shifts on main machines where the engine's rates are
single-shift. **No correction factor has been applied** — doing so would invent a
rate silently and destroy the only external check the engine has.

The cure table is keyed on the concrete's **surface** temperature and is being
fed the month's **mean air** temperature, which overstates the penalty. It is
left high rather than tuned, because no source gives an air-to-surface offset;
see the comment on `COLD_CURE_FACTOR`.

---

## 7. The norm gap, resolved (2026-12-15)

The engine measured **1.70–2.12×** the norm across all eight Табл. Б.5.1.1
rows. It now measures **1.11–1.43×** (mean 1.25). Nothing about any
productivity rate changed.

### The diagnosis came from comparing leg by leg, not in total

The norm publishes each duration split into four sequential legs. Compared
that way, the "1.9× gap" turned out not to exist as a general fact:

| row | total | prep | below | above | **finishing** |
|---|---|---|---|---|---|
| 9st 4,000 monolithic | 2.04× | 0.92× | 0.82× | 1.17× | **11.37×** |
| 9st 4,000 large-block | 2.12× | 0.92× | 0.82× | 0.65× | **8.05×** |
| 9st 4,000 brick | 1.70× | 0.46× | 0.82× | 1.12× | **7.82×** |
| 5st 7,000 monolithic | 1.93× | 0.95× | 1.31× | 0.60× | **12.65×** |
| 5st 7,000 brick | 1.74× | 0.95× | 1.31× | 0.59× | **8.59×** |

Three of the four legs were already right. **A blanket correction factor —
the fix that was refused on principle — would have broken them.** That is the
clearest vindication of the rule against silently inventing rates that this
project has produced.

### The cause was sequencing

Every internal trade hung off a building-wide finish-to-start link to the
topped-out frame (`PA1 ← ST2:FS`, then `PL1 ← PA1`, `SC1 ← PA1`,
`FN1 ← SC1/PL1`). No internal work could begin until the **last** storey was
cast, and each following trade then waited for the whole building again. On a
9-storey block nothing internal started until working day 211 of 372.

A real multi-storey block runs those trades as a flow up the floors. The
engine already had the mechanism — per-location scheduling — and it is now the
default for a stack of three or more storeys (`defaultPerLocation`).

Independent support from a figure already in hand: the norm's own задел
K-curve for the 5,000 m² brick row is **11 · 26 · 42 · 58 · 73 · 88 · 100%** —
about 15 points of cost every month from first to last. A programme that
topped out and only then began finishing could not produce a straight line; it
would be visibly back-loaded.

### Two bugs had to be fixed first, and the broken version scored *better*

| Bug | Effect |
|---|---|
| The only inter-location link was the crew-return edge (`locations[index − crews]`). With four crews, four storeys were cast **simultaneously**, and nothing at all required storey 2 to follow storey 1. At nine crews the engine erected nine storeys in a day. | This scored **0.75–1.24×** against the norm — by building the tower out of order. With floor-below-first imposed it scores 1.11–1.43×. Those are the honest numbers, and they are worse. |
| `EARTHWORKS`, `FOUNDATIONS` and `ROOF` were copied to every floor, each copy carrying the **whole building's** quantity (below-ground quantities come from the footprint, not the location's floor area). | Nine excavations, nine foundations and nine roofs on a nine-storey block: 36 below-ground tasks and 153 working days where 4 tasks and 17 days are real. The below-ground leg measured *worse* per-location (1.74×) than flat (0.82×). |

A schedule that matches the norm by building floor 4 before floor 1 is not
calibrated, it is wrong twice. Nothing in the test suite asserted stacking
order; it does now.

### Correction: the two-shift hypothesis is CONFIRMED, not refuted

An earlier note in `normativeHarness.test.ts` offered the shift basis as a
candidate explanation, and the leg-by-leg data was read here as refuting it,
on the grounds that a shift mismatch would show up uniformly across all four
legs. **That reasoning was wrong and the clause says so plainly.**
СНиП 1.04.03-85* (Общие положения, cl. 19), the Soviet parent of this table,
was read verbatim:

> «выполнение строительно-монтажных работ основными строительными машинами в
> две смены, а остальных работ — в среднем в 1,5 смены»

Main machines on **two** shifts, other works averaging **1.5**. The engine's
rates are single-shift. A single-shift programme measured against this table
*should* sit above 1.0, so the residual 1.11–1.43× is what the shift basis
predicts rather than evidence of a remaining error.

Read the residual as **consistent with** the shift basis, not as explained by
it: proving the latter needs the shift split per trade, which the norm does
not publish.

### Also fixed, found on the way

- **`cpmSolver` backward and free-float passes** took only the *first* link
  between a pair of activities. A line-of-balance SS+FF pair therefore got its
  float and criticality from source-file ordering: the same pair reported total
  float 15 and "not critical" one way round, 0 and "critical" the other. Dates
  were unaffected, which is why it was invisible.
- **`recovery.ts`** looked its link up by predecessor id while iterating, so it
  could mutate a different link than the one it was reporting on.
- `STRUCTURE_CYCLE_DAYS_PER_FLOOR.PRECAST_CONCRETE` is **dead code** — it is
  never reached for the precast network, because `CYCLE_RULES.PRECAST_CONCRETE`
  keys ST3 and F2 and never falls through. Left in place and documented rather
  than "fixed" by an edit that would do nothing.

### Still open

- The `Dependency` table is `@@unique([predecessorId, successorId])` with no
  link type, so it **cannot store a line-of-balance SS+FF pair**. Latent today
  (the current network contains no duplicate pairs) and a hard blocker on any
  future flow encoding.
- The 5-storey brick-versus-monolithic ordering now holds by **one working
  day**. Recorded as a deliberate assertion so a flip is caught.
- ~~Existing projects keep their stored `perLocation` value.~~ **Done** -
  `perLocation` is now nullable (migration
  `20261215120000_per_location_nullable`). Null means "nobody has said" and
  the engine decides; `true`/`false` stay a planner's explicit choice. The
  three existing rows were read before the backfill was written: all held
  `false`, none by choice (the old column defaulted to false and the
  new-project form had no control for it), the two five-storey projects carry
  no baseline, and the only approved baseline belongs to a single-storey
  warehouse for which the engine's answer is `false` anyway. No stored
  schedule changed and no approved baseline was touched. Measured on the real
  data afterwards, BAL-PHA-001 goes from 1,273 to 832 working days at its own
  stored `crewsPerTrade=1`, and per-location is shorter at every crew count
  tried (1, 2, 4, 6).
- `MIN_FLOORS_FOR_FLOW = 3`, `STACK_WIDE_PHASES` and `STACK_FLOWS_UPWARD` are
  registered assumptions, not published figures.
