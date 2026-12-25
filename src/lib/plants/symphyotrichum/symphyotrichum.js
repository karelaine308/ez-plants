import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { createLeafCardGeometry } from '../../leaf-geometry.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  createAsterHeadGeometry,
  createAsterHeadTexture,
  createBentLeafCardGeometry,
  createClaspingLeafTexture,
} from './geometry.js';
import { LAEVE_PROFILE } from './laeve.js';
import { NOVAE_ANGLIAE_PROFILE } from './novaeangliae.js';
import { createSymphyotrichumModel, evaluateSymphyotrichumModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);
/** Spare leaf slots: last year's litter and this year's leaves overlap for a week or two in April. */
const LEAF_POOL_HEADROOM = 1.4;

/**
 * A head is a dish of ray plate and a small disc: 11 triangles at band 0 (a
 * six-sided star, a three-sided disc and an upright puff card for the spent
 * head), then 5 and 2. 650 heads cannot be modelled ray
 * by ray, and the 55 rays are a texture (rule 9).
 */
const HEAD_LADDER = Object.freeze([
  Object.freeze({ sides: 6, discSides: 3, puff: 1 }),
  Object.freeze({ sides: 0, discSides: 1, puff: 1 }),
  Object.freeze({ sides: 0, discSides: 0, puff: 0 }),
]);

const DEFAULT_LOD_LEVELS = Object.freeze([
  Object.freeze({ distance: 0, detail: Object.freeze({ organLevel: 0 }) }),
  Object.freeze({
    distance: 6,
    hysteresis: 0.1,
    detail: Object.freeze({ leafStride: 3, leafScale: 1.27, organLevel: 1 }),
  }),
  Object.freeze({
    distance: 11,
    hysteresis: 0.12,
    detail: Object.freeze({ leafStride: 5, leafScale: 1.5, organLevel: 2 }),
  }),
]);

/** One segment of stem per section, at every band; see Echinacea. */
const STEM_SECTION_STRIDE = 1;

const STEM_GREEN = new THREE.Color(0x7b9250);
const STEM_RED = new THREE.Color(0x8a6a50);
const STEM_DRY = new THREE.Color(0x76624c);
const STEM_WEATHERED = new THREE.Color(0x66564a);

const LEAF_GREEN = new THREE.Color(0x7aa550);
const LEAF_TUFT_PURPLE = new THREE.Color(0x7d6a7a);
const LEAF_YELLOW = new THREE.Color(0xa8a050);
const LEAF_DEAD = new THREE.Color(0x4a3727);
// Fallen leaves: tan when fresh, darker brown as autumn goes on.
const LEAF_LITTER_FRESH = new THREE.Color(0xa88f5c);
const LEAF_LITTER_OLD = new THREE.Color(0x6a4e32);

// Head tints multiply the vertex colours (violet rays, yellow disc). The blue
// channel carries the ray-visibility step above 2, so every tint stays below 2.
// A bud keeps its own authored bud colours (green, purple tip), so no tint.
const HEAD_BUD = new THREE.Color(1, 1, 1);
const HEAD_OPEN = new THREE.Color(1, 1, 1);
const HEAD_OPEN_OLD = new THREE.Color(0.85, 0.62, 1);
// Seed and winter heads show the pappus puff (grey-tan in the plate); the
// tint only dims it. Every channel stays at or below 1.
const HEAD_SEED = new THREE.Color(1, 0.96, 0.88);
const HEAD_WINTER = new THREE.Color(0.8, 0.75, 0.68);

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

/**
 * Everything the renderer draws differently per species: colours, the head
 * plate and its cache keys, the head material's glow. Each species has its own
 * cache keys, so two species in one scene never share a plate or a head mesh.
 */
const VISUALS = Object.freeze({
  'novae-angliae': Object.freeze({
    profile: NOVAE_ANGLIAE_PROFILE,
    idPrefix: 'symphyotrichum',
    detailStrideSalt: 'symphyotrichum-novae-angliae-detail',
    leafName: 'Symphyotrichum_NovaeAngliae_Leaves',
    leafWindVariant: 'symphyotrichum-novae-angliae-leaves',
    leafPlateKey: 'symphyotrichum/clasping-leaf',
    headTextureKey: 'symphyotrichum/head-rays',
    headTextureOptions: Object.freeze({}),
    headGeometryKey: 'symphyotrichum/head',
    headStyle: null,
    headEmissive: 0x3b2a5c,
    headEmissiveIntensity: 0.75,
    discAged: null,
    stemGreen: STEM_GREEN,
    stemRed: STEM_RED,
    stemDry: STEM_DRY,
    stemWeathered: STEM_WEATHERED,
    leafGreen: LEAF_GREEN,
    leafYoung: LEAF_GREEN,
    leafTuft: LEAF_TUFT_PURPLE,
    leafYellow: LEAF_YELLOW,
    leafDead: LEAF_DEAD,
    litterFresh: LEAF_LITTER_FRESH,
    litterOld: LEAF_LITTER_OLD,
    headOldTint: HEAD_OPEN_OLD,
    basalLitterRoom: 1,
    fadedHeads: false,
  }),
  laeve: Object.freeze({
    profile: LAEVE_PROFILE,
    idPrefix: 'symphyotrichum-laeve',
    detailStrideSalt: 'symphyotrichum-laeve-detail',
    leafName: 'Symphyotrichum_Laeve_Leaves',
    leafWindVariant: 'symphyotrichum-laeve-leaves',
    leafPlateKey: 'symphyotrichum-laeve/clasping-leaf',
    // A small clasping base, about half the old flap width (Karen, 25 Dec 2026).
    leafPlateOptions: Object.freeze({ earHalfWidth: 0.42, earHeight: 0.05, earCentre: 0.04 }),
    headTextureKey: 'symphyotrichum-laeve/head-rays',
    // 20 rays (sources 15 to 30; Karen photo, 10 Dec 2026), a 192 px cell, rays that leave visible gaps.
    headTextureOptions: Object.freeze({ size: 192, rays: 20, rayFill: 0.74, name: 'Symphyotrichum_Laeve_HeadPlate' }),
    headGeometryKey: 'symphyotrichum-laeve/head',
    // Pale blue-violet rays (lit hex about #9a96d4), yellow disc, green bracts.
    headStyle: Object.freeze({
      rayCentre: 0x948fd6,
      rayTip: 0x8782cc,
      discBase: 0xe3bf3a,
      discApex: 0xebc93f,
      puff: 0xd3c2a2,
      // Unopened buds: green bracts with a violet tinge (Karen photo, 10 Dec 2026).
      budGreen: 0x949cae,
      budTipMix: 0x8a82d6,
      budTipAmount: 0.55,
    }),
    headEmissive: 0x34347a,
    headEmissiveIntensity: 0.3,
    // Purplish red (#8e3b4a) once a head fades; the disc stays yellow while it is open.
    discAged: new THREE.Color(0x8e3b4a),
    stemGreen: new THREE.Color(0x8aa07c),
    branchGreen: new THREE.Color(0xa6c096),
    keepBranches: true,
    bentLeaves: true,
    // Near-band heads use a pentagon of ray plate (5 triangles, not 6) to pay for denser clusters.
    nearHeadSides: 5,
    stemRed: new THREE.Color(0x8a7a76),
    stemDry: new THREE.Color(0x6a5846),
    stemWeathered: new THREE.Color(0x5a4c40),
    leafGreen: new THREE.Color(0x729d80),
    leafYoung: new THREE.Color(0x9cc08a),
    leafTuft: new THREE.Color(0x6f9a82),
    leafYellow: new THREE.Color(0x9aa070),
    leafDead: new THREE.Color(0x4a3426),
    litterFresh: new THREE.Color(0x9b8660),
    litterOld: new THREE.Color(0x5e4630),
    headOldTint: new THREE.Color(0.96, 0.92, 1),
    basalLitterRoom: 2,
    fadedHeads: true,
  }),
});

const SPECIES_KEYS = Object.freeze({ 'novae-angliae': 'novae-angliae', laeve: 'laeve' });

const RAY_MORPH_VERSION = 'symphyotrichum-head-ray-morph-v2';

/**
 * Collapse ray vertices as a head buds or sheds its rays. Ray visibility is
 * packed into instance blue (two units per quantised step) and a head flag
 * into red; each channel's remainder modulo two is the real tint. One head
 * kind, one draw, through every phenological mixture. Copied from the
 * coneflower's ray morph (rule 7 forbids importing it); the attribute names
 * `magnusRay` and `magnusHead` are the shared contract.
 */
function installHeadMorph(material, { shadowPass = false, discAged = null } = {}) {
  const previousCompile = material.onBeforeCompile.bind(material);
  const previousCacheKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    if (shadowPass) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <batching_pars_vertex>',
        '#include <batching_pars_vertex>\n#include <color_pars_vertex>',
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        '#include <common>\n#include <color_pars_fragment>',
      );
    }
    if (!shadowPass) {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vMagnusGlow;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vMagnusGlow;',
        );
    }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float magnusRay;
attribute float magnusHead;
attribute vec3 magnusBudPos;
attribute vec3 magnusBudColor;${shadowPass ? '' : '\nvarying float vMagnusGlow;'}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 magnusInstanceTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 magnusInstanceTint = getColorTexture().rgb;
#else
  vec3 magnusInstanceTint = vec3(3.0, 1.0, 511.0);
#endif
  float magnusHeadVisibility = clamp(floor(magnusInstanceTint.r * 0.5), 0.0, 1.0);
  float magnusRayVisibility = clamp(floor(magnusInstanceTint.b * 0.5) / 255.0, 0.0, 1.0);
  transformed.xz *= mix(1.0, magnusHeadVisibility, magnusHead);
  transformed.y = mix(transformed.y, 1.0, magnusHead * (1.0 - magnusHeadVisibility));
  transformed.xz *= mix(1.0, magnusRayVisibility, magnusRay);
  // A bud (no rays yet, not a spent head) folds the ray star and disc into a
  // small closed ovoid, and unfolds as the rays come out.
  float magnusBudFold = (1.0 - magnusRayVisibility) * (1.0 - magnusHeadVisibility);
  transformed = mix(transformed, magnusBudPos, magnusBudFold * (1.0 - magnusHead));
#if ${shadowPass ? '0' : '1'}
  vColor.rgb = mix(vColor.rgb, magnusBudColor, magnusBudFold * (1.0 - magnusHead));
  // Violet glow weight: buds dim it; a spent head (seed or winter, flagged by
  // head visibility) fades it with its rays to zero, leaving only its own
  // grey-tan pappus colour.
  vMagnusGlow = mix(1.0 - 0.9 * magnusBudFold, magnusRayVisibility, magnusHeadVisibility);
  float magnusTintRed = mod(magnusInstanceTint.r, 2.0);
  float magnusTintBlue = mod(magnusInstanceTint.b, 2.0);
  vColor.r *= magnusTintRed / max(magnusInstanceTint.r, 0.000001);
  vColor.b *= magnusTintBlue / max(magnusInstanceTint.b, 0.000001);
${
  discAged
    ? `  // The disc (neither ray nor puff) goes purplish red as a head fades and sets seed.
  float magnusIsDisc = (1.0 - magnusRay) * (1.0 - magnusHead);
  vColor.rgb = mix(vColor.rgb, vec3(${discAged.r.toFixed(4)}, ${discAged.g.toFixed(4)}, ${discAged.b.toFixed(4)}), magnusIsDisc * magnusHeadVisibility);
`
    : ''
}#endif`,
      );
  };
  material.customProgramCacheKey = () =>
    `${previousCacheKey()}|${RAY_MORPH_VERSION}|${shadowPass ? 'shadow' : 'surface'}${discAged ? '|disc-aged' : ''}`;
  material.needsUpdate = true;
  return setInstanceDeformation(material, MAGNUS_HEAD_DEFORMATION);
}

/**
 * Symphyotrichum novae-angliae, New England aster.
 *
 * Herbaceous like Echinacea and Eutrochium: the crown persists and everything
 * above it is rebuilt each year. EZ-Tree's seeded axis grower authors the stem
 * centrelines; side branches and twigs are short straight runs. All are drawn
 * as one instanced tube kind. Leaves are clasping lance cards (stem leaves,
 * a basal tuft and fallen litter share one pool); each of up to about 900
 * heads is one instance of a small dish of ray plate and a yellow disc.
 */
export class Symphyotrichum extends PlantRenderer {
  #model;
  #species;
  #visual;

  constructor(options = {}) {
    // A species key, or what `serialize()` writes (its Latin name beside a `speciesKey`).
    const requested = options.speciesKey ?? options.species ?? 'novae-angliae';
    const species =
      Object.keys(VISUALS).find((key) => key === requested || VISUALS[key].profile.species === requested) ??
      requested;
    if (!Object.hasOwn(SPECIES_KEYS, species)) {
      throw new RangeError(`species must be one of ${Object.keys(SPECIES_KEYS).join(', ')}`);
    }
    const visual = VISUALS[species];
    const cultivar = options.cultivar ?? visual.profile.cultivar;
    if (cultivar !== visual.profile.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture(visual.leafPlateKey, visual.leafPlateOptions ?? {}, createClaspingLeafTexture);
    super({
      profile: visual.profile,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Symphyotrichum',
      detailStrideSalt: visual.detailStrideSalt,
      plantId: options.plantId ?? `${visual.idPrefix}:${options.seed ?? 1790}`,
      seed: options.seed ?? 1790,
      maxYears: options.maxYears ?? visual.profile.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? (species === 'laeve' ? 258 : 266),
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.04, 0, 0.04),
        frequency: 0.38,
        scale: 0.6,
        ...options.leafWind,
      },
    });
    this.#species = species;
    this.#visual = visual;
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createSymphyotrichumModel(species, { seed: this.seed, maxYears: this.maxYears });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; stems are the `stems`
    // instance kind, so the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: this.#visual.leafName,
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: this.#visual.leafWindVariant,
    });
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    this._protect('_headTexture');
    this._headTexture = sharedTexture(
      this.#visual.headTextureKey,
      this.#visual.headTextureOptions,
      createAsterHeadTexture,
    );
    const head = installHeadMorph(
      keepAuthoredNormalsOnBackFaces(
        this._material({
          color: 0xffffff,
          map: this._headTexture,
          alphaTest: 0.4,
          vertexColors: true,
          side: THREE.DoubleSide,
          roughness: 0.85,
          metalness: 0,
          // Seen from behind or from above a head's back must still read violet
          // (a small constant glow), never near black.
          emissive: this.#visual.headEmissive,
          emissiveIntensity: this.#visual.headEmissiveIntensity,
        }),
      ),
      { discAged: this.#visual.discAged },
    );
    head.alphaToCoverage = true;
    this._materials = {
      stem: this._material({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      head,
      headDepth: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDepthMaterial({
            name: 'Symphyotrichum_Head_Depth',
            side: THREE.DoubleSide,
            depthPacking: THREE.RGBADepthPacking,
          }),
          { shadowPass: true },
        ),
      ),
      headDistance: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDistanceMaterial({ name: 'Symphyotrichum_Head_Distance', side: THREE.DoubleSide }),
          { shadowPass: true },
        ),
      ),
    };
  }

  #buildStableGraph() {
    const historicalCounts = this._emptyInstanceCounts();
    const unknownYearCounts = this._emptyInstanceCounts();
    const add = (kind, amount) => {
      historicalCounts[kind] += amount;
      unknownYearCounts[kind] += amount;
    };
    for (const shoot of this.#model.shoots) {
      for (const axis of shoot.axes) add('stems', axis.points.length - 1);
      add('leaves', Math.ceil(shoot.leaves.length * LEAF_POOL_HEADROOM));
      add('heads', shoot.heads.length);
      if (this.#model.speciesKey === 'laeve') add('stems', shoot.heads.length * 2);  // stalks (up to 2 segments)
    }
    add('leaves', this.#model.basalLeaves.length * this.#visual.basalLitterRoom);
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Symphyotrichum_HerbaceousStems',
      geometries: [this._stemGeometry(3, { openEnded: true }), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Symphyotrichum_ClaspingLeaves',
      geometry: this.#visual.bentLeaves
        ? this._sharedGeometry(
            'symphyotrichum-laeve/bent-leaf-card',
            { roundedNormals: this._assets.leaf.roundedNormals, bend: 0.45 },
            createBentLeafCardGeometry,
          )
        : this._sharedGeometry(
            'shared/leaf-card',
            { roundedNormals: this._assets.leaf.roundedNormals },
            createLeafCardGeometry,
          ),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('heads', {
      name: 'Symphyotrichum_Capitula',
      geometries: HEAD_LADDER.map((rung0, level) => {
        const rung = level === 0 && this.#visual.nearHeadSides ? { ...rung0, sides: this.#visual.nearHeadSides } : rung0;
        return this._sharedGeometry(
          `${this.#visual.headGeometryKey}-${level}`,
          this.#visual.headStyle ? { ...rung, style: this.#visual.headStyle } : rung,
          createAsterHeadGeometry,
        );
      }),
      material: this._materials.head,
      group: this._flowerGroup,
      receivesShadow: false,
    });
    const heads = this._instancePool.mesh('heads');
    heads.customDepthMaterial = this._materials.headDepth;
    heads.customDistanceMaterial = this._materials.headDistance;
  }

  #identity(organId, kind) {
    let identity = this._runtime.identities.get(organId);
    if (!identity) {
      identity = this._renderIdentity(organId, kind);
      this._runtime.identities.set(organId, identity);
    }
    return identity;
  }

  #stemColour(axis, phenology) {
    const v = this.#visual;
    if (axis.cohort === 'dry') {
      return v.stemDry.clone().lerp(v.stemWeathered, clamp01(axis.weathering * 0.8));
    }
    const reddish = axis.kind === 'main' ? 0.25 : 0.1;
    const green = (axis.kind === 'branch' || axis.kind === 'stalk') && v.branchGreen ? v.branchGreen : v.stemGreen;
    return green.clone().lerp(v.stemRed, reddish).lerp(v.stemDry, clamp01(phenology.dryProgress * 0.9));
  }

  #leafColour(leaf, phenology) {
    const v = this.#visual;
    if (leaf.litter) {
      // Last year's litter (still lying in spring) is old; this year's darkens through autumn.
      const old = leaf.autumnProgress >= 1 && phenology.dayOfYear < 200 ? 1 : clamp01(phenology.autumnProgress);
      return v.litterFresh.clone().lerp(v.litterOld, old * 0.85);
    }
    const colour = v.leafGreen.clone();
    // Young leaves (the first-year plug) are a lighter green.
    if (leaf.young) colour.lerp(v.leafYoung, clamp01(leaf.young));
    if (leaf.kind === 'basal') {
      colour.lerp(v.leafTuft, 0.3 * leaf.tuft);
      if (!leaf.senescence) return colour;
    }
    colour.lerp(v.leafYellow, clamp01(leaf.senescence));
    colour.lerp(v.leafDead, clamp01((leaf.autumnProgress - 0.1) * 1.3));
    return colour;
  }

  #headColour(head) {
    switch (head.stage) {
      case 'bud':
        return HEAD_BUD.clone();
      case 'opening':
      case 'open':
        return HEAD_OPEN.clone().lerp(this.#visual.headOldTint, clamp01(head.maturity * 1.6));
      case 'faded':
        return HEAD_OPEN.clone().lerp(this.#visual.headOldTint, 1);
      case 'seed':
        return HEAD_SEED.clone();
      default:
        return HEAD_SEED.clone().lerp(HEAD_WINTER, head.weathering);
    }
  }

  #setAxis(axis, phenology) {
    // At the coarsest band only half the short side branches are drawn (the same
    // stable subset every time); their heads and leaves carry on.
    if (axis.kind === 'branch' && !this.#visual.keepBranches && this._detail.leafStride >= 5 && this._organDetailScale(axis.id, 2, 1) <= 0) {
      return 0;
    }
    const segment = new THREE.Object3D();
    let written = 0;
    // Far bands draw each twig and stalk arc with a third of the segments (the arc stays smooth at that distance).
    const stride =
      this.#visual.keepBranches && axis.kind !== 'main' && this._detail.organLevel >= 2 ? (axis.kind === 'branch' ? 5 : 3) : STEM_SECTION_STRIDE;
    for (let index = 0; index < axis.points.length - 1; index += stride) {
      const endIndex = Math.min(index + stride, axis.points.length - 1);
      const start = vector(axis.points[index]);
      const end = vector(axis.points[endIndex]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      const sourceRadius = axis.radii[Math.min(index, axis.radii.length - 1)];
      const radius = Math.max(0.0005, sourceRadius * axis.radiusScale);
      composeSegmentMatrix(segment, start, end, radius);
      this._writeInstance(
        'stems',
        this.#identity(`${axis.id}:segment:${index}`, 'stem-segment'),
        segment.matrix,
        this.#stemColour(axis, phenology),
      );
      written += 1;
    }
    return written;
  }

  #setLeaf(leaf, detailScale, phenology) {
    const direction = vector(leaf.direction, UP).normalize();
    const normal = vector(leaf.normal, new THREE.Vector3(0, 0, 1)).normalize();
    const quaternion = makeBasisQuaternion(direction, normal);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, leaf.roll));
    this._writeInstance(
      'leaves',
      this.#identity(leaf.id, 'leaf'),
      new THREE.Matrix4().compose(
        vector(leaf.position),
        quaternion,
        new THREE.Vector3(leaf.widthM * detailScale, leaf.lengthM * detailScale, leaf.widthM * detailScale),
      ),
      this.#leafColour(leaf, phenology),
    );
  }

  #setHead(head, detailScale) {
    const direction = vector(head.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, UP);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, head.spin));
    const size = head.visualScale * head.headScale * detailScale;
    const colour = this.#headColour(head);
    // Two red units flag a spent head, showing its puff; two blue units per quantised step
    // carry ray visibility. The shader restores the seasonal remainders.
    if (head.stage === 'seed' || head.stage === 'winter' || head.stage === 'faded') colour.r += 2;
    colour.b += Math.round(clamp01(head.rayVisibility) * 255) * 2;
    this._writeInstance(
      'heads',
      this.#identity(head.id, 'flower-head'),
      new THREE.Matrix4().compose(vector(head.position), quaternion, new THREE.Vector3(size, size, size)),
      colour,
    );
  }

  _applySnapshot(snapshot) {
    this._instancePool.beginFrame();
    const phenology = snapshot.phenology;
    let visibleStems = 0;
    let visibleAxes = 0;
    let stemSegments = 0;
    let visibleLeaves = 0;
    let visibleLitterLeaves = 0;
    let visibleHeads = 0;
    let visibleFlowers = 0;
    let visibleFlowerBuds = 0;
    let visibleSeedHeads = 0;
    let visibleFadedHeads = 0;
    this._instancePool.suppress(this._detail.dropKinds);

    for (const axis of snapshot.axes) {
      if (!axis.visible) continue;
      visibleAxes += 1;
      if (axis.kind === 'main') visibleStems += 1;
      stemSegments += this.#setAxis(axis, phenology);
    }
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale, phenology);
      visibleLeaves += 1;
      if (leaf.litter) visibleLitterLeaves += 1;
    }
    // Every head survives every band: it is the plant's signature.
    for (const head of snapshot.heads) {
      const detailScale = this._organDetailScale(head.id, 1, 1);
      if (detailScale <= 0) continue;
      this.#setHead(head, detailScale);
      visibleHeads += 1;
      if (head.stage === 'bud') visibleFlowerBuds += 1;
      else if (head.stage === 'open' || head.stage === 'opening') visibleFlowers += 1;
      else if (head.stage === 'faded') visibleFadedHeads += 1;
      else visibleSeedHeads += 1;
    }
    this._instancePool.commitFrame();
    this._renderStats = {
      visibleCanes: visibleStems,
      visibleShoots: visibleStems,
      visibleStems,
      visibleAxes,
      stemSegments,
      visibleLeaves,
      visibleLitterLeaves,
      visibleHeads,
      visibleFlowers,
      visibleFlowerBuds,
      visibleSeedHeads,
      ...(this.#visual.fadedHeads ? { visibleFadedHeads } : {}),
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateSymphyotrichumModel(this.#model, {
      ageYears: this.ageYears,
      dayOfYear: this.dayOfYear,
      events: this._events,
      seasonProfile: this.seasonProfile,
      offsetDays: this.offsetDays,
    });
  }

  setPhenologyProfile({ seasonProfile = this.seasonProfile, offsetDays = this.offsetDays } = {}) {
    return this.setState({ seasonProfile, offsetDays });
  }

  stats() {
    return {
      ...this._snapshot.stats,
      ...this._renderStats,
      species: this._snapshot.species,
      cultivar: this.cultivar,
      ageYears: this.ageYears,
      dayOfYear: this.dayOfYear,
      seasonProfile: this.seasonProfile,
      lean: this._snapshot.lean,
      crown: this._snapshot.crown,
      dimensions: this._snapshot.dimensions,
      phenology: this._snapshot.phenology,
      careHints: this._snapshot.careHints,
    };
  }

  serialize() {
    return {
      schemaVersion: 1,
      type: 'Symphyotrichum',
      speciesKey: this.#species,
      plantId: this._plantId,
      species: this.#visual.profile.species,
      cultivar: this.cultivar,
      seed: this.seed,
      maxYears: this.maxYears,
      ageYears: this.ageYears,
      dayOfYear: this.dayOfYear,
      seasonProfile: this.seasonProfile,
      offsetDays: this.offsetDays,
      events: [],
    };
  }
}

export default Symphyotrichum;
