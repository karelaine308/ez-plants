import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  createPoppyHeadGeometry,
  createPoppyLeafGeometry,
  createPoppyLeafPlate,
  CRUMPLE,
  LEAF_VARIANTS,
  leafMatrix,
  PART,
} from './geometry.js';
import { DIPHYLLUM_PROFILE } from './diphyllum.js';
import { createDiphyllumModel, evaluateDiphyllumModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);

const LEAF_LADDER = Object.freeze([
  Object.freeze({ rows: [0, 0.2, 0.42, 0.62, 0.81, 1] }),
  Object.freeze({ rows: [0, 0.42, 0.72, 1] }),
  Object.freeze({ rows: [0, 0.55, 1] }),
]);

const DEFAULT_LOD_LEVELS = Object.freeze([
  Object.freeze({ distance: 0, detail: Object.freeze({ organLevel: 0 }) }),
  Object.freeze({ distance: 6, hysteresis: 0.1, detail: Object.freeze({ leafStride: 2, leafScale: 1.14, organLevel: 1 }) }),
  Object.freeze({ distance: 11, hysteresis: 0.12, detail: Object.freeze({ leafStride: 3, leafScale: 1.27, organLevel: 2 }) }),
]);

/** A tube whose top radius is a share of its base, for one stem segment. */
function createStemSegment({ sides }) {
  const geometry = new THREE.CylinderGeometry(0.9, 1, 1, sides, 1, true);
  geometry.translate(0, 0.5, 0);
  return geometry;
}

// Leaf stalks are darker than the flower stems, so they sink into the mound.
const PETIOLE_GREEN = new THREE.Color(0x63992f);
const STEM_GREEN = new THREE.Color(0xc2de6c);
const STEM_BASE = new THREE.Color(0xaac860);
const STEM_YELLOW = new THREE.Color(0xc2b468);

// The plate is painted at about 0.84 grey (in sRGB), so leaf colours are lifted to render at the estimated hex.
const LEAF_BOOST = 1;
const LEAF_GREEN = new THREE.Color(0x358a2a);
const LEAF_NEW = new THREE.Color(0x52a22e);
const LEAF_YELLOW = new THREE.Color(0xc9bd3f);
const LEAF_BROWN = new THREE.Color(0xa8905a);
const LEAF_WINTER = new THREE.Color(0x39792e);
const LEAF_LITTER_DARK = new THREE.Color(0x6e5434);
const LEAF_LITTER_LIGHT = new THREE.Color(0xbb9a66);

const HEAD_PLAIN = new THREE.Color(1, 1, 1);
/** A ripening pod turns from blue-green toward tan (these multiply the pod's vertex colour). */
const POD_RIPE = new THREE.Color(1.25, 1.0, 0.7);
const STAGE_CODE = Object.freeze({ open: PART.flower, faded: PART.flower, bud: PART.bud, pod: PART.pod, split: PART.split });

const LEAF_VERSION = 'stylophorum-leaf-v5';
/** A stem leaf (two red units) reads the right cell of the plate; the underside of every leaf is pale silvery. */
function installLeafVariants(material) {
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `#include <color_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 poppyTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 poppyTint = getColorTexture().rgb;
#else
  vec3 poppyTint = vec3(1.0);
#endif
#ifdef USE_MAP
  vMapUv.x += mod(floor(poppyTint.r * 0.5), ${LEAF_VARIANTS}.0) / ${LEAF_VARIANTS}.0;
#endif
#if defined(USE_INSTANCING_COLOR) || defined(USE_INSTANCING_COLOR_INDIRECT)
  vColor.r *= mod(poppyTint.r, 2.0) / max(poppyTint.r, 0.000001);
#endif`,
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
#if defined(USE_INSTANCING_COLOR) || defined(USE_INSTANCING_COLOR_INDIRECT)
  if (poppyTint.r >= ${LEAF_VARIANTS * 2}.0) {
    transformed.z += ${CRUMPLE.ripple} * sin(position.y * ${CRUMPLE.rippleY}.0 + position.x * ${CRUMPLE.rippleX}.0) + ${CRUMPLE.edge} * position.x * position.x;
    transformed.x *= 1.0 - ${CRUMPLE.pinch} * abs(sin(position.y * ${CRUMPLE.pinchY}.0));
  }
#endif`,
    );
    // Underside #a9bba0 (linear 0.40, 0.50, 0.35), shaded a little by the upper colour's brightness.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  if (!gl_FrontFacing) {
    vec3 poppyUnder = vec3(0.40, 0.50, 0.35) * (0.45 + diffuseColor.g * 1.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, poppyUnder, 0.08);
  }`,
    );
  };
  material.customProgramCacheKey = () => `${key()}|${LEAF_VERSION}`;
  material.needsUpdate = true;
  return material;
}

const HEAD_VERSION = 'stylophorum-head-stages-v3';
/**
 * One head geometry holds the flower, bud, pod and split pod. The stage is
 * packed into instance red (two units a code) and how far the petals are open
 * into blue; each remainder modulo two is the real tint. Vertices of other
 * stages collapse to the stalk tip.
 */
function installHeadStages(material, { shadowPass = false } = {}) {
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    if (shadowPass) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <batching_pars_vertex>',
        '#include <batching_pars_vertex>\n#include <color_pars_vertex>',
      );
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n#include <color_pars_fragment>');
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float poppyPart;\nattribute vec3 poppyClosed;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 poppyInstance = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 poppyInstance = getColorTexture().rgb;
#else
  vec3 poppyInstance = vec3(1.0, 1.0, 511.0);
#endif
  float poppyStage = floor(poppyInstance.r * 0.5);
  float poppyOpen = clamp(floor(poppyInstance.b * 0.5) / 255.0, 0.0, 1.0);
  if (poppyPart < 0.5) transformed = mix(poppyClosed, transformed, poppyOpen);
  transformed *= 1.0 - step(0.5, abs(poppyStage - poppyPart));
#if ${shadowPass ? '0' : '1'}
  // A fading flower turns a paler yellow (#f2dc7a) as its petals hang.
  if (poppyPart < 0.5) vColor.rgb = mix(vColor.rgb, vec3(0.89, 0.72, 0.19), clamp((1.0 - poppyOpen) * 1.6, 0.0, 0.75));
  vColor.r *= mod(poppyInstance.r, 2.0) / max(poppyInstance.r, 0.000001);
  vColor.b *= mod(poppyInstance.b, 2.0) / max(poppyInstance.b, 0.000001);
#endif`,
      );
  };
  material.customProgramCacheKey = () => `${key()}|${HEAD_VERSION}|${shadowPass ? 'shadow' : 'surface'}`;
  material.needsUpdate = true;
  return material;
}

/**
 * Stylophorum diphyllum, celandine poppy. One crown: a mound of deeply lobed
 * basal leaves, hairy flower stems with one opposite leaf pair, and four-petal
 * yellow flowers, fuzzy buds and hanging pods. Three instanced kinds: stems
 * (flower stems and flower stalks), leaves (basal, stem and litter) and heads.
 */
export class Stylophorum extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? DIPHYLLUM_PROFILE.cultivar;
    if (cultivar !== DIPHYLLUM_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('stylophorum/leaf-plate', {}, createPoppyLeafPlate);
    super({
      profile: DIPHYLLUM_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Stylophorum',
      detailStrideSalt: 'stylophorum-diphyllum-detail',
      plantId: options.plantId ?? `stylophorum:${options.seed ?? 1836}`,
      seed: options.seed ?? 1836,
      maxYears: options.maxYears ?? DIPHYLLUM_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 110,
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.02, 0, 0.02),
        frequency: 0.36,
        scale: 0.5,
        ...options.leafWind,
      },
    });
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createDiphyllumModel({ seed: this.seed, maxYears: this.maxYears });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; stems are instances, so the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: 'Stylophorum_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      // Lower than the default so deeply cut leaves do not thin away at a distance.
      alphaTest: Math.min(this._assets.leaf.alphaTest, 0.35),
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'stylophorum-leaves',
    });
    leaf.surface.roughness = 0.85;
    // Filmic tone mapping greys the fresh green; leaves and stems are lit straight.
    leaf.surface.toneMapped = false;
    installLeafVariants(leaf.surface);
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    const head = installHeadStages(
      keepAuthoredNormalsOnBackFaces(
        this._material({
          color: 0xffffff,
          vertexColors: true,
          side: THREE.DoubleSide,
          roughness: 0.75,
          metalness: 0,
          // A faint glow so petals seen from behind stay yellow; low and green-leaning so it does not turn orange.
          emissive: 0x3c3a08,
          emissiveIntensity: 0.05,
        }),
      ),
    );
    // Filmic tone mapping washes a clear yellow out to pale gold.
    head.toneMapped = false;
    const stem = this._material({ color: 0xffffff, roughness: 0.6, side: THREE.DoubleSide });
    stem.toneMapped = false;
    stem.emissive?.set(0x2a3310);
    this._materials = {
      stem,
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      head,
      headDepth: this._resources.trackMaterial(
        installHeadStages(
          new THREE.MeshDepthMaterial({ name: 'Stylophorum_Head_Depth', side: THREE.DoubleSide, depthPacking: THREE.RGBADepthPacking }),
          { shadowPass: true },
        ),
      ),
      headDistance: this._resources.trackMaterial(
        installHeadStages(new THREE.MeshDistanceMaterial({ name: 'Stylophorum_Head_Distance', side: THREE.DoubleSide }), { shadowPass: true }),
      ),
    };
  }

  #buildStableGraph() {
    const historicalCounts = this._emptyInstanceCounts();
    const stems = this.#model.stems;
    const flowers = stems.reduce((n, s) => n + s.flowers.length, 0);
    historicalCounts.stems = stems.length * 6 + flowers * 8 + this.#model.basal.length * 4;
    historicalCounts.heads = flowers;
    // Per basal slot: this year's leaf or litter, and last year's litter.
    historicalCounts.leaves = this.#model.basal.length * 9 + this.#model.winter.length * 2 + stems.length * 5;
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts: { ...historicalCounts } });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Stylophorum_Stems',
      geometries: [
        this._sharedGeometry('stylophorum/stem', { sides: 7 }, createStemSegment),
        this._sharedGeometry('stylophorum/stem-mid', { sides: 3 }, createStemSegment),
        this._stemCardGeometry(),
      ],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Stylophorum_Leaves',
      geometries: LEAF_LADDER.map((rung, level) =>
        this._sharedGeometry(`stylophorum/leaf-${level}`, rung, createPoppyLeafGeometry),
      ),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('heads', {
      name: 'Stylophorum_Heads',
      geometries: [0, 1, 2].map((detail) =>
        this._sharedGeometry(`stylophorum/head-${detail}`, { detail }, createPoppyHeadGeometry),
      ),
      material: this._materials.head,
      group: this._flowerGroup,
      receivesShadow: false,
    });
    const heads = this._instancePool.mesh('heads');
    // Shadows across overlapping blades read as stripes and pale patches.
    this._instancePool.mesh('leaves').receiveShadow = false;
    // Thin petals shadow their own edges into a dark rim, so heads only cast.
    heads.receiveShadow = false;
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

  #setAxis(axis) {
    const segment = new THREE.Object3D();
    const last = axis.points.length - 1;
    let written = 0;
    for (let index = 0; index < last; index += 1) {
      const start = vector(axis.points[index]);
      const end = vector(axis.points[index + 1]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      const radius = THREE.MathUtils.lerp(axis.radii[0], axis.radii[1], index / last);
      composeSegmentMatrix(segment, start, end, Math.max(0.0005, radius));
      // Flower stems are thick, smooth and pale; leaf stalks are darker.
      const colour = (axis.kind === 'petiole' ? PETIOLE_GREEN : axis.kind === 'main' && index === 0 ? STEM_BASE : STEM_GREEN).clone().lerp(STEM_YELLOW, axis.tone.yellow);
      this._writeInstance('stems', this.#identity(`${axis.id}:segment:${index}`, 'stem-segment'), segment.matrix, colour);
      written += 1;
    }
    return written;
  }

  #leafColour(leaf) {
    const tone = leaf.tone;
    let colour;
    if (leaf.litter) colour = LEAF_LITTER_DARK.clone().lerp(LEAF_LITTER_LIGHT, leaf.tan ?? 0.5);
    else if (tone.winter) colour = LEAF_WINTER.clone();
    else colour = LEAF_GREEN.clone().lerp(LEAF_NEW, tone.newness).lerp(LEAF_YELLOW, tone.yellow).lerp(LEAF_BROWN, tone.brown);
    return colour.multiplyScalar(LEAF_BOOST);
  }

  #setLeaf(leaf, detailScale) {
    const colour = this.#leafColour(leaf);
    // Two red units flag a stem leaf: the short-stalked cell of the plate.
    // Two red units a code: which blade outline, plus three for a fallen leaf, which the shader crumples.
    colour.r += 2 * ((leaf.variant ?? 0) + (leaf.litter ? LEAF_VARIANTS : 0));
    this._writeInstance('leaves', this.#identity(leaf.id, 'leaf'), leafMatrix(leaf, detailScale), colour);
  }

  #setHead(head, detailScale) {
    const direction = vector(head.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, UP);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, head.spin));
    const size = head.scale * detailScale;
    let colour = HEAD_PLAIN.clone();
    if (head.stage === 'pod') colour.lerp(POD_RIPE, head.ripe);
    colour.r += 2 * STAGE_CODE[head.stage];
    colour.b += 2 * Math.round(THREE.MathUtils.clamp(head.openness, 0, 1) * 255);
    this._writeInstance(
      'heads',
      this.#identity(head.id, 'flower-head'),
      new THREE.Matrix4().compose(vector(head.position), quaternion, new THREE.Vector3(size, size, size)),
      colour,
    );
  }

  _applySnapshot(snapshot) {
    this._instancePool.beginFrame();
    let stemSegments = 0;
    let visibleLeaves = 0;
    let visibleLitterLeaves = 0;
    this._instancePool.suppress(this._detail.dropKinds);

    for (const axis of snapshot.axes) stemSegments += this.#setAxis(axis);
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale);
      visibleLeaves += 1;
      if (leaf.litter) visibleLitterLeaves += 1;
    }
    // Every head survives every band: the flowers are the plant's signature.
    for (const head of snapshot.heads) {
      const detailScale = this._organDetailScale(head.id, 1, 1);
      if (detailScale <= 0) continue;
      this.#setHead(head, detailScale);
    }
    this._instancePool.commitFrame();
    this._renderStats = {
      visibleShoots: snapshot.stats.visibleStems,
      visibleAxes: snapshot.axes.length,
      stemSegments,
      visibleLeaves,
      visibleLitterLeaves,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateDiphyllumModel(this.#model, {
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
      type: 'Stylophorum',
      plantId: this._plantId,
      species: DIPHYLLUM_PROFILE.species,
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

export default Stylophorum;
