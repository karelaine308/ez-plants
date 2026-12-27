import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  createFalseSunflowerHeadGeometry,
  createFalseSunflowerLeafGeometry,
  createFalseSunflowerLeafTexture,
  RAY_HALF_WIDTH,
} from './geometry.js';
import { HELIANTHOIDES_PROFILE } from './helianthoides.js';
import { createHelianthoidesModel, evaluateHelianthoidesModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);
const COLOUR = HELIANTHOIDES_PROFILE.colour;
const HEAD = HELIANTHOIDES_PROFILE.head;

/**
 * The base colours under the lit rays and disk. The key and rim lights wash
 * pure `COLOUR.rayFresh` out to pale yellow, so the plate is deeper.
 */
const RAY_PLATE = 0xeba800;
const DISK_PLATE = 0xb86a10;
const headRung = (options) =>
  Object.freeze({ ...options, rayColour: RAY_PLATE, diskColour: DISK_PLATE });
const HEAD_LADDER = Object.freeze([
  headRung({ rays: 12, raySegments: 2, rayColumns: 3, radialSegments: 6, coneRings: 2, anthers: 7, florets: 3, bracts: 4 }),
  headRung({ rays: 12, raySegments: 1, rayColumns: 2, radialSegments: 6, coneRings: 2, anthers: 0, bracts: 4 }),
  headRung({ rays: 6, raySegments: 1, rayColumns: 2, radialSegments: 6, coneRings: 1, anthers: 0, bracts: 0, rayHalfWidth: RAY_HALF_WIDTH * 2 }),
]);

const DEFAULT_LOD_LEVELS = Object.freeze([
  Object.freeze({ distance: 0, detail: Object.freeze({ organLevel: 0 }) }),
  Object.freeze({
    distance: 6,
    hysteresis: 0.1,
    detail: Object.freeze({ leafStride: 2, leafScale: 1.3, organLevel: 1 }),
  }),
  Object.freeze({
    distance: 11,
    hysteresis: 0.12,
    detail: Object.freeze({ leafStride: 4, leafScale: 1.75, organLevel: 2 }),
  }),
]);

const colour = (hex) => new THREE.Color(hex);
const STEM_GREEN = colour(COLOUR.stem);
const STEM_PURPLE = colour(COLOUR.stemPurple);
const STEM_DRY = colour(COLOUR.stemDry);
const STEM_WEATHERED = colour(0x8a8072);
const LEAF_TOP = colour(COLOUR.leafTop);
const LEAF_SPRING = colour(COLOUR.leafSpring);
const LEAF_AUTUMN = colour(COLOUR.leafAutumn);
const LEAF_BROWN = colour(COLOUR.leafBrown);
const LEAF_DRY = colour(COLOUR.leafDry);
const RAY_TONES = Object.freeze({
  opening: colour(COLOUR.rayOpening),
  faded: colour(COLOUR.rayFaded),
  dry: colour(COLOUR.rayDry),
});

/**
 * Head tints multiply the vertex colours, whose disk is `COLOUR.disk`; each
 * channel stays below 2 because the ray-morph contract packs flags above that.
 */
function tintFor(hex) {
  const target = colour(hex);
  const base = colour(DISK_PLATE);
  const ratio = (a, b) => Math.min(1.9, a / Math.max(b, 1e-4));
  // The disk plate has almost no blue, so blue is left alone: a large ratio
  // there would only turn the green bracts blue.
  return new THREE.Color(ratio(target.r, base.r), ratio(target.g, base.g), Math.min(1, ratio(target.b, base.b)));
}
const TINT_BUD = tintFor(COLOUR.bud);
const TINT_OPEN = new THREE.Color(1, 1, 1);
const TINT_OLD = tintFor(COLOUR.diskOld);
const TINT_SEED = tintFor(COLOUR.seedHead);
const TINT_WINTER = tintFor(0x4a3a2e).multiply(new THREE.Color(1.4, 0.6, 0.15));

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

const RAY_MORPH_VERSION = 'heliopsis-head-ray-morph-v1';

/**
 * Collapse ray vertices while a head is not fully open. Ray visibility is
 * packed into instance blue (two units per quantised step) and a head flag
 * into red; each channel's remainder modulo two is the real tint. Copied from
 * the coneflower's ray morph (rule 7 forbids importing it); the attribute names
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
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float magnusRay;
attribute float magnusHead;`,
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
#if ${shadowPass ? '0' : '1'}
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

/** Paler underside: scale the back face toward the profile's underside colour. */
function paleUnderside(material) {
  const top = colour(COLOUR.leafTop);
  const under = colour(COLOUR.leafUnder);
  // Capped and near-neutral, so dry and brown leaves do not turn purple.
  const lift = Math.min(1.3, under.g / top.g);
  const ratio = [lift, lift * 0.97, lift * 0.93].map((v) => v.toFixed(3));
  const previousCompile = material.onBeforeCompile.bind(material);
  const previousCacheKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  if (!gl_FrontFacing) diffuseColor.rgb *= vec3(${ratio.join(', ')});`,
    );
  };
  material.customProgramCacheKey = () => `${previousCacheKey()}|heliopsis-underside-${ratio.join('-')}`;
  return material;
}

/**
 * Heliopsis helianthoides, false sunflower.
 *
 * Herbaceous: the crown persists and everything above it is rebuilt each year.
 * Three draws: stems (which also carry the few hanging or standing ray strips
 * of opening, fading and newly seeded heads), opposite toothed leaves, and one
 * instance per head.
 */
export class Heliopsis extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? HELIANTHOIDES_PROFILE.cultivar;
    if (cultivar !== HELIANTHOIDES_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('heliopsis/leaf', {}, createFalseSunflowerLeafTexture);
    super({
      profile: HELIANTHOIDES_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Heliopsis',
      detailStrideSalt: 'heliopsis-helianthoides-detail',
      plantId: options.plantId ?? `heliopsis:${options.seed ?? 1767}`,
      seed: options.seed ?? 1767,
      maxYears: options.maxYears ?? HELIANTHOIDES_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 208,
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.025, 0, 0.025),
        frequency: 0.4,
        scale: 0.6,
        ...options.leafWind,
      },
    });
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createHelianthoidesModel({ seed: this.seed, maxYears: this.maxYears });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: 'Heliopsis_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'heliopsis-leaves',
    });
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    const headShadow = (material) =>
      this._resources.trackMaterial(installHeadMorph(material, { shadowPass: true }));
    this._materials = {
      // Double sided for the flat ray strips and the coarse stem cards.
      stem: this._material({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }),
      leaf: paleUnderside(leaf.surface),
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      head: installHeadMorph(
        keepAuthoredNormalsOnBackFaces(
          this._material({
            color: 0xffffff,
            vertexColors: true,
            side: THREE.DoubleSide,
            roughness: 1,
            metalness: 0,
            // Tone mapping washes sunlit gold out to cream.
            toneMapped: false,
          }),
        ),
      ),
      headDepth: headShadow(
        new THREE.MeshDepthMaterial({
          name: 'Heliopsis_Head_Depth',
          side: THREE.DoubleSide,
          depthPacking: THREE.RGBADepthPacking,
        }),
      ),
      headDistance: headShadow(
        new THREE.MeshDistanceMaterial({ name: 'Heliopsis_Head_Distance', side: THREE.DoubleSide }),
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
      // Up to eight ray strips a head.
      add('stems', shoot.heads.length * 8);
      // Each leaf may be standing, and its fallen twin may lie under it.
      add('leaves', shoot.leaves.length * 2);
      add('heads', shoot.heads.length);
    }
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Heliopsis_HerbaceousStems',
      geometries: [this._stemGeometry(4, { openEnded: true }), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Heliopsis_Leaves',
      geometry: this._sharedGeometry('heliopsis/leaf-fold', {}, createFalseSunflowerLeafGeometry),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('heads', {
      name: 'Heliopsis_Capitula',
      geometries: HEAD_LADDER.map((rung, level) =>
        this._sharedGeometry(`heliopsis/head-${level}`, rung, createFalseSunflowerHeadGeometry),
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

  #stemColour(axis, index, phenology) {
    if (axis.cohort === 'dry') {
      return STEM_DRY.clone().lerp(STEM_WEATHERED, clamp01(axis.weathering * 0.8));
    }
    const base = STEM_GREEN.clone();
    // A little purple low down on the main stem.
    if (axis.kind === 'main' && index < 2) base.lerp(STEM_PURPLE, 0.6 - 0.25 * index);
    return base.lerp(STEM_DRY, clamp01(phenology.dryProgress * 0.9));
  }

  #leafColour(leaf) {
    if (leaf.clinging) return LEAF_BROWN.clone().multiplyScalar(1.35);
    if (leaf.litter) return LEAF_BROWN.clone().lerp(LEAF_DRY, 0.25).multiplyScalar(0.75);
    const out = LEAF_TOP.clone().lerp(LEAF_SPRING, leaf.youngness);
    out.lerp(LEAF_AUTUMN, clamp01(leaf.autumnProgress * 1.8));
    out.lerp(LEAF_BROWN, clamp01((leaf.autumnProgress - 0.55) * 2.2));
    return out;
  }

  #headColour(head) {
    switch (head.stage) {
      case 'bud':
        return TINT_BUD.clone();
      case 'opening':
        return TINT_BUD.clone().lerp(TINT_OPEN, head.openProgress);
      case 'open':
        return TINT_OPEN.clone().lerp(TINT_OLD, clamp01((head.maturity - 0.7) * 1.2));
      case 'fading':
        return TINT_OPEN.clone().lerp(TINT_OLD, 0.4 + 0.6 * head.coneRise * 2);
      case 'seed':
        return TINT_OLD.clone().lerp(TINT_SEED, clamp01((head.coneRise - 0.5) * 2));
      default:
        return TINT_SEED.clone().lerp(TINT_WINTER, head.weathering);
    }
  }

  #setAxis(axis, phenology) {
    const segment = new THREE.Object3D();
    let written = 0;
    for (let index = 0; index < axis.points.length - 1; index += 1) {
      const start = vector(axis.points[index]);
      const end = vector(axis.points[index + 1]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      const radius = Math.max(0.0006, axis.radii[index] * axis.radiusScale);
      composeSegmentMatrix(segment, start, end, radius);
      this._writeInstance(
        'stems',
        this.#identity(`${axis.id}:segment:${index}`, 'stem-segment'),
        segment.matrix,
        this.#stemColour(axis, index, phenology),
      );
      written += 1;
    }
    return written;
  }

  #setLeaf(leaf, detailScale) {
    const direction = vector(leaf.direction, UP).normalize();
    const normal = vector(leaf.normal, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, normal);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, leaf.roll));
    const width = leaf.widthM * detailScale;
    this._writeInstance(
      'leaves',
      this.#identity(leaf.id, 'leaf'),
      new THREE.Matrix4().compose(
        vector(leaf.position),
        quaternion,
        // Fallen leaves lie flat; curled ones fold harder.
        new THREE.Vector3(width, leaf.lengthM * detailScale, leaf.litter ? width * 0.1 : width * (leaf.clinging ? 2 : 1)),
      ),
      this.#leafColour(leaf),
    );
  }

  /** Flat ray strips for the stages whose rays do not lie in the head's plate. */
  #setRayStrips(head) {
    const { tone, count, elevation, length } = head.rays;
    const size = head.headScale * head.visualScale;
    const axis = vector(head.direction, UP).normalize();
    const frame = makeBasisQuaternion(axis, new THREE.Vector3(0, 0, 1));
    const centre = vector(head.position).addScaledVector(axis, 0.002);
    for (let index = 0; index < count; index += 1) {
      const angle = head.spin + (index / count) * Math.PI * 2;
      const radial = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).applyQuaternion(frame);
      const direction = radial.clone().multiplyScalar(Math.cos(elevation)).addScaledVector(axis, Math.sin(elevation)).normalize();
      const face = axis.clone().multiplyScalar(Math.cos(elevation)).addScaledVector(radial, -Math.sin(elevation));
      const matrix = new THREE.Matrix4().compose(
        centre.clone().addScaledVector(radial, HEAD.diskRadiusM * 0.85 * size),
        makeBasisQuaternion(direction, face),
        new THREE.Vector3(HEAD.rayWidthM * 0.5 * size, HEAD.rayLengthM * length * size, 0.0005),
      );
      this._writeInstance('stems', this.#identity(`${head.id}:ray:${index}`, 'ray-strip'), matrix, RAY_TONES[tone]);
    }
  }

  #setHead(head, detailScale) {
    const direction = vector(head.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, new THREE.Vector3(0, 0, 1));
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, head.spin));
    const size = head.visualScale * head.headScale * detailScale;
    const tint = this.#headColour(head);
    // Two red units flag the head; two blue units per quantised step carry ray
    // visibility. The shader restores the seasonal remainders.
    tint.r += 2;
    tint.b += Math.round(clamp01(head.rayVisibility) * 255) * 2;
    // The disk rises and narrows as it ripens into the seed knob.
    const winter = head.stage === 'winter';
    const narrow = winter ? 1.4 : 1 - 0.1 * head.coneRise;
    const tall = winter ? 2.5 : 1 + 0.7 * head.coneRise;
    this._writeInstance(
      'heads',
      this.#identity(head.id, 'flower-head'),
      new THREE.Matrix4().compose(
        vector(head.position),
        quaternion,
        new THREE.Vector3(size * narrow, size * tall, size * narrow),
      ),
      tint,
    );
  }

  _applySnapshot(snapshot) {
    this._instancePool.beginFrame();
    const phenology = snapshot.phenology;
    const stats = {
      visibleStems: 0,
      visibleAxes: 0,
      stemSegments: 0,
      visibleLeaves: 0,
      visibleHeads: 0,
      visibleFlowers: 0,
      visibleFlowerBuds: 0,
      visibleFadedHeads: 0,
      visibleSeedHeads: 0,
    };
    this._instancePool.suppress(this._detail.dropKinds);

    for (const axis of snapshot.axes) {
      stats.visibleAxes += 1;
      if (axis.kind === 'main') stats.visibleStems += 1;
      stats.stemSegments += this.#setAxis(axis, phenology);
    }
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale);
      stats.visibleLeaves += 1;
    }
    // Every head survives every band: it is the plant's signature.
    for (const head of snapshot.heads) {
      this.#setHead(head, 1);
      if (head.rays) this.#setRayStrips(head);
      stats.visibleHeads += 1;
      if (head.stage === 'bud') stats.visibleFlowerBuds += 1;
      else if (head.stage === 'open' || head.stage === 'opening') stats.visibleFlowers += 1;
      else if (head.stage === 'fading') stats.visibleFadedHeads += 1;
      else stats.visibleSeedHeads += 1;
    }
    this._instancePool.commitFrame();
    this._renderStats = {
      ...stats,
      visibleCanes: stats.visibleStems,
      visibleShoots: stats.visibleStems,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateHelianthoidesModel(this.#model, {
      ageYears: this.ageYears,
      dayOfYear: this.dayOfYear,
      events: this._events,
      seasonProfile: this.seasonProfile,
      offsetDays: this.offsetDays,
    });
  }

  /** Close views of one open head near the top of the clump, for review. */
  reviewFocus(name) {
    const heads = this._snapshot?.heads ?? [];
    const open = heads.filter((h) => h.stage === 'open');
    const head = (open.length ? open : heads).reduce(
      (best, h) => (!best || h.position.y > best.position.y ? h : best), null);
    if (!head || (name !== 'head-top' && name !== 'head-side')) return null;
    return {
      target: [head.position.x, head.position.y, head.position.z],
      offset: name === 'head-top' ? [0.02, 1, 0.12] : [1, 0.12, 0.3],
      distance: 0.22,
    };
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
      type: 'Heliopsis',
      plantId: this._plantId,
      species: HELIANTHOIDES_PROFILE.species,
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

export default Heliopsis;
