import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { createLeafCardGeometry } from '../../leaf-geometry.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  FLOWER_LADDER,
  createSiphiliticaFlowerGeometry,
  createSiphiliticaFlowerTexture,
  createSiphiliticaLeafTexture,
} from './siphilitica-geometry.js';
import { SIPHILITICA_PROFILE } from './siphilitica.js';
import { createSiphiliticaModel, evaluateSiphiliticaModel } from './siphilitica-model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'flowers']);
/** Spare leaf slots: last year's litter and this year's leaves overlap for a week or two in spring. */
const LEAF_POOL_HEADROOM = 1.9;
const FULL_NODES = 32;
const BALL_BUDS = 2;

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
/** Flowers thin by this stride at bands 1 and 2 (a share of them is drawn, larger); tip-ball buds never thin. */
const FLOWER_STRIDE_BY_LEAF_STRIDE = Object.freeze({ 1: 1, 3: 2, 5: 4 });

// Stems: light to medium green (#78a04e), a little deeper at the base, drying to straw (#c9b58a)
// and weathering to a duller straw. Instance colours multiply a white material.
const STEM_BASE = new THREE.Color(0x6b9345);
const STEM_GREEN = new THREE.Color(0x78a04e);
const STEM_DRY = new THREE.Color(0xc9b58a);
const STEM_WEATHERED = new THREE.Color(0xa8957a);

// Leaves: mid green (#6a9a47) with lighter veins in the plate, yellow-green when new and when dying
// (#b9c24d), brown only on litter.
const LEAF_GREEN = new THREE.Color(0x6a9a47);
const LEAF_UPPER = new THREE.Color(0x70a04a);
const LEAF_NEW = new THREE.Color(0xa9c25a);
const LEAF_YELLOW = new THREE.Color(0xb9c24d);
const LEAF_BROWN = new THREE.Color(0x8a7040);
// A winter rosette is plain, slightly deeper green, not blue-green.
const LEAF_WINTER = new THREE.Color(0x4f7f3c);
// Fallen leaves: tan-brown when fresh, darker as the year goes on.
const LEAF_LITTER_FRESH = new THREE.Color(0x8d7448);
const LEAF_LITTER_OLD = new THREE.Color(0x5e4a32);

// Flower tints multiply the vertex colours of the corolla and capsule only (the shader keeps the green
// calyx and bract, and the pale anther tube, off them). The red channel carries the capsule flag and the
// blue channel the corolla visibility above 2, so every tint stays below 2. A blue tint keeps the
// hue: red and green may rise or fall together, blue falls least.
const FLOWER_WHITE = new THREE.Color(1, 1, 1);
// The tip ball: bracts and calyx show green, its small closed corolla buds stay dark blue-violet.
const FLOWER_BALL = new THREE.Color(1, 1, 1);
// Fading takes the blue-violet (#6a62c8) to a dull violet-grey (#7a6d9c): red and green up, blue down.
const FLOWER_FADED = new THREE.Color(1.3, 1.22, 0.6);
// The capsule vertex colour sits between green and tan; these take it to #7f9f55, then #b8a07c, then a
// weathered tan.
const CAPSULE_GREEN = new THREE.Color(0.7, 1.12, 0.62);
const CAPSULE_RIPE = new THREE.Color(1.55, 1.1, 1.35);
const CAPSULE_WINTER = new THREE.Color(1.4, 1.02, 1.2);

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

const RAY_MORPH_VERSION = 'siphilitica-flower-ray-morph-v1';

/**
 * Collapse corolla vertices as a flower buds or fades, and show the capsule only
 * on a spent flower. Corolla visibility is packed into instance blue (two units
 * per quantised step) and a capsule flag into red; each channel's remainder
 * modulo two is the real tint. One flower kind, one draw, through every stage.
 * Copied from the coneflower's ray morph (rule 7 forbids importing it); the
 * attribute names `magnusRay` and `magnusHead` are the shared contract.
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
attribute vec3 magnusBudColor;
attribute float siphiliticaTip;${shadowPass ? '' : '\nvarying float vMagnusGlow;'}`,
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
  // A bud (not yet open, not a capsule) folds the corolla into a small closed
  // ovoid, and unfolds as the flower opens; a fading flower curls part way back.
  float magnusBudFold = (1.0 - magnusRayVisibility) * (1.0 - magnusHeadVisibility);
  transformed = mix(transformed, magnusBudPos, magnusBudFold * (1.0 - magnusHead));
#if ${shadowPass ? '0' : '1'}
  vec3 magnusBase = mix(color.rgb, magnusBudColor, magnusBudFold * (1.0 - magnusHead));
  // Blue-violet glow weight: buds dim it; a spent head (seed or winter, flagged by head visibility)
  // fades it with its rays to zero, leaving only its own colour.
  vMagnusGlow = mix(1.0 - 0.9 * magnusBudFold, magnusRayVisibility, magnusHeadVisibility);
  // The pale anther tube takes none of the glow and none of the tint, which would turn it grey or violet.
  vMagnusGlow *= 1.0 - siphiliticaTip;
  // The instance tint (without its packed flags) applies to the corolla and the capsule only: the green
  // calyx and bract stay green when a flower fades, and the anther tube stays near white.
  vec3 magnusTint = vec3(mod(magnusInstanceTint.r, 2.0), magnusInstanceTint.g, mod(magnusInstanceTint.b, 2.0));
  float magnusTintWeight = max(magnusRay, magnusHead) * (1.0 - siphiliticaTip);
  vColor.rgb = magnusBase * mix(vec3(1.0), magnusTint, magnusTintWeight);
#endif`,
      );
  };
  material.customProgramCacheKey = () =>
    `${previousCacheKey()}|${RAY_MORPH_VERSION}|${shadowPass ? 'shadow' : 'surface'}`;
  material.needsUpdate = true;
  return setInstanceDeformation(material, MAGNUS_HEAD_DEFORMATION);
}


/**
 * Lobelia siphilitica, great blue lobelia.
 *
 * Herbaceous like Echinacea and Eutrochium but with a rosette that stays green
 * through winter and is never removed: the taproot crown persists at ground
 * level, the rosette stays low through winter, and the flowering stems are
 * rebuilt each year. The spike machinery is copied from cardinal flower's
 * (rule 7 forbids importing it) with new flower parts, colours and calendar. EZ-Tree's seeded axis grower
 * authors the stem centrelines; side spikes are short curved branches. All are
 * drawn as one instanced round-tube kind. Leaves are lance cards in a spiral up
 * the stem; stem leaves, rosette leaves and fallen litter share one pool.
 *
 * The flower is the feature organ (a raceme, so no head): each flower is one
 * instance of one geometry carrying the open flower, its capsule and its bud,
 * and a spike is a column of them up the stem, opening bottom to top, with
 * capsules below and up to two green bracted bud instances forming the ball at
 * the tip, every flower over a leaf-like bract. Rung 0 is 65 triangles a flower;
 * the lobes, stripes, ribs and teeth are a texture (rule 9).
 */
export class LobeliaSiphilitica extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? SIPHILITICA_PROFILE.cultivar;
    if (cultivar !== SIPHILITICA_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('lobelia-siphilitica/leaf', {}, createSiphiliticaLeafTexture);
    super({
      profile: SIPHILITICA_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'LobeliaSiphilitica',
      detailStrideSalt: 'lobelia-siphilitica-detail',
      plantId: options.plantId ?? `lobelia-siphilitica:${options.seed ?? 1812}`,
      seed: options.seed ?? 1812,
      maxYears: options.maxYears ?? SIPHILITICA_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 3,
      dayOfYear: options.dayOfYear ?? 249,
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
    this.#model = createSiphiliticaModel({ seed: this.seed, maxYears: this.maxYears });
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
      name: 'Lobelia_Siphilitica_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'lobelia-siphilitica-leaves',
    });
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    this._protect('_flowerTexture');
    this._flowerTexture = sharedTexture('lobelia-siphilitica/flower-plate', {}, createSiphiliticaFlowerTexture);
    const flower = installHeadMorph(
      keepAuthoredNormalsOnBackFaces(
        this._material({
          color: 0xffffff,
          map: this._flowerTexture,
          alphaTest: 0.4,
          vertexColors: true,
          side: THREE.DoubleSide,
          roughness: 0.8,
          metalness: 0,
          // Seen from behind or in shade a flower must still read blue, never near black; the glow is a
          // faint blue-violet (cardinal flower's red-magenta one would pull the blue toward purple).
          emissive: 0x3a3a9a,
          emissiveIntensity: 0.18,
        }),
      ),
    );
    flower.alphaToCoverage = true;
    this._materials = {
      stem: this._material({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      flower,
      flowerDepth: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDepthMaterial({
            name: 'LobeliaSiphilitica_Flower_Depth',
            side: THREE.DoubleSide,
            depthPacking: THREE.RGBADepthPacking,
          }),
          { shadowPass: true },
        ),
      ),
      flowerDistance: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDistanceMaterial({ name: 'LobeliaSiphilitica_Flower_Distance', side: THREE.DoubleSide }),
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
      add('leaves', Math.ceil(FULL_NODES * LEAF_POOL_HEADROOM));
      for (const spike of shoot.spikes) add('flowers', spike.flowerCount + BALL_BUDS);
    }
    for (const rosette of this.#model.rosettes) add('leaves', rosette.leaves.length);
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'LobeliaSiphilitica_HerbaceousStems',
      geometries: [this._stemGeometry(5, { openEnded: true }), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'LobeliaSiphilitica_Leaves',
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
    this._addInstancedOrgan('flowers', {
      name: 'LobeliaSiphilitica_Flowers',
      geometries: FLOWER_LADDER.map((rung, level) =>
        this._sharedGeometry(`lobelia-siphilitica/flower-${level}`, rung, createSiphiliticaFlowerGeometry),
      ),
      material: this._materials.flower,
      group: this._flowerGroup,
      receivesShadow: false,
    });
    const flowers = this._instancePool.mesh('flowers');
    flowers.customDepthMaterial = this._materials.flowerDepth;
    flowers.customDistanceMaterial = this._materials.flowerDistance;
  }

  #identity(organId, kind) {
    let identity = this._runtime.identities.get(organId);
    if (!identity) {
      identity = this._renderIdentity(organId, kind);
      this._runtime.identities.set(organId, identity);
    }
    return identity;
  }

  #stemColour(axis, phenology, t) {
    if (axis.cohort === 'dry') {
      return STEM_DRY.clone().lerp(STEM_WEATHERED, clamp01(axis.weathering * 0.8));
    }
    // Green, a little deeper at the base, drying to straw from about 15 October.
    const base = axis.kind === 'main' ? STEM_BASE.clone().lerp(STEM_GREEN, clamp01(t * 2.4)) : STEM_GREEN.clone();
    return base.lerp(STEM_DRY, clamp01(phenology.dryProgress * 0.9));
  }

  #leafColour(leaf, phenology) {
    if (leaf.litter) {
      return LEAF_LITTER_FRESH.clone().lerp(LEAF_LITTER_OLD, clamp01(leaf.autumnProgress) * 0.85);
    }
    if (leaf.kind === 'basal') {
      const colour = LEAF_GREEN.clone().lerp(LEAF_NEW, clamp01(leaf.newGrowth) * 0.75);
      return colour.lerp(LEAF_WINTER, clamp01(leaf.winterForm));
    }
    // Mid green, a touch lighter on the upper leaves, yellow-green when new, then yellow-green
    // and brown as the leaf goes in autumn.
    const colour = LEAF_GREEN.clone().lerp(LEAF_UPPER, clamp01((leaf.fraction - 0.2) / 0.5));
    colour.lerp(LEAF_NEW, clamp01(leaf.newGrowth) * 0.8);
    colour.lerp(LEAF_YELLOW, clamp01(leaf.senescence));
    colour.lerp(LEAF_BROWN, clamp01((leaf.autumnProgress - 0.2) * 1.2));
    return colour;
  }

  #flowerColour(flower) {
    if (flower.ball) return FLOWER_BALL.clone();
    switch (flower.stage) {
      case 'bud':
      case 'opening':
      case 'open':
        return FLOWER_WHITE.clone();
      case 'faded':
        return FLOWER_WHITE.clone().lerp(FLOWER_FADED, clamp01(flower.fade * 1.4));
      default:
        return CAPSULE_GREEN.clone()
          .lerp(CAPSULE_RIPE, clamp01(flower.maturity))
          .lerp(CAPSULE_WINTER, clamp01(flower.weathering ?? 0));
    }
  }

  #setAxis(axis, phenology) {
    const segment = new THREE.Object3D();
    let written = 0;
    const last = axis.points.length - 1;
    for (let index = 0; index < last; index += STEM_SECTION_STRIDE) {
      const endIndex = Math.min(index + STEM_SECTION_STRIDE, last);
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
        this.#stemColour(axis, phenology, index / last),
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

  #setFlower(flower, detailScale) {
    const direction = vector(flower.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, vector(flower.tangent, UP));
    const size = flower.sizeScale * detailScale;
    const colour = this.#flowerColour(flower);
    // Two red units flag a capsule; two blue units per quantised step carry the corolla's
    // visibility. The shader restores the tint remainders.
    if (flower.stage === 'capsule') colour.r += 2;
    colour.b += Math.round(clamp01(flower.rayVisibility) * 255) * 2;
    this._writeInstance(
      'flowers',
      this.#identity(flower.id, 'flower'),
      new THREE.Matrix4().compose(vector(flower.position), quaternion, new THREE.Vector3(size, size, size)),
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
    let flowerInstances = 0;
    this._instancePool.suppress(this._detail.dropKinds);
    const flowerScale = this._detail.leafScale > 1 ? 1 + (this._detail.leafScale - 1) * 0.8 : 1;
    const flowerStride = FLOWER_STRIDE_BY_LEAF_STRIDE[this._detail.leafStride] ?? Math.max(1, Math.round(this._detail.leafStride / 2));

    for (const axis of snapshot.axes) {
      if (!axis.visible) continue;
      visibleAxes += 1;
      if (axis.kind === 'main') visibleStems += 1;
      stemSegments += this.#setAxis(axis, phenology);
    }
    for (const leaf of snapshot.leaves) {
      // The rosette is never thinned out of existence: a coarse band keeps every other leaf larger.
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale, phenology);
      visibleLeaves += 1;
      if (leaf.litter) visibleLitterLeaves += 1;
    }
    for (const flower of snapshot.flowers) {
      // The rescale is one number per band, balls included, so a coarse band is the fine band with
      // flowers culled and the survivors enlarged; the two tip-ball buds are never culled.
      const detailScale = this._organDetailScale(flower.id, flower.ball ? 1 : flowerStride, flowerScale);
      if (detailScale <= 0) continue;
      this.#setFlower(flower, detailScale);
      flowerInstances += 1;
    }
    this._instancePool.commitFrame();
    const s = snapshot.stats;
    this._renderStats = {
      visibleCanes: visibleStems,
      visibleShoots: visibleStems,
      visibleStems,
      visibleAxes,
      stemSegments,
      visibleLeaves,
      visibleLitterLeaves,
      visibleHeads: s.visibleHeads,
      visibleFlowers: s.visibleFlowers,
      visibleFlowerBuds: s.visibleFlowerBuds,
      visibleBuds: s.visibleBuds,
      visibleCapsules: s.visibleCapsules,
      visibleFadedFlowers: s.visibleFadedFlowers,
      visibleFadedHeads: s.visibleFadedHeads,
      visibleSeedHeads: s.visibleSeedHeads,
      flowerInstances,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateSiphiliticaModel(this.#model, {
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
      type: 'LobeliaSiphilitica',
      plantId: this._plantId,
      species: SIPHILITICA_PROFILE.species,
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

export default LobeliaSiphilitica;
