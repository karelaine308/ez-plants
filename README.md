# EZ-Plants

![NPM Version](https://img.shields.io/npm/v/%40detoix%2Fez-plants)
![NPM Downloads](https://img.shields.io/npm/dw/%40detoix%2Fez-plants)
![GitHub Repo stars](https://img.shields.io/github/stars/detoix/ez-plants)

> No cover image yet. The old one showed an EZ-Tree tree, which is not what this
> library is for; render a plant with `node scripts/shoot.mjs` to replace it.

# About

**EZ-Plants** is a library of botanically specific garden plants for Polish and
European gardens. Each plant is a cultivar-level digital twin — 'Limelight', not
"a hydrangea" — driven by two numbers, an **age** and a **day of year**, against a
phenology calendar built from cited sources. Give it a year and a date and it
grows the plant that belongs there: bare wood in February, forsythia in flower
before a leaf opens, hydrangea panicles turning cream in August, a grass standing
dry all winter until the March cut.

The plants are meant to be taken, not just imported. `npm run plant:add` copies
one into your project — source, leaf plate and all — the way you would add a
shadcn component. An extracted plant renders textured and correct with `three` as
its only dependency.

This repository is a fork of [EZ-Tree](https://github.com/dgreenheck/ez-tree) by
Dan Greenheck (MIT), whose procedural tree generator is the machinery the shrubs
are grown on: woody geometry and axes, bark and leaf materials, wind, instance
pools and LOD. The tree generator is still here and still works — see
[Tree generator](#tree-generator) below.

# Installation

```js
npm i @detoix/ez-plants
```

`three` is the only dependency a plant needs. Everything else the package
declares is an optional peer, installed only if you use the front door that
wants it.

### Optional peers

| Peer                          | Needed for                         |
| ----------------------------- | ---------------------------------- |
| `react`, `@react-three/fiber` | the R3F components (rule 8)        |
| `@detoix/instanced-mesh`      | the field layer (`src/lib/field/`) |

**If you install `@detoix/instanced-mesh`, deduplicate `three`.** Its WebGL
entry patches `THREE.ShaderChunk` at import time, while its WebGPU entry shares
Three.js TSL/storage-buffer objects. In either backend, handing the field and
instanced-mesh different `three` module instances breaks the shared rendering
contract. In WebGL the especially deceptive symptom is that materials compile
and instances draw while per-instance effects such as leaf-wind
counter-rotation are quietly wrong.

```js
// vite.config.js
export default {
  resolve: { dedupe: ['three'] },
};
```

Do not use an alias instead. Pointing `three` at a directory breaks the
`three/addons/*` subpath exports. The WebGL field entry asserts its ShaderChunk
contract at construction (`src/lib/field/three-copy-guard.js`); the fix for a
duplicate module is always bundler-side.

# The plants

Thirty plants so far (nine cultivars and twenty-one native species), each a digital twin rather than a generic plant: a
persistent structure driven by an **age** and a **day of year**, with a phenology
calendar built from cited real-world sources.

| Plant                                                | Cultivar       | Habit                                                                  | Defining behaviour                                                                                               |
| ---------------------------------------------------- | -------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Blackcurrant (_Ribes nigrum_)                        | 'Tisel'        | Upright multi-cane stool, ~1.3 m                                       | Fruits on young wood; renewal pruning in dormancy                                                                |
| Forsythia (_Forsythia × intermedia_)                 | 'Lynwood'      | Upright-arching multi-cane, ~2.2 m                                     | **Flowers on bare 1–2 year old wood before any leaf**; prune immediately after flowering                         |
| Panicle hydrangea (_Hydrangea paniculata_)           | 'Limelight'    | Broad framework; 1.85 × 2.25 m renderer target within the RHS envelope | **Terminal panicles on current-season shoots**; lime → cream → dusty pink → dry winter heads                     |
| Cherry laurel (_Prunus laurocerasus_)                | 'Rotundifolia' | Dense, broad-rounded evergreen shrub                                   | **Glossy foliage persists year-round**; upright spring racemes mature through green and red to black drupes      |
| Emerald arborvitae (_Thuja occidentalis_)            | 'Smaragd'      | Dense narrow pyramidal evergreen conifer, ~2 m at ten years            | **Overlapping flat scale sprays, not needles**; coherent crown wind and emerald winter colour                    |
| English lavender (_Lavandula angustifolia_)          | 'Hidcote'      | Evergreen mounded subshrub, ~0.5 × 0.75 m                              | **A permanent frame that will not break from old wood**; leafless flower stems for eight weeks, then one shear   |
| Chinese silver grass (_Miscanthus sinensis_)         | 'Malepartus'   | Caespitose warm-season grass clump, ~2.0 × 1.5 m                       | **No woody tissue at all**; the whole plant is rebuilt from the crown each year and cut to 10 cm each spring     |
| Japanese fountain grass (_Pennisetum alopecuroides_) | 'Hameln'       | Compact hemispherical fountain, ~0.85 × 0.85 m                         | **Dense cylindrical bottlebrush heads**, greenish-cream to pink-beige and grey-brown, over narrow arching blades |
| Purple coneflower (_Echinacea purpurea_)             | 'Magnus'       | Upright herbaceous clump, ~0.95 × 0.56 m                               | **Large broad rose-purple rays held nearly horizontal** around copper-orange cones; dry seed heads persist       |
| Spotted Joe Pye weed (_Eutrochium maculatum_) | Species | Upright herbaceous clump, about 1.8 × 1.1 m, stout unbranched stems with whorled leaves | **Flat-topped dusky-pink flower arrays**, July to October; bronze seed heads stand through winter until the late-winter cutback |
| Gray-headed coneflower (_Ratibida pinnata_) | Species | Upright herbaceous clump, about 1.2 × 0.5 m, branching only near the top | **Heads on long bare stalks above the foliage**, drooping yellow rays around a tall gray-brown cone; dark seed cones stand through winter |
| New England aster (_Symphyotrichum novae-angliae_) | Species | Splayed herbaceous clump, about 1.4 × 1.1 m, densely leafy stems leaning out from a wide crown, branching in the top two fifths | **Dense clusters of violet-rayed heads on many short branches**, August to October; dry stems, seed heads and clinging brown leaves stand through winter |
| Wild bergamot (_Monarda fistulosa_) | Species | Spreading herbaceous patch from rhizomes, about 1.1 × 0.8 m, square stems with opposite leaves up to the heads | **Shaggy lilac crowns of tubular flowers, 3 to 4 per stem**, peak mid-July into September; heads fade pale, then stand as round brown seed balls through winter; mildew greys and drops the lower leaves from late July |
| Cardinal flower (_Lobelia cardinalis_) | Species | Short-lived clump from one crown with offset rosettes, about 0.9 × 0.5 m at age 5, one to a dozen erect leafy stems with lance leaves up to the spike | **Dense spikes of two-lipped scarlet tubular flowers opening bottom to top, with a pale grey-white anther tip**, mid-July into September; capsules and dry stems stand through winter over an evergreen basal rosette |
| Calico aster (_Symphyotrichum lateriflorum_) | Species | Upright arching herbaceous clump, about 0.6 × 0.8 m, 4 to 5 slender stems with one-sided arching sprays from low on the stem | **Many tiny white-rayed heads, 14 to 20 rays, with centres that turn yellow, pink and magenta**, late September into October; brittle stems with tiny dead leaves and slow brown litter stand through winter, no rosette |
| Great blue lobelia (_Lobelia siphilitica_) | Species | Short-lived clump from one crown with offset rosettes, about 0.7 × 0.3 m at age 5, one to eight erect leafy stems with lance leaves up to the spike | **Spikes of blue-violet two-lipped flowers about 1 in long with white throat stripes and patches, a leaf-like bract under each**, mid-August into late September; capsules and dry stems stand through winter over a low basal rosette |
| Golden ragwort (_Packera aurea_) | Species | Low groundcover patch of scattered basal rosettes from stolons and rhizomes, about 0.46 × 0.66 m at age 5, leaf mat wider than the stalk patch, stalks with small lobed leaves on the lower half | **Flat corymbs of yellow daisy heads, 11 rays around an orange disc, 30 to 40 stalks per patch**, mid-April into early June, peak about 30 April; heads fade to white fluff; the mat thins in summer (owner observation), new leaves return in autumn and stay green over brown litter through winter |
| Gray goldenrod (_Solidago nemoralis_) | Species | Upright herbaceous clump, about 0.5 × 0.5 m, 1 to 5 unbranched gray-green stems over a basal rosette, two stems branching a little at age 5 | **One-sided arching plumes of small yellow heads**, late August into early November, peak mid-September; gray-white seed fluff and dry stems stand through winter until the late-winter cutback |
| Smooth blue aster (_Symphyotrichum laeve_) | Species | Upright vase of smooth blue-green clasping-leaved stems, about 0.9 × 0.9 m, 7 to 11 stems, branching panicles; a second species in the `symphyotrichum` folder, drawn by the same renderer from its own profile (`species: 'laeve'`) | **Dense panicle of about 700 pale blue-violet heads, 15 to 30 rays, 0.75 to 1 in across around a yellow disc that darkens**, late August to about 21 October, peak mid September; stems stand through winter over bare ground and slow brown litter, no rosette |
| Slender mountain mint (_Pycnanthemum tenuifolium_) | Species | Spreading herbaceous clump, about 0.75 × 0.9 m at age 5, many thin branched stems with needle-narrow leaves | **Flat-topped frothy clusters of tiny white flowers**, June into September; pale then dark seed balls stand through winter over brown litter |
| Hoary vervain (_Verbena stricta_) | Species | Short-lived taproot clump, about 0.9 × 0.85 m when mature, several square hairy stems with toothed gray-green leaves | **Narrow candelabra spikes, a ring of lavender flowers climbing each one**, June into September; brown seed spikes stand through winter |
| Field pussytoes (_Antennaria neglecta_) | Species | Low mat of spoon-shaped rosettes joined by runners, about 7 in tall in bloom and 1 ft wide at age 5 (female plant) | **Silver gray-green mat, thin woolly stalks with tight clusters of white brush-like heads** in April, loose seed puffs in May, stalks gone by mid-July, silvery winter mat |
| Nodding onion (_Allium cernuum_) | Species | Small grassy clump from a tight cluster of bulbs, about 0.38 × 0.28 m at age 5, flat strap leaves under leafless hooked stalks | **Loose half globes of small lilac-pink bells hanging from crooked stalks**, mid June to early September; dry stalks and seed heads stand into March |
| Black-eyed Susan (_Rudbeckia hirta_) | Species | Short-lived patch renewed by seedlings, about 0.6 × 0.45 m, hairy branching stems | **Yellow daisies with dark domed centres**, June into October; dark seed heads stand through winter |
| Orange coneflower (_Rudbeckia fulgida_) | Species | Upright branched clump from short rhizomes, about 0.76 × 0.69 m at age 5, over a low rosette of simple medium-green leaves | **Golden flat-rayed daisies about 2 in across with a low brown-purple centre**, July to October; black seed heads stand through winter |
| Creeping phlox (_Phlox subulata_) | Species | Evergreen needle-leaved mat about 0.5 m wide and 0.12 m tall, drooping at the rim | **Lavender five-lobed flowers that nearly hide the leaves in April**; olive-green mat with straw leaves through winter |
| False sunflower (_Heliopsis helianthoides_) | Species | Short-lived upright leafy clump, about 1.2 × 0.9 m when mature, opposite toothed leaves to the top | **Upward-facing orange-gold daisy heads over a leafy mound**, late June into September with a few into October; stalks and dark seed knobs stand through winter |
| American alumroot (_Heuchera americana_) | Species | Low evergreen-leaved mound, about 0.25 × 0.4 m, of rounded lobed leaves, with thin upright flower stalks to about 0.6 m | **Tiny pale greenish bells in narrow airy sprays**, May and June; the leaves colour in autumn and part of the rosette stays through winter |
| Lanceleaf coreopsis (_Coreopsis lanceolata_) | Species | Short-lived tuft of narrow leaves, about 0.45 × 0.45 m, under thin bare flower stalks | **Golden daisies with toothed rays, one to a stalk**, late May to late June, thinning into July; brown seed cups stand into winter |
| Celandine poppy (_Stylophorum diphyllum_) | Species | Spring woodland clump of deeply lobed leaves, about 0.31 × 0.34 m at age 5 | **Four-petaled yellow flowers**, late March through May, then nodding hairy seed pods; stems gone by August |

All plants are modelled in **metres**, share the same wind clock and backend
contract, instance pools, LOD controller and validated state cycle, and extend a
common `PlantRenderer` base. The six plants with persistent wood additionally
share EZ-Tree's woody geometry and bark material; Thuja diverges only where its
flattened scale sprays need a real-photo alpha plate, species-specific card
geometry and hierarchical motion.

The two grasses and Echinacea prove the base is not shrub-shaped: they have no wood.
Grass culms, arching blades and inflorescences are instanced geometry with baked
vertex colours, while Echinacea returns to EZ-Tree's original leaf-card path with
its own photographed alpha plate. It also uses the original seeded axis grower for
its annual stem centrelines. Lavender is the opposite problem: it is a **subshrub**,
with a low permanent evergreen frame that never renews and cannot be cut into.

## Library rules

These are the standing rules for every plant in this library. They exist so a
plant added in a year's time behaves like the ones already here. A change that
breaks one of them is a change to this list first.

### 1. Two parameters drive everything: age and day of year

A plant is a function of **`ageYears`** and **`dayOfYear`**, plus a seed for
variation. Nothing else may be required to get a correct-looking plant. Height,
cane count, leaf colour, flower stage, dry winter heads and pruning scars are all
_derived_, never passed in. If a look cannot be reached from those two numbers,
the model is wrong — do not add a knob for it.

There is no care-history parameter. Every plant in this library is one somebody
looks after, so pruning, cutting back and division are part of the model rather
than a mode you switch on.

**The calendar is not a third parameter.** `dayOfYear` has to be read against
something, and that something is composed rather than hardcoded: a cited
regional observation (`region` / `seasonProfile` / `trialYear`), optionally
shifted by `offsetDays` to match a local site. North-east Poland flowers about
twelve days after central Poland and that difference is observed, not invented;
a frost pocket or a coastal garden that fits no named region says so with an
offset. Both together answer one question — _what does this day of the year mean
here_ — and neither reaches a look that the day itself could not.

That composition is the boundary. A parameter that places the calendar is
legitimate; a parameter that places the plant on it is not.

### 2. The plants are curated, not wild

Every plant is one somebody looks after: pruned on schedule, fed, not crowded,
not drought-stressed. That is the only plant this library models — there is no
neglected mode, and adding one would mean modelling a different plant, not a
setting on this one. Blackcurrant canes always leave on the renewal schedule,
forsythia always renews after flowering, Miscanthus is always cut back in March
and divided before its centre opens. Do not model disease, pests, storm damage
or nutrient deficiency either — this is a garden library, not a pathology
atlas.

### 3. Botany is the specification

Every plant is **cultivar-level**, not genus-level: 'Limelight', not "a
hydrangea". A cultivar profile carries its own dimensions, habit and calendar,
and every number in it is either

- **observed** — traceable to a cited source (`*_SOURCES`, `*_CALENDAR_PROVENANCE`), or
- **an assumption** — declared as one (`*_PHASE_ASSUMPTIONS`, render priors).

The two are never mixed silently. Phase _durations_ shape the animation and are
not claimed as observed station intervals; real weather moves a real plant by
weeks. The defining behaviour of the species is non-negotiable: forsythia flowers
on bare two-year-old wood before any leaf opens; hydrangea panicles are terminal
on current-season shoots; blackcurrant fruits on young wood; Miscanthus and
Echinacea have no woody top growth and are rebuilt from the crown every year;
'Magnus' holds its broad rays much more horizontally than generic seed strains.

### 4. Check every plant against real-world data before calling it done

This one is an instruction to whoever is doing the work, human or agent. A plant
is not done until A and B both pass.

**A. Measured.** Each plant has `scripts/ground-truth/<plant>.json`, drafted from
sourced research and reviewed by the owner before any build is scored. Run

```bash
npm run plant:gate -- <plant>
```

Builders run `npm test`; the reviewer runs the gate, so its ranges are not a target the
builder can read off.

Every gate-tier check passes, or is removed from the file with a stated reason.
Checks that rest on one photograph, or on a reading a photograph cannot confirm,
are marked advisory: they are reported, never fail the run, and are judged by eye.
The data file names which stats the plant reports and which checks apply, so a new
plant needs a data file, not a new script. A gate check that cannot run prints NOT
CHECKED and the run ends incomplete (exit 3), never as a pass. Each number in the
file records its origin (sourced, the owner's decision, or a tolerance) and who
chose it.

**B. By eye.** Compare renders with photographs of the plant at that age and
time of year: silhouette, proportion, organ density, colour and stage. Do not
work from memory of what the plant looks like or from the model's own earlier
renders, and do not reason from the numbers in the profile. A plant can have every
measurement right and still be wrong in silhouette or in the way colour moves
through a season, and a photograph settles that where a spec sheet does not. A
render that looks plausible but does not match the photograph is a bug. Render on
the demo page in a browser, or with `scripts/shoot.mjs` if Playwright is
installed. Open photographs in the browser; do not download them. A photograph
from a source without a licence is for looking only. If a photograph cannot be
viewed, follow "When a source is blocked" in C. A photograph the owner
supplies is a reference, with her words saying which stage it shows. Photographs
of the species are acceptable when none exist for the cultivar; the profile says
so.

**C. Sources.** The ground-truth file keeps a `sources` list of links, never
copies of images. Each entry has an id, the URL, the page's name, what it shows
(stage, view, season), its licence (look-only or reusable), the date it was published or last updated, the date checked, and
the check or lesson it informed. Every check lists the source ids it rests on, and
the gate fails a check that lists none. A dead link stays in the list, marked
dead. The owner's own photographs are listed by description.

**Reputable** means published or reviewed by an organisation that answers for its
accuracy: a government agency, a university or extension service, a botanical garden
or herbarium, or an established native-plant or conservation society (the Lady Bird
Johnson Wildflower Center, a state conservation department). Individual-run sites and
companies are useful but are not reputable on their own, and need a reputable source
that agrees. Reputable is about credibility, not about whether an address will move;
a link that dies stays in the list, marked dead.

Every source records when it was published or last updated and, for observation data,
the years it covers. When sources disagree, report each side's date: bloom times and
ranges shift with climate, so how recent the evidence is matters. The newer side is not
automatically right; the owner decides with the dates in view.

**When a source is blocked.** If a page or image cannot be fetched (403, 404, a bot
challenge, a login wall, a certificate error, a PDF that will not open, a view too small
to read), try at most twice, then use another equally reputable source for the same
fact. Do not fill the gap from memory, and do not describe an image that was not seen.
If no equally reputable source answers it, mark the fact or view "not viewed" and list it
as **needs a human**: the address, what is needed from it, and why it matters. The
person running the work collects these once and asks the owner to open the page or send
the text or image. A check or view that rests on a pending item stays "pending human",
never a pass.

Every blocked, dead or certificate-failing address goes into
`scripts/source-registry.json` with the date and the error. A host that blocks agents
every time is marked `always-blocked` and dropped from the preferred list. The registry
is also the owner's list of where to go when a human is needed.

Minimum sources: one reputable source for each view judged by eye (whole plant in
leaf, in flower, in winter, spring emergence or first year, and the flower head
from the side and from above); one reputable source for each sourced number (height,
head count, bloom window, native status); two agreeing reputable sources for any
number that becomes the edge of a pass range. Where that cannot be met, the entry
says "only source" and the owner decides.

**Combining sources.** Do not average. For each number, list each source's range
with its date and whether it describes wild or garden plants. The overlap of the
reputable ranges is the typical range; anything outside it is listed as an outlier.
Check up to three independent reputable sources and stop once two agree; sites that
copy each other count once. For a count no source gives (stems or heads per clump),
count at least three photographs of mature garden clumps and aim for five, preferring
ones of known age, and report the median and the smallest and largest, tagged "counted from photo" with
the page and its date. Count every head, whether bud, open or finished, and report
buds separately. Count only a clearly separate clump; if a frame may hold several plants,
say so. For plants meant for gardens, garden sources outrank wild floras for size and counts. Wild stands mix many plants, so use them only as a second
reference. The builder models the typical value (the median); the gate checks the
observed range, widened a little.

**D. Lessons.** What the looking taught you goes into the cultivar profile as a
corrected date, a revised colour or a habit that arched further than assumed,
recorded as an observation or a declared assumption under rule 3.

### 5. Fast is a design constraint, not an optimisation pass

Budget: a mature plant is a handful of draw calls, and scrubbing the sliders must
never rebuild it.

- Every organ kind is one `InstancedMesh` from a **stable-capacity pool** — count
  changes per frame, allocation does not.
- Woody structure is one merged mesh, remeshed only when the skeleton actually
  changes (`_woodSnapshotKey`).
- `setState` / `setTime` mutate in place. Construction is the only place geometry
  is created.
- Wind is a vertex shader. Nothing animates on the CPU.
- Every plant supports distance LOD and reports `stats().drawCalls`.
- Every plant owns a `ResourceTracker` and a working `dispose()`.

The budget has a second half, at field scale: **a field of plants is a handful
of draw calls too, and the number does not grow with the number of plants.**

- Two plants of a species share every seed-independent geometry, and their bark
  material, through a cache that owns them (`src/lib/shared-resources.js`).
  Foliage materials are deliberately _not_ shared: a plant repaints its leaves
  as the day changes, and two plants sharing one would drag each other through
  the seasons.
- Shadows are their own budget. The shadow pass is a second traversal, so it
  coarsens on its own ladder. `PlantField` carries each organ rung's matching
  depth/distance material and shadow contract; wind and seasonal organ morphs
  therefore shape field shadows too. Wood still uses `addShadowLOD`.
- The optional field layer draws hundreds of plants from one pooled instanced
  mesh per organ kind, allocated once for the finest band, with a geometry
  level inside it per way of drawing that kind. See [Fields](#fields).

### 6. Stay on EZ-Tree; diverge only where morphology forces it

This repo is a fork. Shared machinery — woody geometry and axes, bark and leaf
materials, leaf cards, wind, instance pools, LOD, detail levels, RNG — is reused,
extended or generalised in place. Write plant-specific code only for what a
species genuinely does differently. `PlantRenderer` owns everything common; a
plant subclass implements only `_buildStableGraph`, `_applySnapshot` and
`_evaluate`. Where a plant's morphology has no use for part of the base — a
grass has no wood, so Miscanthus uses instanced vertex-coloured organ geometry
instead of bark and leaf cards — it simply declares fewer organ kinds. Nothing
in the library branches on which plant it is holding.

### 7. One plant is one self-contained folder

Distribution is shadcn-shaped: a user runs a command, and a plant's source lands
in their project. That only works if a plant is genuinely extractable, so
`src/lib/plants/<plant>/` holds these five source files, plus whatever assets the
plant itself needs, and nothing reaches sideways:

| File            | Holds                                             |
| --------------- | ------------------------------------------------- |
| `<cultivar>.js` | The cultivar profile, dimensions, sources         |
| `phenology.js`  | The calendar, stages, BBCH codes, care hints      |
| `model.js`      | The pure model: age + day → a plain-data snapshot |
| `geometry.js`   | The species' organ geometry                       |
| `<plant>.js`    | The renderer, a `PlantRenderer` subclass          |

Assets sit beside them: each textured plant carries its `leaf.webp` and a `LICENSE.md`
recording where the plate came from. Miscanthus carries neither — a grass has no
leaf cards, and it generates the one map it needs in code.

Rules that follow from it: **no plant may import from another plant's folder** —
anything two plants need moves to shared `src/lib/` — the shared core an
extracted plant brings with it. The model layer stays pure data with no Three.js
in it. A plant must render correctly with no assets
supplied by the caller; any texture it needs it either generates in code or
carries in its own folder.

### 8. Two front doors, one behaviour

Every plant is usable as a bare `THREE.Group` and as an R3F component, and the
two accept the same options under the same names. Swapping one plant for another
is a one-word change in either. React and `@react-three/fiber` stay optional peer
dependencies — importing the root package must never pull React into a bundle.

The field layer is arranged the same way: `@detoix/instanced-mesh` is an
optional peer, reachable only through `src/lib/field/`, and the dependency arrow
points **field → plant, never plant → field**. That is what keeps `three` the
only dependency an extracted plant needs.

`src/lib/webgpu/` is the same arrangement one layer down: it needs `three/tsl`
to express a known effect as nodes, needs no instancing, and nothing in the
plant or tree layer imports it. A WebGL consumer never pays for it, a consumer
swaying one tree never takes `@detoix/instanced-mesh`, and `./field/webgpu`
remains the only door that does.

### 9. Every LOD band has a triangle budget, and the numbers are EZ-Tree's

Budget: **25,000 triangles at band 0, 10,000 at band 1, 5,000 at band 2**, drawn
as **three parts at band 0 and two after that**.

A part is one draw: an organ kind that has instances, or the merged woody mesh
if the plant has one. Which parts they are is the plant's business. A shrub
usually spends its two on wood and foliage; a herbaceous perennial has no wood
at all and spends them on foliage and its flowers. The budget is the count, not
a list of reserved slots.

The numbers are measured, not invented. `Tree.defaultLODLevels` in
`src/lib/tree.js` states a contract — _"LOD1 is roughly 40% of the full triangle
count, LOD2 roughly 20%"_ — and across all fifteen presets EZ-Tree hits it: 40%
and 20% on the mean, with the heaviest tree in the set at 22,566 / 9,240 / 5,364
triangles and exactly **two draws at every level, forever**. A cultivated shrub
is not a more complex object than an oak, so that ladder is the bar.

- The draw budget is a design constraint, not a performance fix. At field scale
  draws are pooled per organ kind across every plant of a species, and the
  handful the field uses is nowhere near a bottleneck. It matters because the
  geometry that leaves with a dropped kind is what actually costs.
- Past band 0 a plant is two parts. The third — usually the feature organ, a
  panicle, a raceme, a truss — is dropped, exactly as EZ-Tree drops a leaf to a
  single billboard at LOD2. Dropped means dropped: rehousing it in a surviving
  kind's pool costs a field far more than the draw it saves, which is the
  lesson recorded under the leaf-pool bullet below.
- When a band is over budget, **merge kinds before dropping them**. Three blade
  kinds that differ only in posture are one kind with three transforms; a
  petiole belongs in the leaf card, not in a mesh of its own.
- Reducing organ _count_ is not the same as reducing organ _geometry_, and for
  a plant whose cost is in its flowers only the second one pays. Heads cannot be
  thinned — they are the cultivar — so `organLevel` gives an organ kind a
  ladder of geometries and lets the band pick a rung. A hydrangea head is 68
  floret cards at band 0, 30 at band 1 and 14 at band 2, growing as they thin so
  the cone stays clothed.
- **Fuzz is a texture, not geometry.** Hair, silk and dense small florets are
  the worst case for triangles and the best case for alpha: sub-pixel at any
  sane distance, so they alias into a crawling sparkle and cost a triangle each
  to do it. Miscanthus spent 145,656 triangles a clump on hair and spikelets;
  as a plate it is 136 per head. A plume also wants
  `material.alphaToCoverage`, because a plain alpha test has no middle — every
  pixel comes out solid or gone, and a feathery whisk turns into blunt fingers.
- `landmarkStride` is the lever for leafy wood, and usually the largest one. A
  woody tube's ring count is set by the organs attached to it, not by its own
  curve: hydrangea carries 1,260 attachment landmarks against 780 sections, so
  `sectionStride` alone bottoms out almost immediately. Thinning the landmarks
  alongside the organs they anchor took its band-2 wood from 7,041 triangles to
  2,433, with no visible change to a single twig.
- `woodOrderLimit` is the lever for _twiggy_ wood, and it is the one to reach
  for when strides stop working. Every stride bottoms out at two rings an axis,
  so a plant whose wood cost is its **branch count** has a floor underneath
  them: forsythia is 464 separate axes at five years — 309 of them short shoots
  — and no combination of `landmarkStride` and `sectionStride` takes it below
  7,086 triangles, which is already over what band 2 is allowed in total. The
  limit stops meshing branches past a given order while everything growing on
  them stays, so what leaves is a 15 cm stick that is thinner than a pixel at
  the distance the band is for, inside foliage its own leaves already fill.
  Order 0 is never dropped, whatever the limit says.
- **A dropped feature organ is dropped, not rehoused.** Lavender used to refuse
  rule 9's loss: once the spike mesh was dropped it re-seated each spike as two
  more cards from the leaf pool — the stem stretched thin in the foliage's own
  grey-green, the head at the spike's real width, tinted violet. Four triangles,
  no new draw, and a field that kept its colour at every band. It was reverted,
  because the saving was measured on the wrong axis. A field allocates an organ
  kind once, for its finest band, and switches bands with a survivor mask — but
  only while a coarse band is the fine band with organs _culled_. Cards at
  placements no leaf occupies break that outright, and the leaf pool falls back
  to holding every band separately: across 400 plants this one trick was the
  difference between 310 MiB of instance data and 91 MiB, spent to save a draw
  that the draw budget itself calls "nowhere near a bottleneck". If a plant must
  keep its ornament further out, move the band; do not disguise the organ.
- **A plant's own organs can go in the wood.** A peduncle is a stem: stiff,
  round, twenty centimetres long, and no more an instanced organ than a twig
  is. Lavender meshes its two hundred and forty flower stems into the same merged
  woody mesh as the frame they grow out of, which costs no draw at all and is
  what leaves band 0 its third one for the spikes themselves. The price is a
  single bark tint across every stem on the plant, and on a subshrub that is
  paid the other way round from a shrub: nearly all the visible stem is
  current-season and grey-green, and the genuinely woody frame is short and
  screened by its own foliage, so the tint follows the shoots.
- **A landmark that protects nothing is pure cost.** `landmarkStride` exists
  because a woody tube pinches through the organs drawn on it. Lavender's
  leaves are _sessile_ on a straight two-millimetre shoot, so there is nothing
  to pinch through and every ring a landmark forces is waste — dropping all of
  them even at band 0 took an axis from 19 triangles to 13, and on a plant
  carrying three hundred shoots that is close to four thousand triangles moved
  out of invisible stem and into the foliage the plant is actually made of.
- **A plate can carry more than a silhouette.** Rule 9 says a petiole belongs
  in the leaf card; forsythia's is painted into the leaf _plate_ instead, in the
  bottom eighth of the tile, so the same two triangles draw stalk and blade and
  the card is rooted at the node. On a plant with 3,720 leaves and a 1 cm
  stalk, hydrangea's two-triangle stalk strip would have cost a third of the
  whole band-0 budget.

**`test/geometry-budget.test.js` enforces this, and is the file to read before
touching plant geometry.** It is a ratchet rather than a plain assertion,
because the library did not start inside this budget and a test that failed the
whole suite on day one would be skipped within a week:

- A plant already recorded there may not get worse. Progress locks in as it is
  made, and the numbers only ever move down.
- A plant _not_ recorded there is held to the full budget immediately — a plant
  added tomorrow is inside it on the day it lands, or it fails the build.
- A plant that got cheaper without its record being lowered also fails, so a win
  cannot be silently given back.

Lower a plant's recorded entry in the same commit that earns it. The failure
message prints the numbers to paste.

## Where the library stands today

Measured against the rules above (`npm test`):

| Rule                      | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 — two parameters        | Held. Age and day are the only plant parameters; `scenario` is gone and every plant is unconditionally maintained. The calendar selector and `offsetDays` compose the calendar that `dayOfYear` is read against — they place the calendar, not the plant.                                                                                                                                                                                                                    |
| 2 — curated               | Held, and now structural: a looked-after plant is the only plant the model can produce.                                                                                                                                                                                                                                                                                                                                                                                      |
| 3 — botany as spec        | Held. All eleven are cultivar- or species-level with cited sources and separately labelled assumptions.                                                                                                                                                                                                                                                                                                                                                                                    |
| 4 — photo comparison      | A standing working practice, not a repo artifact: it asks whoever builds a plant to go and look at photographs first. `scripts/shoot.mjs` renders the comparison shot. Nothing to audit here by design — the rule is satisfied while the plant is being built, or not at all.                                                                                                                                                                                                |
| 5 — fast                  | Draw calls held and enforced: `test/draw-call-budget.test.js` holds every plant to its structural ceiling of parts -- every organ kind at once, and wood if it meshes any, and `test/plant-field.test.js` pins that field draws do not move between 10, 100 and 400 plants. Field organs are pooled one mesh per organ kind, with a geometry level per rung inside it; WebGPU translates known wind and seasonal morph effects to TSL for both surface and shadow positions. |
| 6 — stay on EZ-Tree       | Held. All eleven plants extend `PlantRenderer` and add only their own morphology; nothing in `src/lib/` imports from `src/app/`. Echinacea reuses the original seeded axis grower for annual green stem centrelines, while Thuja keeps the shared woody renderer and specializes only its scale-spray crown.                                                                                                                                                                   |
| 7 — self-contained folder | Held. No plant imports another — the shared calendar lives in `src/lib/calendar.js`. Textured plants carry their own assets; bark is generated in `src/lib/bark-plate.js` and shared. All eleven models are Three.js-free and their snapshots survive a JSON round-trip. `npm run plant:add` copies a plant that renders standing alone, with `three` as its only dependency.                                                                                                  |
| 8 — two front doors       | Held. All eleven plants ship a three.js class and an R3F component with matching props.                                                                                                                                                                                                                                                                                                                                                                                        |
| 9 — band budgets          | Held in full on blackcurrant, forsythia, lavender, Echinacea, Pennisetum, Cherry laurel and Thuja, and for triangles on hydrangea and miscanthus. `test/geometry-budget.test.js` holds the current cost of every plant at every band and forbids it growing. Ten-year Thuja costs 12,650 / 4,360 / 1,212 triangles in 3 / 2 / 2 draws; the age-five ratchet state is 5,409 / 1,884 / 549. The draw gaps on hydrangea and miscanthus are structural rather than costly.       |

### Extracting a plant

Distribution is shadcn-shaped, and the command exists:

```bash
npm run plant:add -- --list
npm run plant:add -- hydrangea ./src/ez-plants
```

The file list is never hardcoded — it is derived by walking the import graph from
the plant's renderer, so it cannot drift as the code moves, and it follows
`new URL('./leaf.webp', import.meta.url)` so a plant's plate travels with it.
Files keep their path relative to `src/lib/`, which is why every relative import
still resolves at the destination without rewriting.

| Plant        | Own files | Shared core | Total |
| ------------ | --------- | ----------- | ----- |
| pennisetum   | 5         | 19          | 24    |
| blackcurrant | 6         | 19          | 25    |
| miscanthus   | 6         | 20          | 26    |
| lavender     | 7         | 20          | 27    |
| forsythia    | 7         | 21          | 28    |
| hydrangea    | 7         | 21          | 28    |
| echinacea    | 5         | 20          | 25    |
| cherrylaurel | 6         | 20          | 26    |
| thuja        | 6         | 16          | 22    |

`three` is the only dependency an extracted plant needs, and that includes the
field layer: it is opt-in, lives outside every plant's import graph, and
`test/field-instancing.test.js` fails the build if a renderer ever reaches it.
`test/plant-extraction.test.js` extracts into a fresh directory and renders the
result, so a reintroduced cross-plant import fails the build too.

### What the two sliders mean for a grass

Everything in this library is driven by **plant age** and **day of year**, but the two
sliders divide the work differently for a caespitose grass than for a shrub. On the
shrubs, age grows a persistent woody framework and the day paints organs onto it. On
Miscanthus there is no framework to grow:

- **Age** shapes only the crown — how wide the clump of tillers is, how many culms it
  carries. It is divided before its centre opens out, so it never develops the
  doughnut of an undivided clump.
- **Day of year** builds and dismantles the entire visible plant, once. Nothing above
  the crown is ever more than one season old. A C4 grass waits for warm soil, so the
  clump is still bare stubble well into April; it reaches 2 m by August, heads in
  mid-August, silvers through October and then stands dry all winter until the cut.

## Three.js usage

```js
import { Hydrangea } from '@detoix/ez-plants';

const bush = new Hydrangea({
  ageYears: 6,
  dayOfYear: 230, // cream-white peak in a typical central-Poland season
  seasonProfile: 'typical',
});
scene.add(bush);

// Scrub through time — the plant is updated in place, never rebuilt.
bush.setTime({ ageYears: 12, dayOfYear: 200 });

// Choose a level of detail whenever you want to. Nothing does it for you.
bush.setLevel(1);

// Per frame — wind only, no camera.
bush.update(delta, elapsed);

// When done
bush.dispose();
```

At day 230 the Hydrangea is fully leafed and its terminal panicles are near the
cream-white peak. Day 30 instead shows bare framework with last season's dry tan heads;
they are removed through the modeled spring pruning window.

## Levels of detail

Every plant publishes the levels it can be drawn at, and **you choose which one
to draw**:

```js
plant.lodLevels; // 3 levels, each with a suggested distance
plant.setLevel(2); // draw the coarsest
```

That is the whole contract. **The library never reads a camera**, never measures
a distance, and never changes a level on its own. An application knows things a
library cannot — whether the plant is behind the viewer, whether this is a
thumbnail or a hero shot, whether it is rendering for print at ten times screen
resolution, what the frame budget looks like right now — and any of those can
matter more than metres.

The suggested distances are still worth publishing, because the library does
know roughly where each level stops looking right for a plant of that size.
They are advice, as data:

```js
new Forsythia().lodLevels.map((level) => level.distance); // [0, 7, 12]
```

If metres are the basis you want, `PlantLODController` turns one into a level
index. It is opt-in — nothing in the library constructs one — and it exists
only because hysteresis is fiddly: without it a plant sitting on a boundary
flips level every frame, and the remesh that follows is expensive and the
flicker is visible.

```js
import { PlantLODController } from '@detoix/ez-plants';

const lod = new PlantLODController({ levels: plant.lodLevels });

function animate(delta, elapsed) {
  const distance = camera.position.distanceTo(plant.position);
  plant.setLevel(lod.levelFor(distance)); // your camera, your decision
  plant.update(delta, elapsed); // wind only
}
```

Levels remesh in place rather than retaining a copy of the plant per level, so
three levels cost one plant's memory. The trade is CPU on the switch, which is
the other reason to want hysteresis.

A plant's own levels are a default, not a ceiling — the distances that suit a
garden close-up are not the ones that suit a landscape:

```js
new Hydrangea({
  lodLevels: [
    { distance: 0 },
    { distance: 25, detail: { leafStride: 2, leafScale: 1.2 } },
    { distance: 90, detail: { sectionStride: 4, leafStride: 6 } },
  ],
});
```

Each level may state a `shadowCast` of `'all'`, `'wood'` or `'none'`. Left
unset — the normal case — it is derived from the level's position: finest casts
everything, coarsest casts nothing, the ones between keep only the woody
silhouette. `stats().shadowDrawCalls` and `stats().shadowTriangles` report what
that costs.

(`Tree` is the exception, and an inherited one: `generateLODs()` builds a
`THREE.LOD`, which three.js drives from the camera itself. See
[Levels of Detail (LODs)](#levels-of-detail-lods) under Tree generator.)

## Fields

For hundreds of plants rather than one, there is an opt-in field renderer. It is
the only part of the library that depends on `@detoix/instanced-mesh`, which is
an optional peer — **install it, and deduplicate `three`, or per-instance
transforms silently stop reaching the shader.** See
[Installation](#installation).

For WebGL:

```js
import { Forsythia } from '@detoix/ez-plants';
import { createPrototypePool, PlantField } from '@detoix/ez-plants/field';

// A pool of seeds. Wood depends on the seed, so a field takes its variety from
// a handful of distinct skeletons plus per-placement yaw and scale — not from
// a unique plant per position.
const seeds = [1, 2, 3, 4].map(
  (seed) => new Forsythia({ seed, ageYears: 6, dayOfYear: 200 }),
);
const prototypes = createPrototypePool(seeds);

const field = new PlantField({
  prototypes,
  placements: positions.map((position) => ({
    position,
    rotationY: Math.random() * Math.PI * 2,
    scale: 0.9 + Math.random() * 0.2,
    level: 0, // your choice, per plant
  })),
  renderer, // pass it: without one, nothing draws on the first frame
});
scene.add(field);

field.setLevels(levels); // one index per placement, whenever you decide
field.update(delta, elapsed); // wind only — no camera here either
```

For WebGPU, keep the same prototype and field API and switch only the field
entry and renderer:

```js
import {
  createPrototypePool,
  PlantField,
} from '@detoix/ez-plants/field/webgpu';

const field = new PlantField({ prototypes, placements, renderer });
```

The WebGPU entry translates EZ-Plants' supported leaf wind, Thuja's
family-coherent crown and terminal motion, and authored back-face normals to
TSL, including instanced shadow deformation. It rejects an unknown GLSL
`ShaderMaterial` or `onBeforeCompile` hook instead of silently discarding the
effect.

**Keep the prototype plants alive.** A field draws their materials, and the wind
lives on those materials' compiled shaders. Dispose in order — field,
prototypes, then plants.

Two families, two strategies, because they want opposite answers:

- **Organs** are one instanced mesh per organ kind for the whole field. Every
  coarser band is the finest band with organs culled and the survivors
  rescaled, so the kind is allocated once, for the finest band, and every band
  shares those matrices: a band change is a survivor mask and a level override,
  never a free and an allocation. An `organLevel` ladder with genuinely
  different geometry becomes a geometry level inside that one mesh, so its
  coarse triangles and coordinate frame remain real and it costs a draw only
  while it is on screen.
- **Wood** is one mesh per prototype with real geometry LODs, because the
  buffers genuinely differ between levels. Its per-instance LOD resolver reads
  the same applied level as that placement's organs, so branches and foliage
  cross a boundary together rather than classifying two different bounds.

Draw calls do not grow with the number of plants:

| Plants | Draw calls |
| ------ | ---------- |
| 10     | 7          |
| 100    | 7          |
| 400    | 7          |

Those measurements put every placement on the same band. A field deliberately
mixing bands can activate more than one geometry rung for a kind, adding one
draw per active rung — still independent of how many plants use that rung.

### Changing a level costs one plant

`setLevels` and `setLevelAt` write only the placements whose level actually
changed, and a placement costs its own organs. That is what makes it safe to
drive levels from a camera in a render loop: a plant crossing a band boundary
does not stall the frame, however large the field is around it.

| Plants | Organ instances | One plant changes band |
| ------ | --------------- | ---------------------- |
| 20     | 26,733          | 0.9 ms                 |
| 120    | 147,968         | 0.9 ms                 |
| 480    | 584,528         | 0.9 ms                 |

`stats().instanceWrites` is the number to watch if it ever stops being true — it
counts organ instances written since the field was built, and should track the
plants that moved band rather than the size of the field.

The trade is slack. Every organ kind is allocated once, for its finest band,
because every coarser band is a subset of that one — so the buffers never move,
and a plant drawn at a coarse band leaves the rest of its slots reserved and
empty. Nothing is rendered there, but the per-frame culling pass still steps
over it:

```js
field.stats(); // { slots: 436_000, unusedSlots: 158_765, ... }
```

That is the price of never reallocating. A storage buffer cannot resize in
place, so growth re-uploads it whole and rebuilds both the material and culling
node graphs — synchronously — and a band change that grew a buffer was a stall.
Fixed allocation removes the stall and the growth together.

### The budget is advice, not a governor

`budget` is the number of organ instances you expect to afford. If the levels
you chose need more, **the field draws them anyway** and says so:

```js
field.stats();
// { organInstances: 812_400, budget: 500_000, overBudget: true, ... }
```

Nothing is coarsened, nothing is dropped. Silently overruling a level you asked
for would put the library back in charge of a decision that is yours; reporting
it leaves you the choice of raising the budget, coarsening some plants, or
placing fewer.

Worth knowing when you size it: a mature Forsythia still draws around 2,100
organ instances at its **coarsest** level, because that level coarsens the wood
but keeps every surviving leaf as real geometry. Hydrangea is heavier still. A
large field is therefore expensive however you set this, until the coarsest
level becomes a card rather than a canopy — an impostor, which the library does
not have yet.

## React Three Fiber usage

```tsx
import { Canvas } from '@react-three/fiber';
import { Hydrangea, type HydrangeaStats } from '@detoix/ez-plants/react';

<Canvas>
  <Hydrangea
    ageYears={6}
    dayOfYear={230}
    seasonProfile="late"
    level={0}
    onStats={(stats: HydrangeaStats) => console.log(stats.phenology.stage)}
  />
</Canvas>;
```

`level` is the same decision as `setLevel` on the imperative side, and it is
just as much yours: the component reads no camera either. If you want
distance-driven detail, compute it in your own component — R3F hands you the
camera in `useFrame` — and pass the result down.

Every plant follows the same shape, so swapping one for another is a one-word change:

```tsx
import { Miscanthus } from '@detoix/ez-plants/react';

<Miscanthus ageYears={8} dayOfYear={250} seasonProfile="typical" />;
```

The same contract includes Echinacea's photographed leaf cards and their GPU wind
deformation:

```tsx
import { Echinacea } from '@detoix/ez-plants/react';

<Echinacea
  ageYears={5}
  dayOfYear={205}
  seasonProfile="typical"
  leafWind={{ strength: { x: 0.045, y: 0, z: 0.045 } }}
/>;
```

`react` and `@react-three/fiber` are optional peer dependencies; importing the root
package never pulls React into your bundle.

## Care guidance and provenance

Every plant exposes source-cited care hints and its own calendar provenance, so a UI can
show _why_ it is telling you something:

```js
const { careHints, phenology } = bush.stats();
careHints[0].message; // "The modeled display begins 15 July and runs into early October ..."
careHints[0].source; // https://www.rhs.org.uk/plants/pdfs/plant-trials-and-awards/plant-bulletins/hydrangea-paniculata.pdf
phenology.bbch; // BBCH growth-stage code
```

Observed values and renderer assumptions are labelled separately in each profile
(`LIMELIGHT_SOURCES`, `LIMELIGHT_PHASE_ASSUMPTIONS`). Phase durations shape the animation
and are **not** claimed as observed station intervals; weather shifts a real plant by weeks.

## Shared demo page

`npm run dev` serves one demo page for the whole library, with a plant selector, an
**age** slider, a **day of year** slider, seasonal shortcuts, regional phenology
profiles, care events and review cameras. State is reflected in the URL:

```
http://localhost:5173/?plant=hydrangea&year=6&day=230&profile=typical&view=three-quarter
http://localhost:5173/?plant=cherrylaurel&year=8&day=119&profile=typical&view=three-quarter
http://localhost:5173/?plant=miscanthus&year=8&day=250&profile=typical&view=three-quarter
http://localhost:5173/?plant=lavender&year=4&day=190&profile=central&view=three-quarter
http://localhost:5173/?plant=echinacea&year=5&day=205&profile=typical&view=three-quarter
http://localhost:5173/?plant=thuja&year=10&day=160&profile=typical&view=three-quarter
```

# Running Standalone App Locally

To run the standalone app locally, you first need to build the EZ-Tree library before running the app.

```bash
npm install
npm run app
```

# Running App with Docker

```bash
docker compose build
docker compose up -d
```

# Tree generator

The procedural tree generator inherited from EZ-Tree, unchanged. Trees are a
separate thing from the garden plants above: they take a `TreeOptions` bag rather
than an age and a day, and they are not cultivar-level. Dan Greenheck hosts the
original tree app at <https://eztree.dev>.

## Generating a tree

```js
// Create new instance
const tree = new Tree();

// Set parameters
tree.options.seed = 12345;
tree.options.trunk.length = 20;
tree.options.branch.levels = 3;

// Generate tree and add to your Three.js scene
tree.generate();
scene.add(tree);
```

Any time the tree parameters are changed, you must call `generate()` to regenerate the geometry.

## Levels of Detail (LODs)

For scenes with many trees, `generateLODs()` builds the tree at multiple levels of detail hosted in a `THREE.LOD` object inside the tree group. The renderer automatically switches levels based on camera distance. All levels are meshed from the same skeleton, so the tree's silhouette stays consistent across switches — distant levels just use fewer ring segments and fewer (but larger) leaves.

```js
const tree = new Tree();
tree.loadPreset('Ash Medium');
tree.generateLODs(); // instead of generate()
scene.add(tree);
```

The default levels (`Tree.defaultLODLevels`) switch at 100 and 250 units, reducing to roughly 40% and 20% of the full triangle count. You can pass custom levels:

```js
tree.generateLODs([
  { distance: 0, detail: {} }, // full detail
  {
    distance: 80,
    hysteresis: 0.05,
    detail: {
      sectionStride: 3, // sample every 3rd ring along each branch
      segmentFactor: 0.75, // reduce radial segments to 75% (min 3)
      leafStride: 2, // keep every 2nd leaf...
      leafScale: 1.4, // ...enlarged to preserve canopy coverage
      billboard: 'single', // drop the second crossed leaf quad
    },
  },
]);
```

All LOD levels share one bark material and one leaf material, so `tree.update(time)` animates wind at every level. Calling `generate()` afterwards tears the LOD down and restores the single full-detail mesh pair (note that exporting a tree generated with `generateLODs()` to GLB will include every level).

### Trees under a WebGPU renderer

`tree.update(time)` drives the leaf wind through `LeafWind`, which reaches the
shader by patching `onBeforeCompile` and splicing GLSL into the vertex stage.
A `WebGPURenderer` has no such hook — it rebuilds each material from its
properties — so a tree renders correctly and stands perfectly still. The clock
keeps advancing; nothing reads it.

Carry the motion across with the `webgpu` entry, after `generateLODs()`:

```js
import { createTreeLeafWind } from '@detoix/ez-plants/webgpu';

const wind = createTreeLeafWind(); // one controller for the whole scene
for (const tree of trees) wind.applyTo(tree);

// once per frame, not once per tree
wind.setTime(elapsedSeconds);
```

`applyTo` swaps the tree's leaf material for a node material carrying the wind
as a TSL position node, and clears the GLSL hooks that no longer apply. Every
LOD level shares one leaf material, so a single call covers all of them
including the far billboard. Bark is untouched.

This entry needs `three/tsl` but deliberately not `@detoix/instanced-mesh`:
swaying one tree should not pull in the instancing package. It is a separate
effect from the field backend's plant wind in `./field/webgpu`, which handles
the instanced case — the two are matched by eye, not by contract, so tuning one
does not change the other.

If you have your own LOD or instancing system, `tree.createGeometry(detail)` returns raw `{ branches, leaves }` `BufferGeometry` pairs at any detail level without touching the tree's own meshes.

## Tree parameters

The `TreeOptions` class defines an options object that controls various parameters of a procedurally generated tree. Each property of this object allows for customization of the tree's appearance, including bark, branches, and leaves. Below is a detailed explanation of each property of the `TreeOptions` object.

### General Properties

- **`seed`**: Sets the initial value for random generation, ensuring consistent tree generation when using the same seed.
- **`type`**: Defines the type of the tree, which can be set to one of the options from the `TreeType` enumeration (e.g., `TreeType.Deciduous`).

### Bark Parameters

The `bark` object controls the appearance and properties of the tree trunk.

- **`type`**: Optional informational identifier for the bark asset. The core library does not resolve texture names.
- **`tint`**: Determines the color tint applied to the bark, defined as a hexadecimal color value (e.g., `0xffffff` for white).
- **`flatShading`**: Boolean property indicating whether to use flat shading (`true`) or smooth shading (`false`) for the bark.
- **`textured`**: Boolean value that indicates if a texture is applied to the bark (`true` or `false`).
- **`maps`**: Caller-supplied `THREE.Texture` objects in `{ color, ao, normal, roughness }`. No textures are bundled with the library.
- **`textureScale`**: Controls the scale of the bark texture in both the `x` and `y` axes. It is an object with properties `x` and `y` to define the scaling factors.

### Branch Parameters

The `branch` object defines parameters for the trunk and branch levels of the tree.

- **`levels`**: Number of recursive branch levels. Setting this to `0` creates only the trunk, while higher values add more branches.
- **`angle`**: Defines the angle, in degrees, at which child branches grow relative to their parent branch. This is specified separately for each level.
- **`children`**: Specifies the number of child branches at each level, with the index (`0`, `1`, `2`, etc.) representing the level.
- **`force`**: Represents an external directional force encouraging tree growth, defined by `direction` (a vector object `{ x, y, z }`) and `strength` (a numeric value).
- **`gnarliness`**: Defines how twisted or curled each branch level should be, specified for each level.
- **`length`**: Length of the branches at each level. This is an object with keys representing each level.
- **`radius`**: Radius (or thickness) of the branches at each level.
- **`sections`**: Number of segments along the length of each branch level, controlling the resolution of the branch mesh.
- **`segments`**: Number of radial segments that make up each branch, with a higher value resulting in a smoother cylinder.
- **`start`**: Specifies where along the parent branch (as a fraction from `0` to `1`) the child branches should start forming.
- **`taper`**: Controls the tapering of the branches at each level. A value between `0` and `1` defines the reduction in radius from base to tip.
- **`twist`**: Defines the amount of twisting applied to each branch level.

### Leaf Parameters

The `leaves` object defines properties that control the appearance and placement of leaves.

- **`type`**: Optional informational identifier for the leaf asset. The core library does not resolve texture names.
- **`map`**: Caller-supplied leaf `THREE.Texture`. No leaf textures are bundled with the library.
- **`billboard`**: Defines how leaves are rendered. The `Billboard` enumeration can be set to `Single` or `Double` to indicate single or perpendicular double-sided leaves.
- **`angle`**: Defines the angle of the leaves relative to the parent branch, in degrees.
- **`count`**: Number of leaves to generate.
- **`start`**: Specifies where along the length of the branch (as a value between `0` and `1`) leaves should start growing.
- **`size`**: Size of the leaves, represented as a numeric value.
- **`sizeVariance`**: Specifies how much variance in size each leaf instance should have, making the leaves look more natural.
- **`tint`**: Tint color applied to the leaves, defined as a hexadecimal color value (e.g., `0xffffff` for white).
- **`alphaTest`**: Sets the alpha threshold for leaf transparency, controlling the transparency of the leaf textures.
