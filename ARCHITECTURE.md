# Synchro Observatory — Architecture & Roadmap

## Core Principle

Synchro is an observatory OS, a temporal perception interface, a cinematic sky instrument, a symbolic + astronomical sky engine.

## Current Priority

Stabilize before adding layers:
- coordinate pipeline
- display transform
- zodiac transform
- stable render architecture

## Critical Architecture Task

Build centralized display coordinate pipeline:
## Sky Frame Modes

Two modes — both architecturally correct:

**Observer Mode** — ASC fixed left, stable horizon, embodied orientation
**Celestial Mode** — rotating astronomical horizon, true celestial geometry

Implementation rule: centralized `getDisplayLon()` / `getDisplayPoint()` — NOT SVG group rotate, NOT mutating lonXY.

## Phase Roadmap

**Phase 1** — Core pipeline (coordinate + display + zodiac transforms)
**Phase 2** — Cosmogram (aspects, houses, Placidus, ASC/DSC/MC/IC polish, optional bodies)
**Phase 3** — Real sky expansion (constellation lines, ecliptic, meridian, parans)
**Phase 4** — Cultural layers (Egyptian, Maya, Jyotisha, etc) — only after stable engine

## Atmosphere States

Not "themes" — states of the atmosphere of time:
- **Day** — airy pale blue, cold light, white amber horizon
- **Dusk** — purple + rose + amber, cinematic haze
- **Night** — deep navy, near-space, transparent cosmogram

## UI Rules

- cosmogram center never black — glass-like hub
- wheel interior dissolves into background
- no upside-down labels
- no detached coordinates
- real sky panel is the primary atmosphere carrier

## Astronomical Engine Strategy

### Core: our own calculation in `astronomy`
Primary backend for all calculations, from the ephemeris DE441 of JPL (see "Our own ephemeris" at the end):
- planets, Moon, Sun
- sidereal/tropical zodiac
- houses, ASC/MC
- aspects, parans

### Validation references
- Stellarium — golden test comparisons (longitude, RA/Dec, alt/az, Moon phase)
- NASA Horizons — high-precision cross-check

### Real Sky inspiration from Stellarium
- atmosphere, horizon, twilight logic
- constellation lines and star catalog (RA/Dec, proper motion, magnitude)
- refraction / extinction / visibility modeling
- rise/set/culmination

### Future: Premium Accuracy Mode
- atmospheric refraction corrections
- heliacal visibility with magnitude + twilight + Moon phase

### What Synchro is NOT
- Not a Stellarium clone
- Not copying Stellarium rendering
- Synchro is its own engine, validated against external references

## Accuracy Policy

### Confidence Zones

| Zone | Range | Backend | Notes |
|------|-------|---------|-------|
| Modern | 1550–2650 CE | JPL DE441 | Max confidence, cross-validate with Stellarium + NASA Horizons |
| Historical | 4000 BC–2999 AD | JPL DE441 | Reliable, but the turning of the Earth is uncertain by hours in the oldest times |
| Deep Time | outside above | none | No data on the server |

### Core Principle
**Synchro should never silently degrade.**

If date range or calculation confidence changes, the UI must reflect it:
- Modern range → no indicator needed
- Historical range → subtle "Historical model" note
- Deep time → visible "Deep-time model" indicator

### NOT like Time Nomad
No artificial "1500 CE limit".
Synchro is a serious time instrument — 4000 BC to 2999 AD available,
with honest confidence labeling per zone.

### Validation Pipeline
1. Primary: `astronomy` with JPL DE441 (always)
2. Cross-check: Stellarium golden tests
3. High-precision: NASA Horizons (spot checks)

## Current Development Priority

### NOW — RealSky Foundation

1. **Star projection** — stars rotate as sky dome (useStarFieldProjection)
2. **HYG star field** — real stars with magnitude, alt/az, visible flag
3. **Constellation lines** — IAU lines + labels + toggle
4. **Immersive Sky v1** — atmospheric gradient, horizon glow, bright star halo, depth

### NEXT — Cosmogram

5. Aspects (major + minor)
6. Houses (Placidus)
7. Chiron, Lilith, Nodes
8. Observer/Celestial mode (coordinate pipeline)

### LATER — Cultural layers

9. Parans, heliacal events
10. Egyptian, Maya, Jyotisha
11. Arabic cycles, decans

### The milestone that matters

Not "when houses are done."

When someone opens RealSky and thinks:
"This looks like the sky outside my window."

That is when Synchro becomes something different.

## Known issue — RealSky planets during Play

RealSky planet positions (alt/az) do not advance during Play.
Cause: server /sky fetch is frozen during playback (Play drives seekDt, not
selectedDt) to avoid the fetch-storm + animation-collision that made the
zodiac wheel jitter. Stars advance correctly because they are projected on the
frontend from masterTime via LST (useStarFieldProjection); planets still read
server-provided alt/az, which are not recomputed while fetch is frozen.

During manual scrub planets DO advance (server returns fresh frames per commit).

A frontend ecliptic->alt/az reprojection (usePlanetProjection) was attempted and
reverted: it produced an azimuth-reference mismatch (planets drifted sideways)
and fought lerpAngle on large steps. Do not reintroduce frontend planet
projection without first reconciling the azimuth convention against the server.

Next task — RealSky planets during Play:
  Implement a safe server throttle (fetch /sky every 1-2 s during Play) so planet
  alt/az come from the backend, advancing in sync with the locally projected
  stars, without returning the wheel jitter.

## RESOLVED — RealSky planets during Play (playCheckpoint throttle)

The known issue above (planets static on RealSky during Play) is resolved.

Solution: a playCheckpoint state in App.jsx. While isPlaying, a 1500ms timer
copies the current seekDt into playCheckpoint; useSkyData is fed
(isPlaying ? playCheckpoint : deferredDt). Stars keep riding the fast masterTime
via local LST projection; planets receive accurate alt/az
checkpoints from the backend roughly every 1.5s. No frontend alt/az projection.

Backend GET /sky confirmed to fire ~once per 1.5s during Play (verified in
dev.sh logs), so this did not trade the freeze for a fetch-storm.

Planet motion on RealSky during Play is intentionally discrete (steps per
checkpoint, not interpolated). At 1.5s cadence this is imperceptible for planets
(Venus/Jupiter move negligibly per step) and is astronomically correct.

Minor known issue (low severity, deferred):
  The Moon glyph on the zodiac wheel may briefly wobble at the moment Play is
  stopped, due to lerpAngle choosing a shortest-path arc on the final frame
  transition. Cosmetic, sub-second, only on stop. Do NOT touch lerpAngle to fix
  this without a dedicated session — it has caused regressions before.

# RealSky Architecture Principles

## Source of Truth Separation

Synchro separates astronomical truth from perceptual rendering.

The backend is the source of truth for:
- Sun
- Moon
- planets
- houses
- aspects
- parans
- heliacal events

The frontend is responsible for:
- star-field projection
- local sky rotation
- smooth motion
- atmosphere
- visual perception
- sky-state rendering

Planetary objects must not be re-computed on the frontend. Their astronomical
truth remains on the backend.

## RealSky Is Not a Stellarium Clone

RealSky is not designed as a complete astronomical coordinate renderer.
Its purpose is not only to answer:
  Where is the object?
Its purpose is to answer:
  How does this moment of sky look and feel to a human observer?

## Astronomical Realism and Perceptual Realism

Synchro uses two complementary layers of realism:

1. Astronomical Realism — coordinates, time, objects, and ephemeris data must
   remain accurate.
2. Perceptual Realism — atmosphere, twilight, horizon glow, sky brightness,
   object visibility, contrast, and human visual perception determine how the
   sky is rendered.

Perceptual layers must never fake astronomical geometry. They reveal it through
the conditions of human seeing.

## RealSky Principle

RealSky does not render everything astronomy knows.
RealSky renders what a human observer can plausibly see.

A star may exist mathematically but disappear visually because of:
- daylight
- twilight
- Moon brightness
- atmospheric brightness
- horizon haze
- low altitude
- perceptual contrast limits

Therefore, star density is not a manual decoration parameter. It is derived from:
  Sky Brightness -> Limiting Magnitude -> Star Visibility

## Constellation Lines and Visibility

Constellation lines must be visibility-aware.
A constellation segment should know the visibility state of both endpoint stars.
Atmosphere V1 must not create floating or disconnected constellation lines when
one or both endpoint stars are no longer visually visible.

Recommended rule:
- both endpoint stars visible -> full line
- one endpoint visible -> faded or partial line
- both endpoint stars hidden -> line hidden

This keeps constellation rendering consistent with perceptual sky realism.

## Current Task Order

1. Constellation Lines
2. RealSky Atmosphere V1
3. Houses
4. Aspects

## Deferred / Do Not Touch Now

The following areas are intentionally deferred until the RealSky foundation is
stronger:
- Observer Mode
- Moon wobble on STOP
- lerpAngle cleanup
- coordinate pipeline refactor

The current RealSky foundation after commit 2ace059 is stable and should not be
destabilized by low-priority architectural work.

## Constellation Lines V1 — DONE

Source: Stellarium "modern" (formerly "western") sky culture constellationship.fab,
the same file as in Stellarium 24.4, where its licence is CC BY-SA 4.0
(skycultures/modern/info.ini). The credit is `components/SkySources.jsx`. Converted to
frontend/src/data/constellations_v1.json: {"Con": [[hipA,hipB],...]} — 88
constellations, 674/676 segments covered by stars_v1.json (99.7%; 2 dropped in
CMa, endpoint stars fainter than mag 6.5).

Rendering: pure visual layer in VisibleSkyMap beneath the star field. Reuses
already-projected starField (hip -> x/y); no new astronomy on the frontend.
Style: strokeWidth 0.5, rgba(150,170,200), opacity 0.28 full / 0.13 dimmed
(one endpoint below horizon), pointer-events none, no labels.
Visibility rule: both endpoints above horizon -> full line; one -> dimmed;
none -> hidden. Seam-wrapping segments (|x1-x2| > VW/2) are skipped in V1.
When Atmosphere V1 lands, visibility should switch from alt>0 to the
limiting-magnitude pipeline — geometry stays unchanged.

Star name labels on RealSky were removed (perceptual realism: an observer sees
figures, not text). Future "Star Labels" becomes its own independent layer.

## Known issue — SystemsDropdown toggles inert (pre-existing)

Clicking Planets/Stars/Constellations rows in SystemsDropdown closes the panel
without toggling anything (predates Constellation Lines work). Likely the
outside-click-close handler swallows the row click before onToggle fires.
showConstellations is correctly wired in App (VisibleSkyMap gets
showConstellations ? lines : {}), so the toggle will work as soon as the panel
is fixed. LayerPanel.jsx is a dead decorative component (no onClick, not
rendered from App) — candidate for removal or unification with SystemsDropdown.
Fix in a dedicated session; do not mix with feature work.

## Git Workflow

Current workflow: work directly in main for small and medium verified changes.
Use feature branches only for risky multi-session refactors, coordinate pipeline
changes, deployment-sensitive experiments, or when additional collaborators join
the project. Never commit broken states to main.

Examples requiring a feature branch:
- coordinate pipeline refactor
- Observer Mode
- houses in RealSky
- parans engine
- new projection engine

Examples that go directly to main (verified before commit):
- visual tweaks (opacity, stroke, sizing)
- new data layers (star labels, constellation names)
- adding UI toggles
- documentation updates

Note: the wheel wobble on release applies to BOTH Play stop and slider mouseup
(same lerpAngle final-frame mechanism). Pre-existing, low severity, deferred.

## Planned task — Planet smoothing on RealSky (designed, not started)

Problem:
  RealSky planet positions update via discrete backend checkpoints (~1.5s
  during Play and drag) and look stepped, while the star field glides at
  ~30fps. Raising star projection rate did not change perceived smoothness —
  the bottleneck is planet stepping, not star rate.

Goal:
  Interpolate planet alt/az on the frontend BETWEEN two consecutive backend
  checkpoints, so planets visually glide. Endpoints of every interpolation
  segment are authoritative backend values — the frontend never
  invents positions, it only blends between two server truths.

Source of truth:
  Backend checkpoints remain authoritative. This is NOT frontend ephemeris
  (cf. the reverted usePlanetProjection) — no ecliptic->alt/az math on the
  frontend, only linear blending between served alt/az pairs.

Do not touch:
  - backend
  - coordinate pipeline
  - Observer Mode
  - frontend ephemeris of any kind

Caution zone:
  Implementation lives next to useInterpolatedSky / lerpAngle. Azimuth blending
  must handle the 0/360 wrap WITHOUT reusing lerpAngle blindly (its
  shortest-path choice caused the Moon wobble). Consider a dedicated
  short-arc blend for alt/az with a max-delta guard: if the checkpoint gap
  exceeds a threshold (fast scrub), snap instead of glide.

Acceptance:
  - planets visually glide between checkpoints during Play and drag
  - final positions exactly match backend on stop/release (no drift)
  - no new jump or wobble on stop/release
  - zodiac wheel behavior unchanged
  - GET /sky cadence unchanged (~1.5s)

Dedicated session. Likely main (small/medium) unless it grows — then branch.

## Symbols of planets, signs and aspects

- `frontend/src/data/astro_glyphs.json` is made by `tools/build_glyphs.py`, where each symbol is written as lines and arcs of one width with round ends.
- They are our own, drawn from the traditional forms and not traced from any font, so that the site owes nobody a credit for them.
  To add or change one, edit its lines in the tool and run it. Do not take outlines from a font.
- The page fills the outlines, so a symbol has the same look in SVG and on a canvas, and the glow of a chosen one follows its edge.

## Languages

The code is written in English, and the English text is the key to its translations. `frontend/src/i18n/<language>/*.json` have them.

- `src/i18n/jsx-runtime.js` builds the page in place of React's own function and translates texts and labels on their way to the screen, so most components
  know nothing about languages. Names in the code (`'Sun'`, `'trine'`) stay English, and must be compared before they are translated.
- A sentence with something in it is written as t`${planet} in ${sign}` and is under `{0} in {1}` in the files. Text on a canvas, and pieces that are put
  together by hand, need `t()` too. In a translation `{1:in}` takes `Aries@in` in place of `Aries`, and `{0|год|года|лет}` is the word for the number.
  `t('Close@view')` is for an English word with more than one meaning.
- **Every new text needs a translation.** `npm run texts` in `frontend` lists what is missing. Words that it cannot find by itself are in
  `also-shown.json`, and those that nobody sees in `not-shown.json`.
- A new language needs its folder and a line in `LANGUAGES` in `src/i18n/index.js`, and names of people and places: `tools/build_names.py` gets them
  from Wikidata into `data/names`, and `names.py` puts them into the answers of the server (`lang=ru`) and finds people and cities by them. What has no name stays in English.
- The language is that of the browser until another is chosen. A change loads the page again; `utils/keptChart.js` keeps the chart meanwhile.
- Arabic is written from right to left (`rtl` in `LANGUAGES`, `dir` on the page). So classes say `ms-`, `me-`, `text-start`, `end-0` and the like, not
  left and right. Pictures, maps and sliders are not turned round, and time runs from left to right everywhere: a row with arrows to the earlier and
  the later has the class `time-row`.
- Share Tech Mono has only the letters of English, so other languages use Iosevka (SIL OFL, `public/licenses`). Names that are Latin in the original,
  such as those on the dials in Prague and Gdansk, and titles of sources are not translated.

## The chart as text

- "Download as text" and "Copy as text" under the wheel give the same text, made on the page by `frontend/src/utils/chartText.js` in the language of the page.
  It has what is on the wheel at that moment: what is switched off in the menus is not in it.
- Every line can be read by itself, without columns, so it can be put into a letter as well. The file is UTF-8 with a mark at its start, for editors that would guess wrong.

## Stars that are off until chosen

- `MORE_STARS` in `sky_engine.py` and `MORE_STAR_FACTS` in `frontend/src/data/facts.js` have the other named stars of the zodiac constellations and Ophiuchus:
  the same names must be in both. The answer has them among `stars` and `star_conjunctions`, and the page keeps them in `hiddenStars` until they are chosen.
- Parans and heliacal risings (`risings.py`) are calculated for the usual stars only.

## Comets and transient events

- `comet_engine.py` adds comets beside `sky_engine.py`, which is not changed. The Sun, the Earth, precession, nutation and
  the ayanamsha are those of `astronomy`, as for the planets.
- One set of orbital elements is not good for other centuries, because planets change the orbit at each return. So
  `data/comets/paths` has states integrated by JPL for each return, and there is no comet where JPL has no orbit.
  `tests/data/horizons_comets.json` checks the places against JPL: about 0.1" now, a few arcseconds in antiquity.
  For reconstructed orbits the orbit itself is much less certain than that.
- `quality` of a passage: `measured`, `linked` (calculated from another return), `predicted`, `reconstructed` (before 1577).
- `data/comets/records.json` is written by hand. A record needs a source that can be opened (`read_in`), its own calendar date,
  the name as in the source and a confidence. Old names go into `terms`, not into the text as if they were modern.
- `celestial_events.py` gives every event the same form. To add novae, supernovae, meteor showers or events on Earth, add a
  function to `SOURCES`; the API needs no change. Each source says how `complete` it is: a statistical study of
  coincidences must take that into account, and there is no such study yet.
- A comet on the wheel takes no part in aspects and cannot be pulled. Magnitudes come from a formula; where it misses
  what was seen by more than 1.5, it is not used.

To add a comet: a line in `COMETS` of `tools/build_comet_data.py`, run it, then the tests.

## People

- `data/people/people.tsv.gz` is made from Wikidata (CC0) by `tools/build_people_data.py`: people with articles in at least 15
  languages, or 8 where the time of birth is known, the best known first. Living people under 18 are left out.
  Asia, Africa, Latin America and Oceania write in few of these languages, so for their people 8 are enough outside sport, and 4 for those
  born before 1900 and for artists (`AFAR` in the tool says which countries these are). With `--add` the tool asks only about people who are not in the list, and `build_names.py --new-people` about their names.
- Where only a decade, century or millennium of birth is known the file says so (`0970s`, `-001400c`, `-002000m`), and where nothing is known
  of the birth, `precision` is `active` (a time at which the person lived) or `unknown` (only the death is known). None of these has a chart.
- `data/people/birth_times.tsv` has the times of birth from the Open Gauquelin Database. It is a file of its own because of its
  licence (CC BY-SA 4.0). A record is used only when the name and the day of birth agree with Wikidata and nobody else fits.
- Astro-Databank must not be copied: its terms ask for a paid licence. A licensed import can be another file beside `birth_times.tsv`.
- `data/people/proposed_births.json` is written by hand: people whose date of birth nobody knows for certain (Jesus, Buddha, Plato), with the dates that
  others have proposed and the source of each. They get one chart for each date (`?person=Q302.molnar`) and none without a choice. These
  dates replace the one in `people.tsv.gz`; whoever is not in that file needs all the columns here and is listed first.
- `people_search.py` unpacks all three into `data/people.sqlite`, as `city_search.py` does; the row number is the place by fame.
- Whole dates are Gregorian at all times, also in the files. `calendar` says what the source had: `julian`, `gregorian`, or `doubtful`
  for one marked as Gregorian before October 1582, which is read as Julian. Dates without a day are as in the source and get no chart.
- An unknown time is never filled in. The chart is calculated for midday, `timeUnknown` goes with the moment, and the page then has
  no Ascendant or houses, an arc for where the Moon can be, and no aspects of the Moon.
- Charts that a person saves (`frontend/src/utils/people.js`) stay in the browser's own storage. Their names never leave it; the server
  gets only the date and place, as for any chart.
- Addresses: `/people`, `/cosmogram?person=Q937`, and with `&transits=1` the transits of today around that chart.

- Whoever is on the wheel stands by name in the line at the top (`ChartLine.jsx`). The cross beside the name (`clearPerson`) takes the person off, with the transits, returns or progressions of that chart, and shows the sky of
  now in the person's own city; of a synastry the other one stays. It never deletes a saved chart, and it cleans the address, or else whoever was cleared would be back after a reload.
- A click on the name tells about the person or event (`AboutChart.jsx`) in the small window beside the wheel, and over the page on narrow screens. It opens by itself when a chart is chosen. Nothing of this stands above the wheel, at Olga's
  wish, as that made the wheel smaller. The window has the sources and licences, and says when a date is only a hypothesis; keep them there.

## Events of history

- `frontend/src/data/history.json` is written by hand and is a part of the page, so `/events` needs nothing from the server. To add an event,
  put it in its place in time, with the page where its time was read as the `source`.
- `local` is Gregorian like all dates in the code; `offset` is the clock that the source counts by, which is not always the one of the place
  (Moscow time for the launches from Baikonur, Central European Time for the German surrender). Before time zones it is the mean time of the place.
- `time` is `known`, `about` or `unknown`. An unknown time is midday, and the chart is drawn as for a person without a time of birth.
- `/cosmogram?event=gagarin` opens the chart. On that page an event takes the place of the person (`findEvent`).
- Events of nature have groups of their own (`NATURE_GROUPS` in `frontend/src/utils/history.js`): earthquakes and tsunamis, volcanoes, storms, El Niño and La Niña, unusual
  phenomena. An earthquake stands at its epicentre, a storm where and when it came ashore. The page says that the charts are no proof that planets cause such things; keep it so.
- `frontend/src/data/climate.json` has El Niño and La Niña by months: every one since 1950 whose peak in the Oceanic Niño Index of NOAA (public domain) was at least 1.5 °C. The first and last month are
  the middle ones of the first and last three-month season. One without `end` still goes on: when it is over, add `peak` and `end`, and check `index` again. The 2026 one was entered in December 2026.
- An event that lasted has `stages` (beginning, peak, end), buttons that move the wheel. In `history.json` that is the field `last`.

## Parallels and contraparallels

- `declination` of the planets and nodes is counted from the true equator of the date, so it is the same in both zodiacs.
- `declination_aspects` in the answer of `/api/cosmogram` has the parallels (same side of the equator) and contraparallels
  (opposite sides) within 1°. They have two declinations instead of an angle. The South Node mirrors the North Node and is left out,
  and so are the angles and calculated points. Transits are compared on the page (`frontend/src/utils/transits.js`).
- They are off until switched on in the Aspects menu, and are drawn as their symbol: a double line, for a contraparallel with a stroke across.

## Orbs

- Every aspect has an orb of its own from 1° to 20°, chosen in the Aspects menu, separately for one chart, transits and a synastry. The heading of each group
  sets all of its aspects at once, and "Usual orbs" brings back those in `USUAL_ORBS` (`frontend/src/utils/orbs.js`).
- The page works out all aspects from the longitudes and declinations of the server (`chartAspects`, `transitAspects`). For one chart the usual orbs are
  those of the server, so its `aspects`, `minor_aspects` and `declination_aspects` say the same.
- With wide orbs a pair can be within reach of a few aspects. Only the closest major one counts, and the closest of the minor ones that are switched on (`onlyClosest`).

## Calculated points

- `points` in the answer of `/api/cosmogram`: Black Moon Lilith (mean and true), Selena, the Parts of Fortune and Spirit, the Vertex.
  Nothing stands in the sky at them, so they are not among `planets`, are off until switched on, and stay half transparent.
- Lilith is reckoned in `astronomy/places.py`; the true one, from the path of the Moon at the moment, is checked against JPL Horizons in the tests.
  Selena is not a real body: its even motion, two numbers, is the convention that astrological programs share. We first met it in `seorbel.txt` of
  Swiss Ephemeris and found no other published source; it is the only thing on the site known from there.
- By night the Sun and Moon change places in the Parts of Fortune and Spirit; night is when the Sun's centre is below the horizon.
- `needs_place` marks those counted from the horizon. They are not there in the World view or without a time of birth.
- Their only aspect is the conjunction, calculated on the page (`frontend/src/utils/points.js`) with an orb of 3°, or the orb chosen for conjunctions.
  With transits they belong to the birth chart.

## Lunar mansions

- `mansions.py` adds `mansions` to the answer of `/api/cosmogram`: the 28 xiu of China and the 27 nakshatras of India. Both are tied to stars, not
  to an ayanamsha, and are off until switched on in the Lunar mansions menu.
- China: the system of the Han dynasty. Each mansion begins at its own star and is counted along the equator, so the edges on the wheel are where the
  hour circles of these stars cross the ecliptic. The widths of about 100 BC in the Huainanzi and the Han shu check the choice of the stars (`tests/test_mansions.py`).
  Until December 2026 the table had other stars, from a later list, for Xin, Kui, Zi and Shen. An older system, ascribed to Gan De, is left out: not all its stars are known.
- Zi has had no width since the 13th century, when precession moved its star past that of Shen. Its character is then not on the wheel, as in any mansion too narrow for it.
- India: counted from beta Delphini, the star of Dhanishtha, as the Vedanga Jyotisha begins its circle. That text has equal parts; the unequal ones are those of Garga.
  Taking the same beginning for Garga is our choice: the table in Sewell and Dikshit counts his parts from 0° Aries, a later custom.
- With the equal parts 22 of the 27 chief stars stand in their own nakshatra, with those of Garga 18. The card says where the others stand. Which star is the chief one is disputed for some.

## Egyptian decans on the wheel

- A ring in the Zodiac menu, off by default: three decans of 10° in each sign, of whichever zodiac is chosen. `utils/faces.js` has them, and they go through the
  code as one more ring of `shownMansions()`, so clicks, cards and the chart as text work as for the lunar mansions. The server knows nothing about them.
- They are the later tradition: the stars of the hours were joined to the signs in the time of the Ptolemies. The names are those of Hephaistio of Thebes (I.1, 5th century),
  checked in the ZODIAC Glossary, save for Aquarius and Pisces, which follow R. Schmidt's translation (1994). Chontare and Sesme occur more than once in his list.
- Only Sothis, the first of Cancer, is said to be a decan of the Egyptian night window (Sopdet); the two lists differ, and the others are not matched.
- The planet of a decan, its face, goes in the Chaldean order from Mars in the first of Aries.

## The hall of ancient skies

- `/ancient-skies`, "Ancient skies" in the upper row of the cosmogram: the eight old instruments side by side, from the oldest to the youngest, each set for the chart. It is the only
  way to them; before, they were in the Zodiac and Lunar mansions menus. `utils/ancientSkies.js` is the list, `components/AncientSkiesHall.jsx` the page.
- It is a dialog over the cosmogram, which stays mounted under it, and so are the windows (`/ancient-skies/maya-calendar`). `hooks/useHall.js` keeps the address, so Back leads from an instrument to
  the hall and from there to the same chart. Opened directly, the address shows the hall for the chart with which the cosmogram would open. New addresses need a rewrite in `vercel.json`.
- The small pictures (`components/HallPicture.jsx`) are drawn by the components of the windows, with `bare` for no words. Only one of them moves at a time, the one under the mouse or else the next
  in turn that is on the screen (`hooks/useRun.js`), at most 30 times a second; none does when the system asks for less motion. What goes by is written under it, and then it is back at the chart.
- The small window beside the wheel (`components/HallBeside.jsx`) begins with all eight in small and at rest, at Olga's wish, so that nobody misses the others. A click shows one of them there, moving, with a way back to all; another opens it large.
- The Gdansk clock is called a Christian astronomical calendar, also at Olga's wish; `short` is its name where there is little room.
- An instrument for which the chart lacks the hour or the place is dim and cannot be opened. In a synastry there is no way to the hall.
- All answers of the server are kept while the hall is open (`useKept`), so a window opens with the year that its picture has.

## The Jyotish chart

- `/jyotish`, "Jyotish" in the upper row of the cosmogram: the chart of the wheel as Indian astrology draws it. It is a dialog over the cosmogram (`hooks/useAddress.js` keeps the address),
  not in the hall of ancient skies, because it is a living tradition and another view of the chart, not an instrument. Not there in a synastry.
- `jyotish.py` gives the nine grahas and the Ascendant in the zodiac of Lahiri, and when the first period began; `/api/jyotish/days` gives the grahas day by day. The two
  zodiacs are 0.8834° apart at all times.
- `utils/jyotish.js` has the rest: houses are whole signs, the Vimshottari periods (years of 365.25 days; some schools take 360), the navamsha, dignities and aspects by house, and the places in the squares.
  In the northern square the houses stand still, in the southern one the signs do. The nodes are the mean ones, as on the wheel; schools differ on their aspects and dignities, so none are given.
- The planets of the birth are inside the square and those of the chosen day around it. The three lines of periods (`components/DashaBands.jsx`) are also the timeline.
- Without the hour or the place, houses are counted from the Moon (Chandra lagna), there is no navamsha, and the window says by how many years the periods can be off.
- Nakshatras are counted here from 0° Aries, as in India today. The ring on the wheel begins at beta Delphini (see "Lunar mansions"), 0.85° before; the window explains it.

## The Chinese Sky window

- Opened from the hall of ancient skies. A star map in the manner of the one cut in stone in Suzhou in 1247: the north pole in the middle, distances from it kept
  true, the hour lines of the 28 mansions, the equator, the ecliptic and the Milky Way. Nothing is copied from the picture; all is drawn from data for the year of the chart.
- `chinese_sky.py` (`/api/chinese-sky`) gives the seven luminaries of old China and bright comets day by day for a year; `frontend/src/utils/chineseSky.js` draws,
  `components/ChineseSkyWindow.jsx` is the window. Uranus, Neptune and Pluto were not known and are left out.
- The constellations are those of Chen Zhuo (3rd century, observed in the Han dynasty), restored by Yang Boshun, from Stellarium (CC BY-SA 4.0). They fit our mansions of the
  Han dynasty: each of the 28 stars stands in the constellation of its mansion (`tests/test_chinese_sky.py`). The map of Suzhou is from the Song, with some figures changed.
- `frontend/src/data/chinese_sky.json` is made by `tools/build_chinese_sky.py`, and keeps the licence CC BY-SA 4.0 of its source. The Milky Way in it is from d3-celestial (BSD).
- The small circle holds the stars that never set in the place, as on the old map. The dashed line is the horizon at the hour of the chart; it does not whirl
  while the days go by, because the same hour is shown on every day. Mansions where a luminary stands are filled.
- Symbols that would cover each other are moved apart, with a dot at the real place.

## The Babylonian Sky window

- Opened from the hall of ancient skies, also when the time is not known. It is the sky of MUL.APIN, two tablets compiled about 1000 BC: `utils/babylonianSky.js` works out the map and what it
  tells, `components/BabylonianMap.jsx` draws it as SVG, `components/BabylonianSkyWindow.jsx` is the window. The days come from `/api/chinese-sky`.
- MUL.APIN has no zodiac of twelve signs. It has a list of 18 constellations (or 17, if the Tails belong to the Swallow) in the path of the Moon, and three paths of Enlil, Anu and Ea.
  The twelve equal signs are some centuries younger; the line "Twelve equal signs" draws them, sidereal by Fagan/Bradley, which agrees with P. Huber's Babylonian zodiac within 0.01°.
- `frontend/src/data/babylonian_sky.json` is made by `tools/build_babylonian_sky.py`, which holds the table of constellations with its sources. The lines between the stars are ours: the
  tablets have no drawings, and those of Stellarium (babylonian_mulapin) are CC BY-ND, so they are not used. Doubtful identifications are dashed and explained. Names whose stars are quite
  unknown (the Wolf, the Fox, the Pig, the Horse, the Stag, Numushda and others) are left out.
- The text gives no borders of the paths in degrees. Ours are where the Sun stands when the text makes it change paths, 45° from the equinoxes, so about 16° from the equator. In 1000 BC
  all but three of the drawn constellations stood in the path that the text gives (`tests/test_babylonian_sky.py`); since then precession has moved many of them.
- The ring is the ideal year of the text: 12 months of 30 days, with the spring equinox on 15 Nisannu. Real months were lunar.

## The year of the Pleiades

- Opened from the hall of ancient skies. The year is a circle, January at the top; the golden arc is the time when the Pleiades are seen, and the slider goes through the ages, 4000 BC to 2999. A button for each
  people sets the place and the year of its source (`utils/pleiadesYear.js`) and lights up the days that it kept. `components/PleiadesDial.jsx` draws, `components/PleiadesWindow.jsx` is the window.
- `pleiades.py` (`/api/pleiades`) gives four days for every 400th year: seen again at dawn, highest at midnight, seen setting at dawn (3° above the western horizon), last seen at dusk. The page reads the years
  between from them. The visibility is that of the Heliacal list, but without the Moon, and with the light of the whole cluster (magnitude 1.6) in place of Alcyone alone (2.85). With it they are hidden for 43
  nights in Boeotia in 700 BC, where Hesiod has 40, and seen in Babylon in 1000 BC on 5 May, where MUL.APIN has the 45th day after the equinox; with Alcyone alone it would be 55 nights and 13 May. So the
  Heliacal list, which takes Alcyone, has their return about a week later.
- The days are Gregorian at all times, unlike everywhere else on the site: the calendar has to keep to the seasons, or its own drift would be mixed with that of the stars.
- Samhain and the Pleiades: they were highest at midnight on 31 October about 500 AD. No old Irish source is known to link them; R. H. Allen (Star Names, 1899) does. The text of the page says so, and it must stay.
  The Aztec new fire is after Sahagún as cited by S. Milbrath, the Huarochirí Manuscript as quoted in later studies.
- Beyond 65° of latitude, and where they do not vanish in the Sun, only midnight is given.

## The Year Animals window

- Opened from the hall of ancient skies, also when the time of birth is not known. A dial with the twelve animals of the Chinese years and, on a spiral of five turns, the sixty years
  of the cycle in the colours of the five elements. `utils/yearAnimals.js` works out the names and places, `components/YearAnimalsDial.jsx` draws, `components/YearAnimalsWindow.jsx` is the window.
- `chinese_year.py` (`/api/chinese-years`) gives for sixty years both beginnings: the New Year, and the start of spring (lichun, the Sun at 315°), which many astrologers use. The New Year is
  the default. It is a day in the calendar of the chart's place; the start of spring is an instant.
- The New Year follows the rules of the calendar (https://ytliu0.github.io/ChineseCalendar/rules.html): the winter solstice is in the eleventh month, the first month without a solar term is a leap month, days
  are those of Beijing until 1928 and of 120° East since then. From 1645 the solar terms follow the true Sun, before that the year is cut into equal parts. Compared with the calendar
  library sxtwl: the same in every year from 1645 to 2099, in 357 of 364 from 1281, and in about four of five from 104 BC to 1280; the others mostly differ by a day,
  some by a month, also because some dynasties began the year in another month. Before 104 BC the dates are only counted back.
- Jupiter stands in its twelve stations of the Han dynasty, which begin at the mansions and degrees given in the Book of Han, chapter 21, and stay with the stars. The first, Xingji, has the
  place of the Ox, and they go against the clock, so Jupiter meets the hand. In the Later Han the years were cut loose from Jupiter and only counted (National Astronomical Observatory of Japan,
  https://eco.mtk.nao.ac.jp/koyomi/wiki/BDBDC6F3BCA1.html).
- The drawings are from OpenMoji (CC BY-SA 4.0), and the dragon from Noto Emoji (OFL): `frontend/src/data/year_animals.json`, made by `tools/build_year_animals.py`, keeps these licences.

## The Prague astrolabe window

- Opened from the hall of ancient skies, when the time and place are known. It is the dial of the Prague astronomical clock (1410), drawn anew as SVG and set for the chart: `utils/astrolabe.js` works out
  the geometry and what the dial tells, `components/AstrolabeDial.jsx` draws, `components/AstrolabeWindow.jsx` is the window.
- A stereographic projection from the north pole, as on the original: the south pole in the middle, noon at the top, east on the left. The horizon and the twilight line (-18°) are circles.
- It takes the year of `/api/chinese-sky`, so time moves without asking the server; `utils/skyYear.js` and `hooks/useYears.js` are shared with the Chinese sky.
- Places are from the centre of the Earth, as in the chart, and the horizon is geometric (no bending of light), so the Ascendant is that of the chart, and sunrise differs by a few minutes from Real Sky.
- Unlike the mechanism in Prague, the hand of the Sun shows true Sun time and not that of the clock, and the Moon is drawn at its real latitude, so at eclipses it is on the ecliptic.
- The dial can be made for the place of the chart or for Prague. Its zodiac is tropical as on the original, whatever the chart has; sidereal can be chosen in the window.

## The Gdańsk clock window

- Opened from the hall of ancient skies, also when the time of birth is not known. It is the calendar disc of the astronomical clock in St Mary's Church in Gdańsk (Hans Düringer,
  1464–1470), drawn anew on a canvas: `utils/gdanskClock.js` works out what is on it, `utils/gdanskPainter.js` draws, `components/GdanskClockWindow.jsx` is the window.
- The rings and the new moons follow L. Gislén and W. Orchiston, Journal of Astronomical History and Heritage 25 (2022), 75–82: 365 days, Sunday letters, Roman dates,
  Cisiojanus, four rings of 19 years with golden number, hour and minute of the mean new moon, feasts, the Sun, and the small disc of 76 years in the middle.
- The original has 940 new moons for 1463–1538. The same reckoning (Alfonsine month, 19 January 1463) gives them here for the 76 years around the chart. The text beside the disc
  compares them with the true new moon. The places of the Sun and Moon come from `/api/chinese-sky`, as for the astrolabe.
- Dates are in the calendar of the page. 28 and 29 February share a place, as the disc has 365.
- Not as on the original: the names of the months, the Moon in the middle (the Virgin Mary is there), and the rays and dots for the cycles of 28 and 19 years. The feasts are those that the verse
  stands for, not a copy of the disc. The lunar letters are left out, because their use is not described in the source.

## The Maya calendar window

- Opened from the hall of ancient skies, also when the time of birth is not known. `utils/maya.js` is the calendar, `utils/venusCycle.js` Venus, `components/MayaPictures.jsx` draws the
  three views (Wheels, Long Count, Venus) and `components/MayaWindow.jsx` is the window. Everything is worked out in the browser, without the server.
- The Long Count is tied to our calendar by the GMT correlation 584283, which the K'iche' day keepers still use. Some scholars take 584285, two days later. Modern inventions
  (Dreamspell) are left out. A day is taken from midnight to midnight, because it is not known for certain when the Maya began it.
- The wheels are true to scale: 13 and 20 teeth turn against each other and against a wheel of 365, of which only the edge is seen. Going by years keeps the day of the 365.
- After 13.0.0.0.0 in 2012 the count goes on with 13.0.0.0.1, as an inscription in Palenque counts beyond it. Before 3114 BC it is that of the world before, as in the Dresden Codex.
- Venus: the band has the 236, 90, 250 and 8 days of the Dresden Codex. The line inside is the real distance of Venus from the Sun, from the orbits by Standish (JPL). A cycle is
  taken to begin 4 days after Venus passes between the Earth and the Sun; the true first rising depends on the place and the season (`risings.py`).
- `data/maya_glyphs.json` is made by `tools/build_maya_glyphs.py` from the Maya font of George Douros (free for any use, `public/licenses/maya-font.txt`). The meanings of the days are
  those of the K'iche' day keepers Komon Tohil, published by the National Museum of the American Indian.

## The Egyptian night window

- Opened from the hall of ancient skies when the time is known. Nut, the sky, bends over the Earth; the 36 decans go by below her, and the Sun goes through the twelve hours of the
  night in her body, as in the Book of the Night. `utils/decans.js` works out the night, `utils/nut.js` has the figure, `components/NutSky.jsx` draws, `components/EgyptWindow.jsx` is the window.
- The names, meanings and order of the decans are those of the star tables on coffin lids of about 2100 BC, the "T" list of the Ancient Egyptian Astronomy Database (McMaster University).
- Only Sopdet (Sirius) is certain. Khau (Pleiades) and Tjemes en Khentet (Antares) are probable; four more are proposals of J. Lull, Aula Orientalis 36 (2018), 257–277. These stand where
  their stars are, with precession and proper motion. All others are put at even steps between them, so that they rise in that order over Luxor. The window says for every decan how sure it is.
  A check on the order: at Thebes in 2100 BC these stars rise within 13° of where steps of 10° from Sirius would put them.
- The twelve golden decans are the last one to rise before dawn (Sun at -12°, our choice) and the eleven before it. The hours in the body are twelfths of the time from sunset to sunrise, a later custom.
- A click on a star tells which decan it is, which hour of the night it marks and when it rises. The number of the hour stands beside each golden star.
- The places of the Sun come from `/api/chinese-sky`. The east is on the left, as in the chart.
- The line "Sah, our Orion", and the four decans of Orion, open another picture in place of Nut: Osiris over the real stars of Orion and Lepus, with the
  Belt as his crown (`utils/sah.js`, `components/SahSky.jsx`). The stars follow K. Locher (Turin congress, 1993, 279–284), checked against a published redrawing of
  his figure and a list of its stars, not against the paper itself. It is one scholar's proposal, and the window says so. The outline is our own.
  North is up, whatever the hour; only the line on the left tells whether he is over the horizon.

## Synastry

- "Synastry" beside "Transits" on the cosmogram: the first person is the birth chart (`natal`, inside the ring, with its houses and
  angles), and the chart of the second one (`natal.second`) takes the place of the transits outside. The server only calculates two charts.
- The aspects go between the two people, from the outer planets to the inner planets and angles (`transitAspects`), with an orb of 3° unless
  another is chosen. "Swap the two" shows the houses and angles of the other person.
- Nothing moves in time, so there is no timeline, no search for eclipses and the like, and planets cannot be pulled.
- `PersonSearch.jsx` finds saved charts and known people for each row of the form. Without a time of birth the Moon of that person has
  its arc and no aspects, in either ring.
- Address: `/cosmogram?person=Q37463&with=Q7186`; the first is inside.

## Progressions and solar arcs

- "Forecasts" in the switch above the wheel is a list (`MovingChoice.jsx`) of what moves around the birth chart: the transits, its secondary progressions
  (a day after the birth for a year of 365.2422 days) or its solar arc directions (everything moves on by the arc of the progressed Sun).
- `directions.py` works them out: `/api/cosmogram` with `birth` and `directed` adds `directed` to the chart of the day. On the page
  `chartOnWheel` puts its planets on the wheel; `data` stays the sky of the day, for the weather, Real Sky, eclipses and the rest.
- The Midheaven moves by the solar arc in longitude. The progressed Ascendant is the one that belongs to that Midheaven at the place of birth, the
  directed one moves by the arc. They stand among the moving planets as "Progressed ASC" and so on, and make all aspects to birth planets.
- Usual orb 1°. No comets and eclipse symbols; planets moved by solar arc have no declination, so no parallels. Without the hour of birth
  there are no angles, and the moving Moon gets an arc and no aspects.
- Pulling a planet moves the date; in progressions only the Sun to Mars, as slower ones would need thousands of years.
- Address: `/cosmogram?person=Q937&transits=progressions` or `solar_arc`.

## Returns of Saturn, the Sun and the Moon

- "Saturn return" at the top left of the wheel (`ReturnChoice.jsx`, `ReturnList.jsx`) moves time to the moment when the planet is back at its place in the
  birth chart. The arrows go from one to the next, and the list has those of a life, or for the Moon of a year.
- `returns.py` finds them: `/api/return` the nearest one, `/api/returns` all within a time. Around a station Saturn passes its place up to three times;
  those have one number, and `pass` and `passes`. The number is that of whole circles since the birth, so that of the Sun is the age.
- The place is that in the zodiac of the chart. Sidereal and tropical returns of the Sun drift apart by about 20 minutes a year.
- In "One chart" the return stands alone, with houses for the place of birth; in "Transits" it stands around the birth chart. Changing between the two
  keeps the return, and the form stays with the birth. Without transits the birth is the moment the chart was calculated for (`origin`).

## Life periods

- "Life periods" at the end of the "Forecasts" list: the transits of Saturn, Uranus, Neptune and Pluto to a birth chart on a strip of years (`LifePeriods.jsx`; beside the wheel in
  `PeriodsBeside.jsx` with 4 years, large in `PeriodsWindow.jsx` with 12). It needs a birth chart, so it switches transits on. A click on a date moves the chart there and lights the aspect up.
- `periods.py` (`/api/periods`): a period goes from the first day within 1° of the exact aspect to the last one, with all the passes that the retrograde motion makes, so three passes are one period.
  `visits` are the times within the orb, `passes` the exact moments, and `nearest` stands for them when the planet turns back before the exact place.
- As on the wheel, the angles take part only in conjunctions. Without the hour of birth the Moon and the angles are left out. The zodiac is that of the chart, so the Saturn return is at the same moments as in `returns.py`.
- An answer for 30 years takes the server 1 to 2 seconds, most of it for the nutation. So the page asks for one at a time, and not for years that are only passed by.
- What the planets mean: `data/archetypes.js`, shared with the ages of history, and `data/facts.js`. The words are ours, after ideas of Grof and Tarnas. Keep them to the theme of a time: no events foretold, nothing
  about anybody's mental health, and no text from their books. The ages in `utils/periods.js` are checked in `tests/test_periods.py`.

## Japanese years

- "Japanese years" at the end of the "Forecasts" list: the heavy years of a life in Japan (`JapaneseYears.jsx`, beside the wheel and large; `utils/japaneseYears.js` counts, the server is not asked). It is set for the birth chart, or for the one
  chart on the wheel, and is not there in a synastry. Twelve years stand in a row, so that daisakkai is always in the same three columns.
- Yakudoshi are the dangerous ages: 19, 33, 37 and 61 for women, 25, 42 and 61 for men, with the year before and after; 33 and 42 are the greatest. Lists differ: Wikipedia leaves out 61 for women, and the window says so. Ages are by the old count,
  one at birth and one more every New Year. We take 1 January, as the shrines' tables do, not the old lunar New Year or setsubun. The data do not say who is a woman or a man, so that is chosen, and the choice is remembered.
- Daisakkai is from the Six-Star Astrology of Kazuko Hosoki. The day of birth in the count of sixty gives the star (1–10 Saturn, 11–20 Venus, 21–30 Mars, 31–40 Uranus, 41–50 Jupiter, 51–60 Mercury), the animal of the year plus or minus.
  The two animals that are missing from the ten days of the star are its years of halt, for plus and minus; the year before is shadow and the one after is decline. Whoever is born in the own year of halt is called reigo. The year begins on 1 January, as in
  the tables of today; the older way was the start of spring.
- Checked by hand: the day numbers against the table of https://www.plus-a.net/uranai/unmeisu/ for seven years from 1924 to 2004, the years of daisakkai of all twelve kinds against https://www.senjutsu.jp/labo_6sei/hayamihyou, and yakudoshi
  against the list for 2026 of https://www.alsok.co.jp/person/recommend/2300/.

## Voices of the authors

- "Through the eyes of" in the card of a planet, an aspect, the ASC or the MC (`components/Voices.jsx`): Ptolemy, Vettius Valens, Kepler, Jung, Gauquelin, Grof and Rudhyar, one at a time.
  The chosen author stays for whatever is selected next. The texts and the places they are from are in `data/voices.js`.
- Nothing may be put in an author's mouth. Each text needs a work and a place in it, and an author is not in the card where nothing was found. Gauquelin did test the Sun, Mercury,
  Uranus, Neptune and Pluto and found nothing, so the card says that. The results of Gauquelin and of Jung's marriage experiment have a note that they are disputed or explained by chance.
- Jung's experiment compared two charts, so it is shown only in a synastry, for the three conjunctions that came first in its three groups.
- Grof on Saturn with Pluto and Jupiter with Uranus is about times, so it is shown for one sky and for transits, in any aspect, and not in a synastry.
- Grof's four planets are named by their perinatal matrix, and the theory is explained one click away (`theory` in `data/voices.js`), as Olga asked. Checked against his article in Spirituality Studies 1 (1), 2015:
  the stages of birth (p. 14), later experience gathering around the matrices (p. 18), the planets and Tarnas (p. 30). Olga asked to leave out a remark that science does not accept it; "Grof believes" and "in his view" say whose view it is.
- The words are ours. No passages from translations or books under copyright, and nothing about drugs, patients or diagnoses.
- Checked on 29 December 2026 against the text, by a tool that reads the page and answers questions about it: Ptolemy and Valens (full translations by Robbins and Riley), Grof's article, Rudhyar,
  Gauquelin's "Birthtimes", Jung's "Synchronicity" and, in the excerpts of "Jung on Astrology", the seminar of 1932 and § 501–504. From others' quotations or studies only: Kepler's order of the aspects,
  Jung's § 223, 284 and 303, and Gauquelin on the Sun and Mercury. Al-Biruni was left out, as his text could not be reached.

## The cycle of Jupiter and Saturn

- In the cards of Jupiter and Saturn, below the figure of the planet: the great conjunctions joined in their order, as in Kepler's drawing. A click opens the window
  (`components/PairCycleWindow.jsx`) with the phases of the cycle, the ages of the elements and all 353 meetings from 4000 BC to 2999 on a strip.
- `frontend/src/data/great_conjunctions.json` is made by `tools/build_planet_meetings.py` (a few minutes, with the other pairs) from our own ephemeris, so the page needs nothing from the server.
  Build it again when the ephemeris, delta T or the ayanamsha changes; `tests/test_planet_meetings.py` compares them.
- A meeting is the same ecliptic longitude. With three in one cycle the middle one stands for them in the drawing and on the strip, and squares and oppositions can come up to five times.
- An age begins with the first two meetings in a row in a new element. That is our rule; in the tropical zodiac it gives the usual 1603, 1842 and 2020. The sidereal zodiac has other
  ages (earth since 1961, air from 2199), so the window has a choice, which begins with the zodiac of the chart.

## The cycles

- "Cycles" of the upper row (`CycleList.jsx`, beside the wheel in `CyclesBeside.jsx`, over the page at `/cycles` in `CyclesWindow.jsx`) has every two of Jupiter, Saturn, Uranus, Neptune and Pluto,
  with the place of the chart's moment between two conjunctions and an arrow that unfolds the years of the meetings (`MeetingYears.jsx`; a click on one moves the chart), and under "One planet" the figures that are also in the cards of the planets. The cards of Jupiter and Saturn keep their own way to the cycle.
- `frontend/src/data/planet_meetings.json` has the other nine pairs, in the form of `great_conjunctions.json` and from the same tool. It is loaded only when the cycles are opened (`utils/pairCycles.js`);
  the cards load only Jupiter and Saturn (`utils/greatConjunctions.js`). `components/PairNotes.jsx` tells about each pair; its numbers are checked in the tests.
- How sure the dates are: DE406 (1997) and DE441 (2020) of JPL, compared at the meetings, differ by up to 7 days before our era for Neptune and Pluto, 6 for Uranus and Pluto, 3 for Uranus and Neptune,
  less than 2 for the other pairs, and by hours since 1600. The page says so for the first three.
- Neptune and Pluto always meet in the same place, so their figure puts each earlier meeting nearer to the middle (`inward`).

## The spirit of the times

- The third part of "Cycles" (`SpiritOfTimes.jsx`, `utils/spirit.js`): the five great aspects that Jupiter to Pluto have with each other in a chosen year, on a ribbon of 60 years and in a list. An unfolded
  aspect tells what tradition sees in the two planets, when it was exact, and what happened in those years. The year does not move the chart; a click on an exact date or on an event with a known moment does.
  The aspects of Jupiter are short and many, so they are hidden until asked for.
- `frontend/src/data/slow_aspects.json` is made by `python -m tools.build_slow_aspects` (some minutes). An aspect lasts from the first day within its orb to the last one, also when the planets leave the orb for some months in between.
  The orbs are our own choice: 15° for conjunction and opposition, 10° for square and trine, 6° for sextile. They are in the tool and in `utils/spirit.js`, and do not follow the Aspects menu.
  With 15° the conjunction of Uranus and Pluto lasts from 1960 to 1972, the years that Stanislav Grof gives.
- `frontend/src/data/times.json` has wider movements, by years only; the events of people come from `history.json`. It is one list for all aspects, so an event stands under each aspect that lasted then. Do not add events to fit an aspect.
- The page says that the meanings are tradition and not proven fact; keep it so. The texts are our own, not those of Grof or Tarnas.

## Eclipses on the globe

- While there is an eclipse in the chart, a small globe beside the wheel shows where on the Earth it is seen; a click opens a large one
  that can be turned (`EclipseOnEarth.jsx`, `EclipseGlobe.jsx`). In a synastry it is not there.
- `/api/eclipse/earth` (`eclipse_earth.py`) gives only the places of the Sun and Moon every 5 minutes. The page
  works out from them what each point of the Earth sees (`frontend/src/utils/eclipseEarth.js`), so the globe turns without asking the server.
- For a solar eclipse the lines say how much of the Sun's disc (its area) is hidden at most while the Sun is up, and the golden path is that
  of the total or annular eclipse. Day, night and the Moon's shadow are those of the moment shown; the large globe has its own
  play button and does not move the chart. For a lunar eclipse the lines say where the Moon is up for all of the umbral eclipse, or for a part of it.
- The Sun and Moon count as up while their upper edge is seen (centre at -0.833°).
- The outlines of the land are Natural Earth (public domain) from the `world-atlas` package, loaded only when they are needed.

## The Real Sky window (replaces the old RealSky page)

The page that stood at `/`, with its own wheel and panorama, was removed in December 2026. All that is said above about RealSky,
`VisibleSkyMap` and `ZodiacWheel` is about it, and is kept as history. `/` opens the cosmogram, and Real Sky is a window of it.

- `real_sky.py` gives the places of the bodies for 24 hours, one step an hour, and the rotation from J2000 to the equator of the date. The page
  works out from them what is above any place at any moment (`frontend/src/utils/realSky.js`), so time moves without asking the server.
- `frontend/src/utils/skyPainter.js` draws the light (air, Milky Way, stars, Sun, Moon) with WebGL 2, `frontend/src/utils/skyLines.js` the lines and words;
  `frontend/src/utils/skyPicture.js` runs both for the large window (`components/RealSkyWindow.jsx`) and the small sky.
- The Sun and Moon are enlarged in a wide view. Near each other their distance grows by the same factor, so that eclipses look right.
- `tools/build_sky_data.py` builds the stars and constellations of the page from `data/hyg.csv` and `data/constellations_v1.json`.
- `utils/skyHouses.js` has the boundaries of the houses in the sky for each system. The cusps of the chart are where they cross the ecliptic. Those of
  Placidus, Regiomontanus and Campanus stand still over the horizon while the sky turns; Koch, Equal and Whole Sign move with the ecliptic.
- `components/RealSkyBeside.jsx` is the small sky in the column beside the wheel (from 1280 px; on narrower screens the button opens the window). It follows the
  wheel while time runs slowly, and goes from chart to chart when it runs by days or more. It is drawn only when something changes. The choice is kept in the browser.

## The small window beside the wheel

- The upper row begins with People and Events, then come Eclipses, Season, Parans and Heliacal, and then the other pages (`PageLinks.jsx` stands there twice).
- From 1280 px, Season, Ancient skies, Jyotish, People and Events of the upper row open in the column beside the wheel (`besideId` in `CosmogramPage.jsx`, frame in
  `BesideWindow.jsx`), and from there large. On narrower screens they open large at once, or as their own page. One of them is open at a time, above the small sky; an eclipse chosen
  in the row puts its globe first. A click with a key held down still opens the address in a new tab. In a synastry the words are links as before.
- A paran or a heliacal rising turns the small sky to its star or planet (`skyGoal`, `pointed`), marks it with a golden ring, also by day and below the horizon, and follows it while
  time moves, until the sky is dragged. Stars are placed by their longitude and latitude in the chart, so names need not agree with those of the star catalogue.
- The window and the small sky under it fit on the screen together. `BesideColumn.jsx` gives the window the height that the sky leaves (`--beside-room`), its picture or list (`PICTURE`)
  gives way, and the sky is lower while something stands above it. A new window needs one child with `PICTURE` that can be drawn in any size (`hooks/useSize.js`). Below about 720 px of
  height a window scrolls inside.
- `SeasonGlobe.jsx` shows the Earth from the side with the Sun on the left. `utils/sunlight.js` works out the Sun by itself and is set by the exact moments of the server.

## Synchronies

- "Synchronies", the golden button beside the panel with "One chart" and "Synastry" (`TransitBar.jsx`), lists what fell together on the local day of the chart and, below, within 3 days of it, in the sky and on the Earth; nothing further away, and no
  slow aspects or eras: Olga wants it day to day. It follows the timeline (`hooks/useSynchronies.js` asks once the day has rested for 0.3 s). Beside the wheel from 1280 px, large on narrower screens. In a synastry it is switched off.
- `/api/synchronies` (`synchronies.py`; `lat` and `lon` are for the parans): exact aspects without those of the Moon, stations, new signs, phases, solstices, eclipses and perihelia of comets; events from Wikidata (`events_of_history.py`)
  and people (`people_on_days`). The page adds the events of `history.json` (`utils/synchronies.js`), so these are not in the answer. `NEAR` in `events_of_history.py` is the number of days for all of it.
- The order of the sky is Olga's wish (`ORDER`): what is seen in the sky first (eclipses, comets that the naked eye could see, solstices, phases, conjunctions with stars), then many retrograde planets, conjunctions,
  figures of three and four planets, other aspects, the three closest parans of the place, midpoints, new signs, and stations last. What the planets form together (`standing`) counts only within 1°, the closest it comes on that day (of the four aspects that join four planets in a ring, one may reach 2°); four or more of the
  eight planets have to be retrograde (the nodes nearly always go backwards and do not count). Figures and midpoints of Saturn to Pluto alone stand for months and are left out, and so are those with the Moon.
- An aspect has its orb at the moment of the chart beside it, as Olga asked, and the hour at which it is exact in the hint over its name. What planets form together has the smallest orb of the day.
- The weight of an event is the number of Wikipedia articles about it times that of its group, our own choice.
- `data/events/events.tsv.gz` is made by `python -m tools.build_event_data` (asks query.wikidata.org; about 6 thousand events, CC0). `wikidata` in `history.json` names the same event there, so that it is listed
  once: give it to every new event of this file that Wikidata has.
- A click on a name leads to the thing (chart, person, weather, the wheel at the exact moment, or the Wikipedia article), a click on the distance moves the wheel to that day.

## The weather of the day

- `weather.py` answers `/api/weather`; `WeatherMark.jsx` beside the date in the header, `WeatherOfDay.jsx` (small and large window) and `WeatherHours.jsx` show it. It is asked for when the chart rests.
- Calculated and measured weather are never mixed: a model gives a mean for a square of 25 or 100 km, a station may stand 50 km away. Where there is nothing, the page says so.
- **Only sources that allow commercial use, without a key or payment**, at Olga's wish. Checked in December 2026:
  - ERA5 (1940 until about 6 days ago) is CC BY 4.0 since July 2025; the forecast of ECMWF is CC BY 4.0. Both are read from the bucket `openmeteo` on AWS, CC BY 4.0 too.
    Do not use the free API of Open-Meteo instead: it is only for non-commercial sites. Copernicus and Open-Meteo must be named beside the data.
  - GHCN-Daily of NOAA is CC0. Rows with the source flag E come from ECA&D, which forbids commercial use, so they are left out, in the list of stations and in the files.
    The measurements below stand in for most of what that costs, but not all of it (Milan from 1763 is missing).
- From 1940 a day needs a dozen short rows of numbers out of files of up to 4 GB. The files are cut so that one place in time lies together, and `omfiles` reads only that, a few kB each.
- The nearest square with land is taken, as on the coast the nearest one can be all water. `HSURF.om` has -999 there.
- 1806 to 1939: the 20th Century Reanalysis V3 of NOAA, CIRES and DOE (20CR, CC BY 4.0), whole Earth, squares of 1 degree, every 3 hours, the mean of 80 calculations. NOAA calls 1806 to 1835 an experiment.
  It knows only the air pressure of the time (and the warmth of the sea). It asks for the words of thanks in the large window.
  - Its server, `downloads.psl.noaa.gov`, gives parts of files. `_OldDays` in `weather.py` reads the few needed pieces of these HDF5 files itself, without `h5py`: a day is 15 variables in about one second.
    A whole map of the Earth is one packed piece, so it is some 8 MB for a day.
  - The bounds in the files say that rain, lowest and highest are of the 3 hours after the moment. They are of the 3 hours before it: the temperature of the moment and of the one before lie within
    lowest and highest, and rain agrees best with ERA5 (1975) that way.
  - The spread of the 80 is told in the large window. There are many days with a little rain in their mean, so a day is called wet from 2.5 mm on: that gives about as many wet days as the stations had.
  - Against 219 days of old stations (1836-1939, 212 of them in the United States and Canada): the mean temperature is 2.4 degrees off (median), 5.6 or more on one day in ten, 0.9 too cold on the whole;
    wet or dry is right on 79 days of 100. The page says so in words; do the comparison again if the text is changed.
    100 days of the old stations of Europe, China, Japan and Latin America (1806-1939) gave the same: 2.0 off (median), 4.5 or more on one day in ten, 1.5 too cold, most in the Alps.
- `data/weather/stations.tsv.gz` is made by `tools/build_weather_data.py`. Years after the last one in the list are thought to go on, so it need not be made often.
- `data/weather/old_stations.bin` with its list `old_stations.tsv.gz` is made by `tools/build_old_stations.py`: measurements before 1950 of stations that began before 1940. They come with the site,
  because most of the archives give a whole country or a century in one file. Each is named in the window beside its numbers. Checked at the sources in December 2026:
  - CC BY 4.0: [KNMI](https://dataplatform.knmi.nl/dataset/antieke-reeksen-v1-0) (Netherlands, from 1706), [SMHI](https://www.smhi.se/data) (Sweden),
    [GeoSphere](https://data.hub.geosphere.at/en/dataset/klima-v2-1d) (Austria), [DWD](https://opendata.dwd.de/climate_environment/CDC/Terms_of_use.pdf) (Germany),
    [MeteoSwiss](https://opendatadocs.meteoswiss.ch/general/terms-of-use), [CHMI](https://opendata.chmi.cz/) (Czechia),
    [NUS Republican China Weather Database](https://zenodo.org/records/3380868) (1912 to 1949).
  - Others that allow commercial use: [Météo-France](https://www.data.gouv.fr/datasets/donnees-climatologiques-de-base-quotidiennes) with its lands overseas (Licence Ouverte 2.0),
    [Stockholm from 1756](https://bolin.su.se/data/stockholm-historical-temps-daily-2) (ODC-By), [JMA](https://www.jma.go.jp/jma/en/copyright.html) (Japan, 12 cities, Public Data License 1.0),
    [Latin America 1754 to 1905](https://doi.org/10.1594/PANGAEA.871490) (CC BY 3.0).
  - Not allowed, do not add: [HIST-DAILY](https://zenodo.org/records/23102283) (480 places of Europe from 1658, non-commercial), NIWA (New Zealand), HungaroMet (no changes without consent),
    ClimUAsd (Ukraine, only for research), Oxford (no licence stated). Nothing open was found for Russia, India and most of Africa.
  - Left out as wrong: Breda 1726 to 1741 (a thermometer with an unknown scale), days whose lowest is above the highest, and the clouds of Potsdam.
  - Before about 1860 many observers wrote down the thermometer two to five times a day and no lowest, highest or mean. Then the window shows these numbers as they are and calls none of them the lowest.

## Weather by the old books

- `old_weather.py` answers `/api/old-weather` with facts, `OldWeather.jsx` puts them into words, which are in `src/data/oldWeather.js`. It opens from the weather window, for any date, also where no real weather is known.
- Only rules that a source gives and that follow from the sky. The words are ours; no translation is quoted. Checked in December 2026:
  - Ptolemy, Tetrabiblos [II.8](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Ptolemy/Tetrabiblos/2B*.html), [II.11 to 13](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Ptolemy/Tetrabiblos/2C*.html) (Robbins). The month by the new or full moon, whichever came last before the equinox or solstice.
    **Simpler than the text:** the ruler is the planet with most claims by house, exaltation, triplicity and aspect by sign to the Moon's place and the angle after it; the terms are left out, as is how it stands to the Sun. The colours of the Sun and Moon and the halos of II.13 cannot be calculated.
  - Brihat Samhita [21](https://www.wisdomlib.org/hinduism/book/brihat-samhita/d/doc228922.html) and [28](https://www.wisdomlib.org/hinduism/book/brihat-samhita/d/doc228988.html) (Iyer 1884). The 195 days must be lunar days (192 of the Sun): only then is the Moon in the same nakshatra again, as the verse says. Nakshatras are the equal ones from the zero point of Lahiri.
    28.19 (the Moon and Venus or Saturn) is left out: the season for which it holds is unclear in the translation that we read. "Together" means within 1 degree, our choice.
  - Krishi-Parashara: (3 x Shaka year + 2) / 7 gives the ruler of the year, by [this paper](https://cahc.jainuniversity.ac.in/assets/cached_papers/rni/Rainfall_cycles_in_Ancient_Sanskrit_Text.pdf). The clouds of the year are left out, as we found no safe source for their order.
  - [MUL.APIN II](https://oracc.museum.upenn.edu/cams/gkab/Q002716/html): seasons by the paths of the Sun, Mercury in winter. AO 6449 from Uruk by [Ossendrijver](https://www.researchgate.net/publication/347573155_Weather_Prediction_in_Babylonia): cold signs, Jupiter with Mercury or Saturn, by sign.
    The omens from thunder, halos and clouds need somebody who looks.
  - Geminus: [the Greek text](https://eulogikon.org/works/geminus-rhodes-calendar-nwa-ac.pdf), in `data/old_weather/geminus.json`. The lengths of his signs (29 to 32 days) are kept, so a day of his is a part of the sign. It was read with a machine's help and compared twice; look at the Greek before changing a day.
  - China: the 72 pentads, of which 18 speak of the weather. The Yi Zhou Shu also says what follows when one fails to come; left out, as ctext.org does not allow programs to read it.
  - Maya: no rule for a single day was found. Landa (chapters XXXV to XXXVIII) tells what the four kinds of years bring. Dresden 25 to 28 and 31b to 35b by [Vail and Looper 2015](https://www.elsevier.es/en-revista-estudios-cultura-maya-96-articulo-world-renewal-rituals-among-postclassic-S0185257415300046).
    The codex names the days 10 Ben, 10 Etz'nab, 10 Ak'bal and 10 Lamat, each once in 52 years; that it holds for every year with the same day is our reading. Landa's year begins one day later in the row, so his K'an is the year of Ak'bal.
- Looked at and left out: al-Kindi (his letters are only in a book under copyright) and Kepler's calendars (no list of his rules was found).

## The pole stars of all ages

- `/pole-stars`, "Pole stars" in the upper row: small beside the wheel for the year of the chart, and large with time running. "Whole turn" goes from Vega (12,050 BC) to Vega (AD 13,600),
  "Egypt" from 5000 BC to 1 BC. `utils/poleStars.js` works out everything, `components/PoleMap.jsx` draws the sky, `components/EgyptAges.jsx` the four lines of Egypt.
- Everything is reckoned in the browser: the poles of the equator and the ecliptic after Vondrák, Capitaine and Wallace (2011), the stars with their own motions. The ephemeris is not needed, so the picture
  goes further than the charts. "Chart for this year" works from 4000 BC to 2999. `tests/test_pole_stars.py` compares it with the server (needs node and the packages of the frontend).
- A star farther than 7.5° from the pole is not called a pole star (our choice). Kappa Draconis, a faint star a little nearer than Kochab about 1300 BC, is left out.
- Egypt: Olga's own idea is that the religion of Egypt flowered when Thuban was the pole star and Sirius had a special place. What the reckoning gives: Thuban was nearest in 2800 BC (0.1°); Sirius came back
  before dawn at Giza on the longest day about 2850 BC (Sun at -10°; one degree more or less moves this by some 130 years); 1 Thoth fell on that day about 2780 BC, counted back from AD 139.
  The window says that this is near the first pyramids, that temples are older, and that we know of no text naming it the cause. Keep it so: a coincidence is shown, not a proof.

## The first screen of the cosmogram

- On a laptop the whole wheel and the timeline are seen without scrolling. The wheel takes the height that is left under the rows above it (`hooks/useTopOf.js`, `wheelWidth` in
  `CosmogramWheel.jsx`), so anything new above the wheel makes it smaller. On a low window the wheel stays at 480 px and the timeline goes below the edge.
- The form with the date and the city is one line in the header (`ChartLine`). It opens over the wheel, and closes when a new chart has come. It opens by itself when there is no chart,
  when the second person of a synastry is to be chosen, and when a field is not right.

## The phone

- Below 640 px (`hooks/usePhone.js`) the cosmogram is laid out as an app: the page is as high as the screen and does not scroll. From the top: the line with the date and the city, one or two views,
  the timeline, and four buttons (`PhoneTabs.jsx`). On wider screens nothing of this is there.
- The views are in `VIEWS_OF_PHONE` in `CosmogramPage.jsx`: the wheel, Real Sky and the small windows from beside the wheel. `hooks/usePanes.js` keeps which one stands on the whole screen or in each
  half. `Pane.jsx` tells `BesideWindow` that it is in a half, and that draws its frame for it, so a new small window needs only a line in `VIEWS_OF_PHONE` and `inPane()`. The wheel stays in the page
  when it is not seen, because the timeline and Real Sky ask it for the time.
- The menus of the wheel and the events of the sky open in a `Sheet.jsx` under the wheel. A `Dropdown` in a sheet unfolds as a row, and choosing something in it closes the sheet.
- `public/manifest.webmanifest`, the icons (`tools/build_icons.cjs`) and the `apple-` lines in `index.html` let the site be put on the home screen, where it opens without the bars of the browser.
  A new file in the root of `public` must also be served by `main.py`, which answers every other address with the page.
- People, Events and Comets share `PageHeader.jsx`, a low bar with the way back. A `.chips` row is moved sideways by hand instead of taking several lines.
- Every `<dialog>` takes the whole screen by a rule in `index.css`, so a new window needs nothing for it but `window-close` on its closing button. The same rule keeps its lower edge above the line of an iPhone.

## Our own ephemeris

- `astronomy` replaced Swiss Ephemeris in December 2026, at Olga's wish: its licence asks either to open the whole site or to pay. Keep it that way: do not add `pyswisseph`
  or its files, and do not read its source to write ours. The code follows published formulas, which are named where they are used.
- `data/ephemeris` (46 MB) holds the Sun, Moon and planets of JPL's DE441 from 4019 BC to 3004 AD as Chebyshev series of whole numbers, rounded so that nothing moves by more than 0.003".
  `python tools/build_ephemeris.py WORK_FOLDER` fetches only the needed part of DE441 and makes them anew; it needs `jplephem`. NAIF allows any use of its kernels, commercial too.
  The files are read by `numpy.memmap`, so the server takes into memory only the years that are asked for.
- `data/ephemeris/delta_t.json`: the slowing of the Earth, from Morrison, Stephenson, Hohenkerk and Zawilski (2021) and the IERS. `data/ephemeris/stars.json` comes from HYG by `tools/build_star_data.py`.
- Checked against JPL Horizons (`tests/test_astronomy.py`): places agree within 0.003" at all times. Longitudes on the ecliptic of date agree within 0.06" in our age and differ up to 25" in 4000 BC,
  because Horizons keeps to a precession made for our age and we use Vondrák, Capitaine and Wallace (2011), made for 200,000 years.
- Against the calculation used before: the same in our time (under 0.001°); the Moon up to 0.2° away in 4000 BC, where the older data had less exact motion, and the Ascendant up to about 1°.
- Heliacal risings follow the visibility model of B. E. Schaefer (1993), and house cusps come from the geometry of each system.
- The formulas of that model alone are too cautious: against 189 first and last appearances in the Astronomical Diaries of Babylon
  (464-61 BC, `tests/data/babylonian_diaries.tsv`) they are 5 days off (median), Swiss Ephemeris 6. `PRACTICE_FIRST` and
  `PRACTICE_LAST` in `astronomy/visibility.py` let the eye find 1 magnitude fainter bodies when they appear and 2 when they are seen
  for the last time; then it is 2 days. C. Schoch (MNRAS 84, 1924, 731) found the same from the diaries: smaller arcs, and smaller for
  the last sightings. Left out: days that the scribe did not watch, which were calculated, and days that the editors restored. Among
  the stars only Sirius is recorded so; for fainter ones the correction rests on planets as faint.
