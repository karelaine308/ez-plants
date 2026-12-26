import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  createPussytoesHeadGeometry,
  createPussytoesHeadTexture,
  createPussytoesLeafGeometry,
  createPussytoesLeafPlate,
} from './geometry.js';
import { NEGLECTA_PROFILE } from './neglecta.js';
import { createNeglectaModel, evaluateNeglectaModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);
const SEGMENTS = NEGLECTA_PROFILE.stem.sections;

/** A head is a smooth bract urn, a fuzzy tuft and a seed puff: about 90 triangles at band 0, then 32 and 8. */
const HEAD_LADDER = Object.freeze([
  Object.freeze({ sides: 7, bands: 4, domeRings: 2, cards: 3, puff: 3 }),
  Object.freeze({ sides: 6, bands: 2, domeRings: 0, cards: 2, puff: 2 }),
  Object.freeze({ sides: 0, bands: 1, domeRings: 0, cards: 2, puff: 2 }),
]);
/** A rosette leaf is folded along its midrib near (4 triangles), flat beyond (2). */
const LEAF_LADDER = Object.freeze([true, false, false]);

const DEFAULT_LOD_LEVELS = Object.freeze([
  Object.freeze({ distance: 0, detail: Object.freeze({ organLevel: 0 }) }),
  Object.freeze({ distance: 5, hysteresis: 0.1, detail: Object.freeze({ leafStride: 2, leafScale: 1.35, organLevel: 1 }) }),
  Object.freeze({ distance: 10, hysteresis: 0.12, detail: Object.freeze({ leafStride: 3, leafScale: 1.6, organLevel: 2 }) }),
]);

const STEM_TAPER = 0.92;

function createTaperedStem({ sides }) {
  const geometry = new THREE.CylinderGeometry(STEM_TAPER, 1, 1, sides, 1, true);
  geometry.translate(0, 0.5, 0);
  return geometry;
}

// Stalks: woolly gray-green to reddish, tan when spent.
const STALK_EMISSIVE = 0x4a4b41;
const STALK_GREEN = new THREE.Color(0x98a08a);
const STALK_RED = new THREE.Color(0x96786c);
const STALK_DRY = new THREE.Color(0xa08a68);
// The short stubs under the heads splay away from the light, so they are painted
// paler to read as the same white wool as the stalk.
const STUB_WOOL = new THREE.Color(0xe6e6da);
const STUB_LIFT = 0.25;
const RUNNER = new THREE.Color(0x8c8a72);
const RUNNER_DRY = new THREE.Color(0x96968a);

// The plate's shade is about 0.85, so the research hexes are lifted by that.
const LEAF_BOOST = 0.72;
// The winter mat is frosty silver, so it is lifted less far down than the summer green.
const LEAF_WINTER_BOOST = 1.1;
const LEAF_SPRING = new THREE.Color(0x8c9f80);
const LEAF_SUMMER = new THREE.Color(0x7f9270);
const LEAF_NEW = new THREE.Color(0xb6c2aa);
const LEAF_WINTER = new THREE.Color(0xb6c2b2);
const LEAF_DARK = new THREE.Color(0x7d7375);
const LEAF_BROWN = new THREE.Color(0x8f7c62);
// Old leaves lying under the mat: weathered grey-brown, not bright tan.
const LEAF_LITTER = new THREE.Color(0xa5a296);

// Head tints multiply the vertex colours; every channel at most 1.
const HEAD_FRESH = new THREE.Color(1, 1, 1);
const HEAD_FADED = new THREE.Color(0.86, 0.79, 0.66);
const SEED_TAN = new THREE.Color(0.8, 0.72, 0.6);

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

const LEAF_VARIANT_VERSION = 'antennaria-leaf-variants-v1';

/**
 * Two additions to the shared leaf surface. A stalk leaf (flagged by two red
 * units in its instance colour) reads the right cell of the plate and has a
 * tan papery flag at its tip; the underside of every leaf is silvery white.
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
  vec3 pussyTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 pussyTint = getColorTexture().rgb;
#else
  vec3 pussyTint = vec3(1.0);
#endif
#ifdef USE_MAP
  vMapUv.x += 0.5 * step(2.0, pussyTint.r);
#endif
#if defined(USE_INSTANCING_COLOR) || defined(USE_INSTANCING_COLOR_INDIRECT)
  vColor.r *= mod(pussyTint.r, 2.0) / max(pussyTint.r, 0.000001);
#endif`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
#ifdef USE_MAP
  if (vMapUv.x > 0.5 && vMapUv.y > 0.88) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.24, 0.13), 0.85);
#endif
  if (!gl_FrontFacing) {
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.61, 0.53), 0.45);
  }`,
    );
  };
  material.customProgramCacheKey = () => `${previousCacheKey()}|${LEAF_VARIANT_VERSION}`;
  material.needsUpdate = true;
  return material;
}

const RAY_MORPH_VERSION = 'antennaria-head-morph-v2';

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
 * Antennaria neglecta, field pussytoes (female).
 *
 * A low silver mat of many small rosettes joined by runners, with thin woolly
 * stalks of white heads in April that fluff into seed puffs and are gone by
 * mid-July. Herbaceous: no wood, so stalks and runners are the `stems`
 * instance kind. Rosette leaves, stalk leaves and litter share one pool; each
 * head is one instance.
 */
export class Antennaria extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? NEGLECTA_PROFILE.cultivar;
    if (cultivar !== NEGLECTA_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('antennaria/leaf-plate', {}, createPussytoesLeafPlate);
    super({
      profile: NEGLECTA_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Antennaria',
      detailStrideSalt: 'antennaria-neglecta-detail',
      plantId: options.plantId ?? `antennaria:${options.seed ?? 1799}`,
      seed: options.seed ?? 1799,
      maxYears: options.maxYears ?? NEGLECTA_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 110,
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
    this.#model = createNeglectaModel({ seed: this.seed, maxYears: this.maxYears });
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
      name: 'Antennaria_Neglecta_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'antennaria-neglecta-leaves',
    });
    leaf.surface.roughness = 0.95;
    installLeafVariants(leaf.surface);
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    this._protect('_headTexture');
    this._headTexture = sharedTexture('antennaria/head-rays', {}, createPussytoesHeadTexture);
    const head = installHeadMorph(
      keepAuthoredNormalsOnBackFaces(
        this._material({
          color: 0xffffff,
          map: this._headTexture,
          alphaTest: 0.35,
          vertexColors: true,
          side: THREE.DoubleSide,
          roughness: 0.85,
          metalness: 0,
          // A faint neutral glow so a white head in shade does not read gray.
          emissive: 0x8a8a86,
          emissiveIntensity: 0.07,
        }),
      ),
    );
    head.alphaToCoverage = true;
    this._materials = {
      // A faint glow keeps the hair-thin woolly stalks from reading black.
      stem: this._material({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, emissive: STALK_EMISSIVE }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      head,
      headDepth: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDepthMaterial({
            name: 'Antennaria_Head_Depth',
            side: THREE.DoubleSide,
            depthPacking: THREE.RGBADepthPacking,
          }),
          { shadowPass: true },
        ),
      ),
      headDistance: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDistanceMaterial({ name: 'Antennaria_Head_Distance', side: THREE.DoubleSide }),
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
      add('stems', SEGMENTS + stalk.heads.length);
      add('heads', stalk.heads.length);
      add('leaves', stalk.stemLeaves.length);
    }
    // A runner and a baby runner per rosette, with three baby leaves.
    add('stems', this.#model.rosettes.length * 2);
    add('leaves', this.#model.rosettes.length * 3);
    // Per slot: this year's leaf and last year's (never more).
    add('leaves', this.#model.slots.length * 2);
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Antennaria_Stalks',
      geometries: [
        this._sharedGeometry('antennaria/stem-taper', { sides: 3 }, createTaperedStem),
        this._stemCardGeometry(),
        this._stemCardGeometry(),
      ],
      material: this._materials.stem,
      group: this._woodyGroup,
      // The heads would otherwise black out the stubs they sit on.
      receivesShadow: false,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Antennaria_Leaves',
      geometries: LEAF_LADDER.map((fold) =>
        this._sharedGeometry(`antennaria/leaf-${fold ? 'folded' : 'flat'}`, { fold }, createPussytoesLeafGeometry),
      ),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('heads', {
      name: 'Antennaria_Capitula',
      geometries: HEAD_LADDER.map((rung, level) =>
        this._sharedGeometry(`antennaria/head-${level}`, rung, createPussytoesHeadGeometry),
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
    if (axis.kind === 'stolon') return RUNNER.clone().lerp(RUNNER_DRY, clamp01(axis.dry));
    const colour = STALK_GREEN.clone().lerp(STALK_RED, clamp01((axis.reddish - 0.4) * 1.4));
    if (axis.kind === 'pedicel') colour.lerp(STUB_WOOL, STUB_LIFT);
    return colour.lerp(STALK_DRY, clamp01(axis.dry));
  }

  #leafColour(leaf) {
    const tone = leaf.tone;
    if (leaf.litter) return LEAF_LITTER.clone().multiplyScalar(LEAF_BOOST);
    const season = this._snapshot.dayOfYear > 150 ? clamp01((this._snapshot.dayOfYear - 150) / 30) : 0;
    const colour = LEAF_SPRING.clone().lerp(LEAF_SUMMER, season);
    colour.lerp(LEAF_NEW, clamp01(tone.newness));
    colour.lerp(tone.dark ? LEAF_DARK : LEAF_WINTER, clamp01(tone.winter));
    colour.lerp(LEAF_BROWN, clamp01(tone.brown));
    return colour.multiplyScalar(THREE.MathUtils.lerp(LEAF_BOOST, LEAF_WINTER_BOOST, clamp01(tone.winter)));
  }

  #headColour(head) {
    if (head.stage === 'faded') return HEAD_FRESH.clone().lerp(HEAD_FADED, clamp01(head.fade * 1.3));
    if (head.stage === 'seed' || head.stage === 'spent') return HEAD_FRESH.clone().lerp(SEED_TAN, clamp01(head.fade));
    return HEAD_FRESH.clone();
  }

  #setAxis(axis) {
    const segment = new THREE.Object3D();
    let written = 0;
    for (let index = 0; index < axis.points.length - 1; index += 1) {
      const start = vector(axis.points[index]);
      const end = vector(axis.points[index + 1]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      const radius = axis.radii[0] * Math.pow(STEM_TAPER, index);
      composeSegmentMatrix(segment, start, end, radius);
      this._writeInstance('stems', this.#identity(`${axis.id}:segment:${index}`, 'stem-segment'), segment.matrix, this.#stemColour(axis));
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
    // Two red units flag a stalk leaf: it reads the strap cell of the plate.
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
    // A spent head is a smaller, thinner tuft than a full seed puff.
    const seeded = head.stage === 'seed' || head.stage === 'spent';
    const size = head.visualScale * head.headScale * detailScale * (seeded ? head.brush : 1);
    const colour = this.#headColour(head);
    // Two red units flag a seed head (shows the puff); two blue units per
    // quantised step carry how far the brush is out. The shader restores the remainders.
    if (seeded) colour.r += 2;
    colour.b += Math.round(clamp01(seeded ? 0 : head.brush) * 255) * 2;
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
    let visibleStolons = 0;
    let visibleAxes = 0;
    let stemSegments = 0;
    let visibleLeaves = 0;
    let visibleLitterLeaves = 0;
    const stages = { bud: 0, opening: 0, open: 0, faded: 0, seed: 0, spent: 0 };
    let visibleHeads = 0;
    this._instancePool.suppress(this._detail.dropKinds);

    for (const axis of snapshot.axes) {
      if (!axis.visible) continue;
      visibleAxes += 1;
      if (axis.kind === 'main' && axis.standing) visibleStems += 1;
      if (axis.kind === 'stolon') {
        visibleStolons += 1;
        // Runners are hidden in the mat: a stable share of them goes past the near band.
        if (this._organDetailScale(axis.id, this._detail.leafStride, 1) <= 0) continue;
      }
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
      stages[head.stage] += 1;
    }
    this._instancePool.commitFrame();
    this._renderStats = {
      visibleShoots: visibleStems,
      visibleStems,
      visibleStolons,
      visibleAxes,
      stemSegments,
      visibleLeaves,
      visibleLitterLeaves,
      visibleHeads,
      visibleFlowers: stages.open + stages.opening,
      visibleFlowerBuds: stages.bud,
      visibleBuds: stages.bud,
      visibleFadedHeads: stages.faded,
      visibleSeedHeads: stages.seed + stages.spent,
      visibleSpentHeads: stages.spent,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateNeglectaModel(this.#model, {
      ageYears: this.ageYears,
      dayOfYear: this.dayOfYear,
      events: this._events,
      seasonProfile: this.seasonProfile,
      offsetDays: this.offsetDays,
    });
  }

  /** Close views of the tallest stalk's head cluster, for the review page; null when there are no heads. */
  reviewFocus(kind = 'head-side') {
    const heads = this._snapshot.heads;
    if (heads.length === 0) return null;
    const top = heads.reduce((a, b) => (b.position.y > a.position.y ? b : a));
    const target = [top.position.x, top.position.y, top.position.z];
    const offset = kind === 'head-top' ? [0.02, 1, 0.02] : [0.7, 0.15, 0.7];
    return { target, offset, distance: 0.07, near: 0.003 };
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
      type: 'Antennaria',
      plantId: this._plantId,
      species: NEGLECTA_PROFILE.species,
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

export default Antennaria;
