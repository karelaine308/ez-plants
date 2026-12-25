import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  createRagwortHeadGeometry,
  createRagwortHeadTexture,
  createRagwortLeafGeometry,
  createRagwortLeafPlate,
} from './geometry.js';
import { AUREA_PROFILE } from './aurea.js';
import { createAureaModel, evaluateAureaModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);
const SEGMENTS = AUREA_PROFILE.stem.mainAxisSections;

/**
 * A head is a dish of ray plate, a small golden disc, a cup of bracts and a
 * puff card for the seed head: 17 triangles at band 0, then 5 and 2. Heads
 * cannot be thinned (they are the plant), so the band picks a rung; the 11
 * rays are a texture (rule 9).
 */
const HEAD_LADDER = Object.freeze([
  Object.freeze({ sides: 11, discSides: 4, bracts: 3, puff: 1 }),
  Object.freeze({ sides: 0, discSides: 1, bracts: 0, puff: 1 }),
  Object.freeze({ sides: 0, discSides: 0, bracts: 0, puff: 0 }),
]);

/** A leaf is a flat card (4 triangles) at every band: the mat lies nearly flat, so a cupped card would cost more than it shows. */
const LEAF_LADDER = Object.freeze([false, false, false]);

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

/** One segment of stalk per section, at every band. */
const STEM_SECTION_STRIDE = 1;
/** Each stem segment's top radius over its base radius (every segment shares it, so radii run on without steps). */
const STEM_TAPER = 0.92;
const PEDICEL_SEGMENTS = 3;

/** A tube whose top is STEM_TAPER of its base, so the next segment starts at exactly the radius this one ends at. */
function createTaperedStem({ sides }) {
  const geometry = new THREE.CylinderGeometry(STEM_TAPER, 1, 1, sides, 1, true);
  geometry.translate(0, 0.5, 0);
  return geometry;
}

// Emerging stalks: a warm, desaturated brown-purple (eyeballed from the Missouri Botanical Garden early-spring photograph and the owner's observation).
const STALK_PURPLE = new THREE.Color(0x4e2d30);
const STALK_GREEN = new THREE.Color(0x76934b);
const STALK_PEDICEL = new THREE.Color(0xa6c25a);
const STALK_DRY = new THREE.Color(0x8b7a58);
const STALK_DEAD = new THREE.Color(0x77674b);

// Plate shade is about 0.85, so the leaf colours below are the hex estimates
// lifted by that, to render as the estimated hue.
const LEAF_BOOST = 1.12;
const LEAF_MATURE = new THREE.Color(0x3f6e2e);
const LEAF_NEW = new THREE.Color(0x6fa33f);
const LEAF_FADE = new THREE.Color(0x9ba04c);
const LEAF_WINTER = new THREE.Color(0x4c8a38);
const LEAF_BROWN = new THREE.Color(0x6f5436);
const LEAF_LITTER = new THREE.Color(0x7a6040);

// Head tints multiply the vertex colours; the blue channel carries the ray
// visibility step above 2, so every tint stays below 2.
const HEAD_BUD = new THREE.Color(1, 1, 1);
const HEAD_OPEN = new THREE.Color(1, 1, 1);
const HEAD_FADED = new THREE.Color(0.9, 0.84, 0.66);
// The seed head's fluff is near white; the tint keeps it so (every channel at most 1).
const HEAD_SEED = new THREE.Color(1, 1, 1);

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

const LEAF_VARIANT_VERSION = 'packera-leaf-variants-v1';

/**
 * Two additions to the shared leaf surface. A stem leaf (flagged by two red
 * units in its instance colour) reads the right cell of the leaf plate, the
 * feathery lobed leaf, instead of the left cell's basal blade; and the
 * underside of every leaf is a purplish tinge (sources: purple beneath).
 * Copied in the same way as the head morph below; the red remainder modulo
 * two is the real tint.
 */
function installLeafVariants(material) {
  const previousCompile = material.onBeforeCompile.bind(material);
  const previousCacheKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `#include <color_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 packeraTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 packeraTint = getColorTexture().rgb;
#else
  vec3 packeraTint = vec3(1.0);
#endif
#ifdef USE_MAP
  vMapUv.x += 0.5 * step(2.0, packeraTint.r);
#endif
#if defined(USE_INSTANCING_COLOR) || defined(USE_INSTANCING_COLOR_INDIRECT)
  vColor.r *= mod(packeraTint.r, 2.0) / max(packeraTint.r, 0.000001);
#endif`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  if (!gl_FrontFacing) {
    vec3 packeraUnder = vec3(0.30, 0.20, 0.26) * (0.5 + diffuseColor.g * 1.3);
    diffuseColor.rgb = mix(diffuseColor.rgb, packeraUnder, 0.15);
  }`,
    );
  };
  material.customProgramCacheKey = () => `${previousCacheKey()}|${LEAF_VARIANT_VERSION}`;
  material.needsUpdate = true;
  return material;
}

const RAY_MORPH_VERSION = 'packera-head-ray-morph-v3';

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
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 magnusNormalTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 magnusNormalTint = getColorTexture().rgb;
#else
  vec3 magnusNormalTint = vec3(3.0, 1.0, 511.0);
#endif
  // A folded bud is a round ball: shade it as one, not as the flat star it folds from.
  float magnusBudFoldN = (1.0 - clamp(floor(magnusNormalTint.b * 0.5) / 255.0, 0.0, 1.0)) * (1.0 - clamp(floor(magnusNormalTint.r * 0.5), 0.0, 1.0));
  objectNormal = mix(objectNormal, normalize(magnusBudPos - vec3(0.0, 0.003, 0.0) + vec3(0.0, 0.0005, 0.0)), magnusBudFoldN * (1.0 - magnusHead));`,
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
#ifdef USE_MAP
  // A folded bud reads the solid centre of the ray cell, so the ray plate's gaps and the disc mask cut no holes in it.
  vMapUv = mix(vMapUv, vec2(1.0 / 6.0, 0.5), step(0.5, magnusBudFold) * (1.0 - magnusHead));
#endif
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
 * Packera aurea, golden ragwort.
 *
 * A semi-evergreen groundcover that spreads as a patch of basal rosettes, with
 * yellow daisy heads on stalks that rise from the mat each spring. Herbaceous
 * like Echinacea: no wood, so the stalks are the `stems` instance kind (a
 * 3-sided tube per segment, pedicels one segment each). Leaves are cupped
 * cards with their petiole painted in the plate (basal rosette leaves, stem
 * leaves and litter share one pool); each head is one instance of a small dish
 * of ray plate.
 */
export class Packera extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? AUREA_PROFILE.cultivar;
    if (cultivar !== AUREA_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('packera/leaf-plate', {}, createRagwortLeafPlate);
    super({
      profile: AUREA_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Packera',
      detailStrideSalt: 'packera-aurea-detail',
      plantId: options.plantId ?? `packera:${options.seed ?? 1798}`,
      seed: options.seed ?? 1798,
      maxYears: options.maxYears ?? AUREA_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 120,
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.03, 0, 0.03),
        frequency: 0.38,
        scale: 0.5,
        ...options.leafWind,
      },
    });
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createAureaModel({ seed: this.seed, maxYears: this.maxYears });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; stalks are the `stems`
    // instance kind, so the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: 'Packera_Aurea_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'packera-aurea-leaves',
    });
    leaf.surface.roughness = 0.5;
    installLeafVariants(leaf.surface);
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    this._protect('_headTexture');
    this._headTexture = sharedTexture('packera/head-rays', {}, createRagwortHeadTexture);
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
          // A small constant glow so a head seen from behind or from above
          // still reads yellow, never near black; low, so it does not warm
          // the yellow toward orange.
          emissive: 0x4a3a0a,
          emissiveIntensity: 0.05,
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
            name: 'Packera_Head_Depth',
            side: THREE.DoubleSide,
            depthPacking: THREE.RGBADepthPacking,
          }),
          { shadowPass: true },
        ),
      ),
      headDistance: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDistanceMaterial({ name: 'Packera_Head_Distance', side: THREE.DoubleSide }),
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
    for (const stalk of this.#model.stalks) {
      // A standing stalk with its pedicels, and last year's fallen one.
      add('stems', SEGMENTS * STEM_SECTION_STRIDE + PEDICEL_SEGMENTS * Math.max(0, stalk.heads.length - 1));
      add('stems', SEGMENTS);
      add('heads', stalk.heads.length);
      add('leaves', stalk.stemLeaves.length);
    }
    // Per leaf slot: this year's leaf, its autumn leaf, its litter, and last
    // year's leaf and litter (never all at once, but the bound is safe).
    add('leaves', this.#model.slots.length * 4);
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Packera_Stalks',
      geometries: [
        this._sharedGeometry('packera/stem-taper', { sides: 3 }, createTaperedStem),
        this._stemCardGeometry(),
        this._stemCardGeometry(),
      ],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Packera_Leaves',
      geometries: LEAF_LADDER.map((cupped) =>
        this._sharedGeometry(`packera/leaf-${cupped ? 'cupped' : 'flat'}`, { cupped }, createRagwortLeafGeometry),
      ),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('heads', {
      name: 'Packera_Capitula',
      geometries: HEAD_LADDER.map((rung, level) =>
        this._sharedGeometry(`packera/head-${level}`, rung, createRagwortHeadGeometry),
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

  #stemColour(axis, index = 0, count = 1) {
    if (axis.kind === 'dead') return STALK_DEAD.clone();
    // The stalk greens from the base up: the base segment turns first, the tip and pedicels last.
    const height = axis.kind === 'main' && count > 1 ? index / (count - 1) : 1;
    const purple = clamp01(axis.purple * 1.6 - 0.6 * (1 - height));
    const colour = STALK_PURPLE.clone()
      .lerp(STALK_GREEN, clamp01(1 - purple))
      .lerp(STALK_DRY, clamp01(axis.dry));
    // Thin pedicels read dark in shade: a lighter green keeps them from reading as black ribs.
    if (axis.kind === 'pedicel') colour.lerp(STALK_PEDICEL, 0.55 * clamp01(1 - purple));
    return colour;
  }

  #leafColour(leaf) {
    const tone = leaf.tone;
    if (leaf.litter) return LEAF_LITTER.clone().multiplyScalar(0.95);
    const colour = LEAF_MATURE.clone().lerp(LEAF_NEW, clamp01(tone.newness));
    colour.lerp(LEAF_FADE, clamp01(tone.fade));
    colour.lerp(LEAF_WINTER, clamp01(tone.winter));
    colour.lerp(LEAF_BROWN, clamp01(tone.brown));
    return colour.multiplyScalar(LEAF_BOOST);
  }

  #headColour(head) {
    switch (head.stage) {
      case 'bud':
        return HEAD_BUD.clone();
      case 'opening':
      case 'open':
        return HEAD_OPEN.clone();
      case 'faded':
        return HEAD_OPEN.clone().lerp(HEAD_FADED, clamp01(head.fade * 1.4));
      default:
        return HEAD_SEED.clone();
    }
  }

  #setAxis(axis) {
    // At the coarsest band only half the pedicels are drawn (a stable subset);
    // their heads carry on.
    if (axis.kind === 'pedicel' && this._detail.leafStride >= 5 && this._organDetailScale(axis.id, 2, 1) <= 0) {
      return 0;
    }
    const segment = new THREE.Object3D();
    let written = 0;
    for (let index = 0; index < axis.points.length - 1; index += STEM_SECTION_STRIDE) {
      const endIndex = Math.min(index + STEM_SECTION_STRIDE, axis.points.length - 1);
      const start = vector(axis.points[index]);
      const end = vector(axis.points[endIndex]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      const sourceRadius = axis.radii[0];
      const radius = Math.max(0.0005, sourceRadius * axis.radiusScale * Math.pow(STEM_TAPER, index));
      composeSegmentMatrix(segment, start, end, radius);
      this._writeInstance('stems', this.#identity(`${axis.id}:segment:${index}`, 'stem-segment'), segment.matrix, this.#stemColour(axis, index, axis.points.length - 1));
      written += 1;
    }
    return written;
  }

  #setLeaf(leaf, detailScale) {
    const direction = vector(leaf.direction, UP).normalize();
    const normal = vector(leaf.normal, new THREE.Vector3(0, 0, 1)).normalize();
    const quaternion = makeBasisQuaternion(direction, normal);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, leaf.roll));
    const colour = this.#leafColour(leaf);
    // Two red units flag a stem leaf: it reads the lobed cell of the plate.
    if (leaf.stemLeaf) colour.r += 2;
    this._writeInstance(
      'leaves',
      this.#identity(leaf.id, 'leaf'),
      new THREE.Matrix4().compose(
        vector(leaf.position),
        quaternion,
        new THREE.Vector3(leaf.widthM * detailScale, leaf.lengthM * detailScale, leaf.widthM * detailScale),
      ),
      colour,
    );
  }

  #setHead(head, detailScale) {
    const direction = vector(head.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, UP);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, head.spin));
    const size = head.visualScale * head.headScale * detailScale;
    const colour = this.#headColour(head);
    // Two red units flag a seed head, showing its fluff; two blue units per
    // quantised step carry ray visibility. The shader restores the remainders.
    if (head.stage === 'seed') colour.r += 2;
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
      if (axis.kind === 'main' && axis.standing) visibleStems += 1;
      stemSegments += this.#setAxis(axis);
    }
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale);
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
      visibleShoots: visibleStems,
      visibleStems,
      visibleAxes,
      stemSegments,
      visibleLeaves,
      visibleLitterLeaves,
      visibleHeads,
      visibleFlowers,
      visibleFlowerBuds,
      visibleBuds: visibleFlowerBuds,
      visibleFadedHeads,
      visibleSeedHeads,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateAureaModel(this.#model, {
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
      type: 'Packera',
      plantId: this._plantId,
      species: AUREA_PROFILE.species,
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

export default Packera;
