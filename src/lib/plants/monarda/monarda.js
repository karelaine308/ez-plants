import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { createLeafCardGeometry } from '../../leaf-geometry.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  createBergamotHeadGeometry,
  createBergamotHeadTexture,
  createBergamotLeafTexture,
} from './geometry.js';
import { FISTULOSA_PROFILE } from './fistulosa.js';
import { createFistulosaModel, evaluateFistulosaModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);
/** Spare leaf slots: last year's litter and this year's leaves overlap for a week or two in April. */
const LEAF_POOL_HEADROOM = 1.4;

/**
 * A head is a small green calyx ball, a shaggy crown of alpha-cut tube cards
 * (each card a plate of three curved tubes with hooded lips and stamens), a
 * full round seed ball standing on the stem tip and a few leafy bracts. Band 0
 * is 22 cards in three tiers (44 triangles), a 12-triangle calyx, a 64-triangle
 * seed ball with 3 bristle cards (6), 5 green bracts (10) and 5 dry ones (10): 146. Band 1 is 12 cards
 * and a 24-triangle ball (48); band 2 is 5 cards and a 10-triangle ball (20).
 * The tubes, lips, stamens and the seed head's honeycomb of hollow tubes are a
 * texture (rule 9).
 */
const HEAD_LADDER = Object.freeze([
  Object.freeze({ tiers: [[8, 55, 0.042, 0], [8, 30, 0.036, 0.5], [6, 66, 0.03, 0.25]], calyxSides: 6, seedSides: 8, seedLat: [35, 70, 110, 145], fuzz: 3, bracts: 5 }),
  Object.freeze({ tiers: [[6, 48, 0.036, 0], [6, 26, 0.034, 0.5]], calyxSides: 0, seedSides: 6, seedLat: [60, 120], fuzz: 0, bracts: 0 }),
  Object.freeze({ tiers: [[5, 40, 0.036, 0]], calyxSides: 0, seedSides: 5, seedLat: [90], fuzz: 0, bracts: 0 }),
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

const STEM_GREEN = new THREE.Color(0x889a5c);
const STEM_RED = new THREE.Color(0x8c5a52);
const STEM_DRY = new THREE.Color(0x9c8a68);
const STEM_WEATHERED = new THREE.Color(0x8a7a5e);

const LEAF_GREEN = new THREE.Color(0x7e9a68);
const LEAF_MILDEW = new THREE.Color(0xb3bfa8);
const LEAF_YELLOW = new THREE.Color(0xb3ad5a);
const LEAF_BROWN = new THREE.Color(0x77593a);
const LEAF_LOW_GREEN = new THREE.Color(0x6f8f58);
const LEAF_LOW_PURPLE = new THREE.Color(0x7c6a78);
// Fallen leaves: tan-brown when fresh, darker as the year goes on.
const LEAF_LITTER_FRESH = new THREE.Color(0x9c8458);
const LEAF_LITTER_OLD = new THREE.Color(0x66503a);

// Head tints multiply the vertex colours (lavender flowers, green and pink
// bracts, brown seed ball). The blue channel carries the flower-visibility step
// above 2, so every tint stays below 2. A bud keeps its own authored bud colours.
const HEAD_BUD = new THREE.Color(1, 1, 1);
const HEAD_OPEN = new THREE.Color(1, 1, 1);
const HEAD_OPEN_OLD = new THREE.Color(0.92, 0.82, 0.96);
// A faded head is washed out: the tint brightens the lilac (a tint may go above 1, up to just under 2) toward white-lilac.
const HEAD_FADED = new THREE.Color(1.15, 1.3, 1.1);
const HEAD_SEED = new THREE.Color(0.9, 0.78, 0.66);
const HEAD_WINTER = new THREE.Color(0.78, 0.74, 0.72);

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

const RAY_MORPH_VERSION = 'fistulosa-head-ray-morph-v1';

/**
 * Collapse ray vertices as a head buds or sheds its rays. Ray visibility is
 * packed into instance blue (two units per quantised step) and a head flag
 * into red; each channel's remainder modulo two is the real tint. One head
 * kind, one draw, through every phenological mixture. Copied from the
 * coneflower's ray morph (rule 7 forbids importing it); the attribute names
 * `magnusRay` and `magnusHead` are the shared contract.
 */
function installHeadMorph(material, { shadowPass = false } = {}) {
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
#endif`,
      );
  };
  material.customProgramCacheKey = () =>
    `${previousCacheKey()}|${RAY_MORPH_VERSION}|${shadowPass ? 'shadow' : 'surface'}`;
  material.needsUpdate = true;
  return setInstanceDeformation(material, MAGNUS_HEAD_DEFORMATION);
}

/**
 * Monarda fistulosa, wild bergamot.
 *
 * Herbaceous like Echinacea and Eutrochium: the crown persists and everything
 * above it is rebuilt each year. EZ-Tree's seeded axis grower authors the stem
 * centrelines; side branches are short straight runs. All are drawn as one
 * instanced four-sided tube kind (the stem is square). Leaves are ovate
 * cards in opposite pairs, each pair turned a quarter turn; stem leaves, low
 * green leaves and fallen litter share one pool. Each head is one instance of a
 * dome of tubular flowers, a round seed head and a ring of bracts.
 */
export class Monarda extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? FISTULOSA_PROFILE.cultivar;
    if (cultivar !== FISTULOSA_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('monarda/leaf', {}, createBergamotLeafTexture);
    super({
      profile: FISTULOSA_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Monarda',
      detailStrideSalt: 'monarda-fistulosa-detail',
      plantId: options.plantId ?? `monarda-fistulosa:${options.seed ?? 1783}`,
      seed: options.seed ?? 1783,
      maxYears: options.maxYears ?? FISTULOSA_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 195,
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
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createFistulosaModel({ seed: this.seed, maxYears: this.maxYears });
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
      name: 'Monarda_Fistulosa_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'monarda-fistulosa-leaves',
    });
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    this._protect('_headTexture');
    this._headTexture = sharedTexture('monarda/head-plate', {}, createBergamotHeadTexture);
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
          emissive: 0x7a6a94,
          emissiveIntensity: 0.6,
        }),
      ),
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
            name: 'Monarda_Head_Depth',
            side: THREE.DoubleSide,
            depthPacking: THREE.RGBADepthPacking,
          }),
          { shadowPass: true },
        ),
      ),
      headDistance: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDistanceMaterial({ name: 'Monarda_Head_Distance', side: THREE.DoubleSide }),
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
    }
    add('leaves', this.#model.basalLeaves.length);
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Monarda_HerbaceousStems',
      geometries: [this._stemGeometry(4, { openEnded: true }), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Monarda_ClaspingLeaves',
      geometry: this._sharedGeometry(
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
      name: 'Monarda_Capitula',
      geometries: HEAD_LADDER.map((rung, level) =>
        this._sharedGeometry(`monarda/head-${level}`, rung, createBergamotHeadGeometry),
      ),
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
    if (axis.cohort === 'dry') {
      return STEM_DRY.clone().lerp(STEM_WEATHERED, clamp01(axis.weathering * 0.8));
    }
    // Light green with a reddish tint, going purple-red from late summer and tan when dry.
    const reddish = (axis.kind === 'main' ? 0.15 : 0.08) + 0.45 * phenology.mildewProgress;
    return STEM_GREEN.clone().lerp(STEM_RED, clamp01(reddish)).lerp(STEM_DRY, clamp01(phenology.dryProgress * 0.9));
  }

  #leafColour(leaf, phenology) {
    if (leaf.litter) {
      // Last year's litter (still lying in spring) is old; this year's darkens through autumn.
      const old = leaf.autumnProgress >= 1 && phenology.dayOfYear < 200 ? 1 : clamp01(phenology.autumnProgress);
      return LEAF_LITTER_FRESH.clone().lerp(LEAF_LITTER_OLD, old * 0.85);
    }
    if (leaf.kind === 'basal') {
      return LEAF_LOW_GREEN.clone().lerp(LEAF_LOW_PURPLE, 0.35 * clamp01(phenology.autumnProgress * 2));
    }
    // A grey-white mildew cast over the grey-green, then yellow as the leaf goes, then brown in autumn.
    const colour = LEAF_GREEN.clone().lerp(LEAF_MILDEW, 0.75 * clamp01(leaf.mildew));
    colour.lerp(LEAF_YELLOW, clamp01(leaf.senescence));
    colour.lerp(LEAF_BROWN, clamp01((leaf.autumnProgress - 0.1) * 1.3));
    return colour;
  }

  #headColour(head) {
    switch (head.stage) {
      case 'bud':
        return HEAD_BUD.clone();
      case 'opening':
      case 'open':
        return HEAD_OPEN.clone().lerp(HEAD_OPEN_OLD, clamp01(head.maturity * 1.6));
      case 'faded':
        return HEAD_OPEN.clone().lerp(HEAD_FADED, clamp01(head.fade));
      case 'seed':
        return HEAD_SEED.clone();
      default:
        return HEAD_SEED.clone().lerp(HEAD_WINTER, head.weathering);
    }
  }

  #setAxis(axis, phenology) {
    // At the coarsest band only half the short side branches are drawn (the same
    // stable subset every time); their heads and leaves carry on.
    if (axis.kind === 'branch' && this._detail.leafStride >= 5 && this._organDetailScale(axis.id, 2, 1) <= 0) {
      return 0;
    }
    const segment = new THREE.Object3D();
    let written = 0;
    for (let index = 0; index < axis.points.length - 1; index += STEM_SECTION_STRIDE) {
      const endIndex = Math.min(index + STEM_SECTION_STRIDE, axis.points.length - 1);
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
    if (head.stage === 'seed' || head.stage === 'winter') colour.r += 2;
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
    let visibleFadedHeads = 0;
    let visibleSeedHeads = 0;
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
      visibleFadedHeads,
      visibleSeedHeads,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateFistulosaModel(this.#model, {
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
      type: 'Monarda',
      plantId: this._plantId,
      species: FISTULOSA_PROFILE.species,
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

export default Monarda;
