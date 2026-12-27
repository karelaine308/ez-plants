import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  CLUSTER_ALPHA_TEST,
  CLUSTER_RUNGS,
  createClusterGeometry,
  createClusterBallTexture,
  createClusterFlowerTexture,
  createNeedleLeafTexture,
  createNeedleTriangleGeometry,
} from './geometry.js';
import { createTenuifoliumModel, evaluateTenuifoliumModel, LITTER_SHARE } from './model.js';
import { TENUIFOLIUM_PROFILE } from './tenuifolium.js';

const UP = new THREE.Vector3(0, 1, 0);
/**
 * The leaf card (one sprig) over the model's leaf length: wide and long enough that the
 * painted leaves come out 0.5 to 0.9 of that length and about 3 mm wide.
 */
const SPRIG_SPAN = 1.5;
const SPRIG_LENGTH = 1.4;
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);

const DEFAULT_LOD_LEVELS = Object.freeze([
  Object.freeze({ distance: 0, detail: Object.freeze({ organLevel: 0 }) }),
  Object.freeze({
    distance: 4,
    hysteresis: 0.1,
    detail: Object.freeze({ leafStride: 3, leafScale: 1.4, organLevel: 1 }),
  }),
  Object.freeze({
    distance: 8,
    hysteresis: 0.12,
    detail: Object.freeze({ leafStride: 4, leafScale: 1.9, organLevel: 2 }),
  }),
]);

// Colours are instance tints multiplied over neutral plates, so they sit a
// little brighter than the target appearance. All are eyeballed estimates.
const STEM_GREEN = new THREE.Color(0x88a44c);
const STEM_RED = new THREE.Color(0x7a3f38);
const STEM_DRY = new THREE.Color(0x4a3a30);
const STEM_WEATHERED = new THREE.Color(0x5a4d44);

const LEAF_GREEN = new THREE.Color(0x92ab55);
const LEAF_SEEDLING = new THREE.Color(0x9fb094);
const LEAF_BASAL = new THREE.Color(0x7fa552);
/** A young seedling's leaf after the gray-green start: lighter and fresher than the adult olive. */
const LEAF_FRESH = new THREE.Color(0xa9d062);
const STEM_FRESH = new THREE.Color(0xb4cf74);
const LEAF_OLIVE = new THREE.Color(0x9a9a48);
const LEAF_GOLD = new THREE.Color(0xc9ad48);
const LEAF_LITTER = new THREE.Color(0xa38a52);

/**
 * Stage tints multiplied over the gray-green ball plate (linear). Open is the
 * plate itself; after the flowers the ball goes pale to yellow-green; seed balls
 * are dark gray to blue-gray, then gray, dark gray in winter (the tints offset the plate's green).
 */
const HEAD_BUD = [1.02, 1.06, 0.98];
const HEAD_OPEN = [1, 1, 1];
const HEAD_YELLOW_GREEN = [1.12, 1.1, 0.55];
const HEAD_SEED_DARK = [0.22, 0.18, 0.35];
const HEAD_SEED_BROWN = [0.21, 0.155, 0.25];
const HEAD_WINTER = [0.16, 0.124, 0.21];

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const CLUSTER_MORPH_VERSION = 'pycnanthemum-cluster-flowers-v2';

/**
 * The cluster's flowers live in their own plate. The instance colour carries
 * the stage tint in each channel's remainder modulo two and, in the red
 * channel's quotient, how many of the flowers are open (0 to 255): a flower
 * shows while the cluster's openness is above that flower's own rank, so they
 * open and fall one by one. Flowers are drawn near white with purple dots and
 * anthers and ignore the stage tint, so a small pale part is never darkened or
 * greened. One head kind, one draw, through every stage.
 */
function installClusterMorph(material, flowerTexture) {
  const previousCompile = material.onBeforeCompile.bind(material);
  const previousCacheKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    shader.uniforms.uPycFlowers = { value: flowerTexture };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vPycOpen;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 pycTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 pycTint = getColorTexture().rgb;
#else
  vec3 pycTint = vec3(1.0, 1.0, 1.0);
#endif
  vPycOpen = clamp(floor(pycTint.r * 0.5) / 255.0, 0.0, 1.0);
  vColor.rgb = color.rgb * vec3(mod(pycTint.r, 2.0), mod(pycTint.g, 2.0), mod(pycTint.b, 2.0));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uPycFlowers;\nvarying float vPycOpen;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
#ifdef USE_MAP
  vec4 pycF = texture2D(uPycFlowers, vMapUv);
  // Up close, resharpen the magnified edge to about one screen pixel. Far away, use the mip's
  // coverage as the blend share, so the white averages in and does not drop out.
  float pycWidth = max(fwidth(pycF.a), 1e-4);
  float pycEdge = clamp((pycF.a - 0.5) / pycWidth + 0.5, 0.0, 1.0);
  float pycShow = mix(pycEdge, pycF.a, smoothstep(0.25, 0.6, pycWidth)) * step(pycF.r + 0.002, vPycOpen);
  vec3 pycPetal = vec3(0.92, 0.89, 0.91) * pycF.b;
  vec3 pycPurple = vec3(0.36, 0.07, 0.28);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(pycPetal, pycPurple, pycF.g), pycShow);
  diffuseColor.a = max(diffuseColor.a, pycShow);
  // Drop cards seen nearly edge-on: they drew as thin pale crosses over the heads.
  vec3 pycFace = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
  diffuseColor.a *= smoothstep(0.1, 0.24, abs(dot(pycFace, normalize(vViewPosition))));
#endif`,
      );
  };
  material.customProgramCacheKey = () => `${previousCacheKey()}|${CLUSTER_MORPH_VERSION}`;
  material.needsUpdate = true;
  return material;
}

/**
 * Pycnanthemum tenuifolium, slender mountain mint.
 *
 * Herbaceous: the crown persists and everything above it is rebuilt each year.
 * Stems and the short cluster branches are one instanced tube kind (a card at
 * coarse bands); leaves are cards of narrow leaves in pairs; each flat-topped cluster is one
 * instance of a small card-built dome whose gray-green balls, forks and white
 * flowers are painted in two generated plates.
 */
export class Pycnanthemum extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? TENUIFOLIUM_PROFILE.cultivar;
    if (cultivar !== TENUIFOLIUM_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('pycnanthemum/needle-leaf', {}, createNeedleLeafTexture);

    super({
      profile: TENUIFOLIUM_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Pycnanthemum',
      detailStrideSalt: 'pycnanthemum-tenuifolium-detail',
      plantId: options.plantId ?? `pycnanthemum-tenuifolium:${options.seed ?? 1827}`,
      seed: options.seed ?? 1827,
      maxYears: options.maxYears ?? TENUIFOLIUM_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 200,
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.04, 0, 0.04),
        frequency: 0.45,
        scale: 0.6,
        ...options.leafWind,
      },
    });

    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createTenuifoliumModel({ seed: this.seed, maxYears: this.maxYears });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; herbaceous stems are the
    // `stems` instance kind, so the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: 'Pycnanthemum_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'pycnanthemum-leaves',
    });
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);

    this._protect('_ballTexture');
    this._protect('_flowerTexture');
    this._ballTexture = sharedTexture('pycnanthemum/cluster-balls', {}, createClusterBallTexture);
    this._flowerTexture = sharedTexture('pycnanthemum/cluster-flowers', {}, createClusterFlowerTexture);

    const head = installClusterMorph(
      keepAuthoredNormalsOnBackFaces(
        this._material({
          color: 0xffffff,
          map: this._ballTexture,
          vertexColors: true,
          alphaTest: CLUSTER_ALPHA_TEST,
          side: THREE.DoubleSide,
          roughness: 0.9,
          metalness: 0,
          // Seen from behind a pale head must not go near black; kept small so it does not grey the flowers.
          emissive: 0x202020,
          emissiveIntensity: 0.5,
        }),
      ),
      this._flowerTexture,
    );
    head.alphaToCoverage = true;

    this._materials = {
      stem: this._material({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x181410 }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      head,
      headDepth: this._resources.trackMaterial(
        new THREE.MeshDepthMaterial({
          name: 'Pycnanthemum_Cluster_Depth',
          map: this._ballTexture,
          alphaTest: CLUSTER_ALPHA_TEST,
          side: THREE.DoubleSide,
          depthPacking: THREE.RGBADepthPacking,
        }),
      ),
      headDistance: this._resources.trackMaterial(
        new THREE.MeshDistanceMaterial({
          name: 'Pycnanthemum_Cluster_Distance',
          map: this._ballTexture,
          alphaTest: CLUSTER_ALPHA_TEST,
          side: THREE.DoubleSide,
        }),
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
      for (const axis of shoot.axes) add('stems', axis.kind === 'main' ? axis.points.length - 1 : axis.offsets.length - 1);
      // Leaves, plus room for last year's litter drawn beside this year's growth at emergence.
      add('leaves', shoot.leaves.length + Math.ceil(shoot.leaves.filter((leaf) => leaf.kind === 'stem').length * LITTER_SHARE) + 24);
      add('heads', shoot.heads.length);
    }
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Pycnanthemum_HerbaceousStems',
      geometries: [this._stemGeometry(3, { openEnded: true }), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Pycnanthemum_NeedleLeaves',
      geometry: this._sharedGeometry('pycnanthemum/needle-triangle', {}, createNeedleTriangleGeometry),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;

    this._addInstancedOrgan('heads', {
      name: 'Pycnanthemum_Clusters',
      geometries: CLUSTER_RUNGS.map((rung, level) =>
        this._sharedGeometry(`pycnanthemum/cluster-${level}`, rung, createClusterGeometry),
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

  #stemColour(axis) {
    if (axis.cohort === 'dry') {
      return STEM_DRY.clone().lerp(STEM_WEATHERED, clamp01(axis.weathering));
    }
    const colour = STEM_GREEN.clone().lerp(STEM_RED, clamp01(axis.youth * 0.85));
    // A first-year plug's stems are lighter so they show against the lawn.
    return axis.seedling ? colour.lerp(STEM_FRESH, 0.45) : colour;
  }

  #leafColour(leaf) {
    if (leaf.fallen) {
      return LEAF_LITTER.clone().multiplyScalar(0.8 + 0.3 * Math.abs((leaf.roll * 7.3) % 1));
    }
    if (leaf.kind === 'basal') {
      if (!leaf.seedling) return LEAF_BASAL.clone();
      const colour = LEAF_SEEDLING.clone().lerp(LEAF_FRESH, clamp01(0.35 + 0.65 * (1 - leaf.newness)));
      return colour.lerp(LEAF_OLIVE, clamp01(leaf.autumnProgress * 1.5));
    }
    const colour = leaf.seedling
      ? LEAF_SEEDLING.clone().lerp(LEAF_FRESH, clamp01(0.35 + 0.65 * (1 - leaf.newness)))
      : LEAF_GREEN.clone().multiplyScalar(leaf.kind === 'axillary' ? 1.04 : 1);
    colour.lerp(LEAF_OLIVE, clamp01(leaf.autumnProgress * 2.2));
    colour.lerp(LEAF_GOLD, clamp01((leaf.autumnProgress - 0.3) * 1.8));
    return colour;
  }

  /** Instance colour for a cluster: stage tint plus the packed open-flower share. */
  #headColour(head) {
    let tint;
    if (head.stage === 'bud') tint = mix3(HEAD_BUD, HEAD_OPEN, 0.5 * head.budProgress);
    else if (head.stage === 'opening' || head.stage === 'open') tint = HEAD_OPEN;
    else {
      tint = mix3(HEAD_OPEN, HEAD_YELLOW_GREEN, clamp01(head.greenProgress * 1.2));
      tint = mix3(tint, HEAD_SEED_DARK, head.darkProgress);
      tint = mix3(tint, HEAD_SEED_BROWN, clamp01(head.weathering * 1.5));
      tint = mix3(tint, HEAD_WINTER, clamp01((head.weathering - 0.4) * 1.2) * 0.8);
    }
    return new THREE.Color(
      tint[0] + 2 * Math.round(clamp01(head.openness) * 255),
      tint[1],
      tint[2],
    );
  }

  #setAxis(axis) {
    const segment = new THREE.Object3D();
    let written = 0;
    for (let index = 0; index < axis.points.length - 1; index += 1) {
      const start = vector(axis.points[index]);
      const end = vector(axis.points[index + 1]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      const sourceRadius = axis.radii[Math.min(index, axis.radii.length - 1)];
      const radius = Math.max(0.0005, sourceRadius * axis.radiusScale * (axis.seedling ? 1.7 : 1));
      composeSegmentMatrix(segment, start, end, radius);
      this._writeInstance(
        'stems',
        this.#identity(`${axis.id}:segment:${index}`, 'stem-segment'),
        segment.matrix,
        this.#stemColour(axis),
      );
      written += 1;
    }
    return written;
  }

  #setLeaf(leaf, detailScale) {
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
        // One instance is a sprig of narrow leaves.
        new THREE.Vector3(leaf.lengthM * SPRIG_SPAN * detailScale, leaf.lengthM * SPRIG_LENGTH * detailScale, leaf.lengthM * SPRIG_SPAN * detailScale),
      ),
      this.#leafColour(leaf),
    );
  }

  #setHead(head) {
    const direction = vector(head.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, UP);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, head.spin));
    const d = head.diameterM;
    this._writeInstance(
      'heads',
      this.#identity(head.id, 'flower-head'),
      new THREE.Matrix4().compose(vector(head.position), quaternion, new THREE.Vector3(d, d, d)),
      this.#headColour(head),
    );
  }

  _applySnapshot(snapshot) {
    this._instancePool.beginFrame();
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
      stemSegments += this.#setAxis(axis);
    }
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale);
      visibleLeaves += 1;
      if (leaf.fallen) visibleLitterLeaves += 1;
    }
    // Every cluster survives every band: it is the plant's signature.
    for (const head of snapshot.heads) {
      this.#setHead(head);
      visibleHeads += 1;
      if (head.stage === 'bud') visibleFlowerBuds += 1;
      else if (head.openness > 0.5) visibleFlowers += 1;
      if (head.stage === 'fading' || head.stage === 'pale') visibleFadedHeads += 1;
      else if (head.stage === 'seed' || head.stage === 'winter') visibleSeedHeads += 1;
    }

    this._instancePool.commitFrame();
    this._renderStats = {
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
    return evaluateTenuifoliumModel(this.#model, {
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

  /**
   * A close view aimed at one flower cluster: the most open one standing high
   * and toward the outside of the clump, or any cluster if none is open. Returns
   * a world-space `target`, a unit `offset` from the target to the eye and a
   * `distance` in metres; null if the plant has no cluster at this age and day.
   */
  reviewFocus(kind = 'head') {
    const heads = this._snapshot.heads;
    if (heads.length === 0) return null;
    let best = null;
    let bestScore = -Infinity;
    for (const head of heads) {
      if (head.lateral) continue;
      const radius = Math.hypot(head.position.x, head.position.z);
      // Prefer an open, full-size, high cluster at the outside of the clump, so little stands behind it.
      const score = 2 * clamp01(head.openness) + 0.5 * head.position.y + 4 * Math.min(radius, 0.32) - 20 * Math.abs(head.diameterM - 0.082);
      if (score > bestScore) {
        bestScore = score;
        best = head;
      }
    }
    best ??= heads[0];
    const facing = vector(best.direction, UP).normalize();
    const target = vector(best.position).addScaledVector(facing, best.diameterM * 0.28);
    const outward = new THREE.Vector3(best.position.x, 0, best.position.z);
    if (outward.lengthSq() < 1e-8) outward.set(1, 0, 0);
    outward.normalize();
    let offset;
    if (kind === 'head-top') offset = facing.clone().addScaledVector(outward, 0.06).normalize();
    else if (kind === 'head-side') offset = outward.clone().addScaledVector(facing, 0.14).normalize();
    else offset = facing.clone().multiplyScalar(0.8).addScaledVector(outward, 0.55).normalize();
    return { target: target.toArray(), offset: offset.toArray(), distance: 0.16, near: 0.006, headId: best.id };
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
      crown: this._snapshot.crown,
      dimensions: this._snapshot.dimensions,
      phenology: this._snapshot.phenology,
      careHints: this._snapshot.careHints,
    };
  }

  serialize() {
    return {
      schemaVersion: 1,
      type: 'Pycnanthemum',
      plantId: this._plantId,
      species: TENUIFOLIUM_PROFILE.species,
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

export default Pycnanthemum;
