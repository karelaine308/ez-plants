import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { createLeafCardGeometry } from '../../leaf-geometry.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  FLOWER_LADDER,
  createVerbenaFlowerGeometry,
  createVerbenaFlowerTexture,
  createVerbenaLeafTexture,
  createVerbenaScaleTexture,
  createVerbenaStemGeometry,
} from './geometry.js';
import { STRICTA_PROFILE } from './stricta.js';
import { SPIKE_CUTS, createVerbenaModel, evaluateVerbenaModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'flowers']);
/** Spare leaf slots: last year's litter and this year's leaves overlap for a few weeks in spring. */
const LEAF_POOL_HEADROOM = 1.9;
const MAX_NODES = 20;
const PLUG_TUFT_LEAVES = 6;
/** Branch leaves one stem can carry, and the most flowers a spike has open at once. */
const BRANCH_LEAVES = 120;
const DRAWN_FLOWERS_PER_SPIKE = 36;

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

/** One segment of stem per section, at every band. */
const STEM_SECTION_STRIDE = 1;
const FLOWER_STRIDE_BY_LEAF_STRIDE = Object.freeze({ 1: 1, 3: 2, 5: 5 });

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);
/**
 * Divisor in linear light for the leaf hex. The plate's grey alone (0.88 ** 2.2) rendered the leaves
 * about twice as light as the research hex under the demo lights, so the divisor is 1.5: an assumption
 * tuned by eye on the demo, no photograph comparison.
 */
const LEAF_PLATE_GREY = 1.5;
/** Neutral vertex grey of the bud and capsule parts, linear. */
const NEUTRAL_GREY = new THREE.Color(0xe6e6e6).r;

const lit = (hex, grey) => {
  const c = new THREE.Color(hex);
  return new THREE.Color(c.r / grey, c.g / grey, c.b / grey);
};

/** A spent flower stays drawn, shrivelled, until its capsule is this ripe. */
const WILTED_MATURITY = 0.08;
/** How far the shrivelled corolla stays spread (1 is fully open). */
const WILTED_VISIBILITY = 0.55;
// Green turns brown early in ripening, so half-ripe seed already reads as spent.
const smooth01 = (x) => { const t = Math.min(1, Math.max(0, x * 1.6)); return t * t * (3 - 2 * t); };
const RAY_MORPH_VERSION = 'verbena-flower-ray-morph-v1';

/**
 * Collapse corolla vertices as a flower buds or fades, and show the capsule only
 * on a spent flower. Corolla visibility is packed into instance blue (two units
 * per quantised step) and a capsule flag into red; each channel's remainder
 * modulo two is the real tint. One flower kind, one draw, through every stage.
 * Copied from the coneflower's ray morph (rule 7 forbids importing it); the
 * attribute names `magnusRay` and `magnusHead` are the shared contract.
 * New here: a bud's corolla is painted with the instance tint (`vervainTint`),
 * so a plum bud and a gray-green tip bud are one geometry.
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
        .replace('#include <common>', '#include <common>\nvarying float vMagnusGlow;\nvarying float vVervainHair;')
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vMagnusGlow;\n  // A pale velvet haze at grazing angles on the hairy calyx.\n  totalEmissiveRadiance += vec3(0.2, 0.24, 0.18) * pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.0) * vVervainHair;',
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
attribute float cardinalTip;
attribute float vervainTint;${shadowPass ? '' : '\nvarying float vMagnusGlow;\nvarying float vVervainHair;'}`,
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
  float magnusBudFold = (1.0 - magnusRayVisibility) * (1.0 - magnusHeadVisibility);
  transformed = mix(transformed, magnusBudPos, magnusBudFold * (1.0 - magnusHead));
#if ${shadowPass ? '0' : '1'}
  vec3 vervainRemainder = vec3(mod(magnusInstanceTint.r, 2.0), magnusInstanceTint.g, mod(magnusInstanceTint.b, 2.0));
  vec3 vervainBud = magnusBudColor * mix(vec3(1.0), vervainRemainder, vervainTint);
  vColor.rgb = mix(vColor.rgb, vervainBud, magnusBudFold * (1.0 - magnusHead));
  vMagnusGlow = mix(1.0 - 0.9 * magnusBudFold, magnusRayVisibility, magnusHeadVisibility);
  // The pale eye takes none of the glow, which would tint it.
  vMagnusGlow *= 1.0 - cardinalTip;
  float magnusTintRed = mod(magnusInstanceTint.r, 2.0);
  float magnusTintBlue = mod(magnusInstanceTint.b, 2.0);
  vColor.r *= magnusTintRed / max(magnusInstanceTint.r, 0.000001);
  vColor.b *= magnusTintBlue / max(magnusInstanceTint.b, 0.000001);
  // The calyx keeps its own gray-green whatever the flower's stage tint.
  float vervainCalyx = (1.0 - magnusRay) * (1.0 - magnusHead);
  vColor.rgb = mix(vColor.rgb, color.rgb, vervainCalyx);
  vVervainHair = vervainCalyx;
#endif`,
      );
  };
  material.customProgramCacheKey = () =>
    `${previousCacheKey()}|${RAY_MORPH_VERSION}|${shadowPass ? 'shadow' : 'surface'}`;
  material.needsUpdate = true;
  return setInstanceDeformation(material, MAGNUS_HEAD_DEFORMATION);
}

/**
 * Verbena, hoary vervain (Verbena stricta) by default; a second vervain is a
 * second profile passed as `options.profile`.
 *
 * Herbaceous with no wood: a bunch of erect square stems that branch from about
 * mid-height into a brush of upright spikes. EZ-Tree's seeded axis grower authors
 * the stem centrelines; side branches are short curved axes. Stems, branches and
 * spike columns are one instanced tube kind. Leaves are oval cards in opposite
 * pairs up the stem and along the branches; stem leaves, the dormant plug tuft
 * and fallen litter share one pool.
 *
 * Only open flowers are geometry, one card each, so a spike costs about 200
 * triangles (rule 9); buds, spent flowers and capsules are counted by the model
 * and stood for by the colour of the spike column.
 */
export class Verbena extends PlantRenderer {
  #model;

  #profile;

  constructor(options = {}) {
    const profile = options.profile ?? STRICTA_PROFILE;
    const cultivar = options.cultivar ?? profile.cultivar;
    if (cultivar !== profile.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('verbena/leaf', { plate: profile.leaf.plate }, createVerbenaLeafTexture);
    super({
      profile,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Verbena',
      detailStrideSalt: 'verbena-detail',
      plantId: options.plantId ?? `verbena-stricta:${options.seed ?? 1812}`,
      seed: options.seed ?? 1812,
      maxYears: options.maxYears ?? profile.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 3,
      dayOfYear: options.dayOfYear ?? profile.checks.peakDay,
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.04, 0, 0.04),
        frequency: 0.4,
        scale: 0.6,
        ...options.leafWind,
      },
    });
    this.#profile = profile;
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createVerbenaModel({ seed: this.seed, maxYears: this.maxYears, profile });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();
    this.#colours = this.#makeColours(profile);

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; stems are the `stems`
    // instance kind, so the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #colours;

  #makeColours(profile) {
    const C = profile.colours;
    const F = profile.flower;
    const c = (hex) => new THREE.Color(hex);
    return {
      stemGreen: c(C.stem),
      stemNode: c(C.stemNode),
      stemDry: c(C.stemDry),
      spikeBody: c(C.spikeBody),
      spikeBudZone: c(C.spikeBudZone),
      spikeTip: c(C.spikeTip),
      spikeRipe: c(C.spikeRipe),
      spikeDry: c(C.spikeDry),
      spikeWeathered: c(C.spikeWeathered),
      stemWeathered: c(C.stemWeathered),
      leaf: lit(C.leaf, LEAF_PLATE_GREY),
      leafYoung: lit(C.leafYoung, LEAF_PLATE_GREY),
      leafYellow: lit(C.leafYellow, LEAF_PLATE_GREY),
      leafBrown: lit(C.leafBrown, LEAF_PLATE_GREY),
      leafDead: lit(C.leafDead, LEAF_PLATE_GREY),
      litterFresh: lit(C.litterFresh, LEAF_PLATE_GREY),
      litterOld: lit(C.litterOld, LEAF_PLATE_GREY),
      white: new THREE.Color(1, 1, 1),
    };
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: 'Verbena_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'verbena-leaves',
    });
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    this._protect('_scaleTexture');
    this._scaleTexture = sharedTexture('verbena/scale-plate', {}, createVerbenaScaleTexture);
    this._protect('_flowerTexture');
    this._flowerTexture = sharedTexture('verbena/flower-plate', {}, createVerbenaFlowerTexture);
    const flower = installHeadMorph(
      keepAuthoredNormalsOnBackFaces(
        this._material({
          color: 0xffffff,
          map: this._flowerTexture,
          alphaTest: 0.4,
          vertexColors: true,
          side: THREE.DoubleSide,
          roughness: 0.75,
          metalness: 0,
          // Seen from behind or in shade a flower must still read lavender, never near black.
          emissive: new THREE.Color(this.#profile.flower.flowerEmissive),
          emissiveIntensity: this.#profile.flower.flowerEmissiveIntensity,
        }),
      ),
    );
    flower.alphaToCoverage = true;
    this._materials = {
      // A little fill, so thin stalks seen from their shaded side do not read as black wires. A plain
      // map carries the scales, so the material stays portable to the WebGPU field (no shader hook).
      stem: this._material({ color: 0xffffff, map: this._scaleTexture, roughness: 0.85, side: THREE.DoubleSide, emissive: 0x20261a }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      flower,
      flowerDepth: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDepthMaterial({
            name: 'Verbena_Flower_Depth',
            side: THREE.DoubleSide,
            depthPacking: THREE.RGBADepthPacking,
          }),
          { shadowPass: true },
        ),
      ),
      flowerDistance: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDistanceMaterial({ name: 'Verbena_Flower_Distance', side: THREE.DoubleSide }),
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
      for (const axis of shoot.axes) add('stems', axis.points.length - 1 + 12);
      add('leaves', Math.ceil((MAX_NODES * 2 + BRANCH_LEAVES) * LEAF_POOL_HEADROOM));
      add('flowers', shoot.spikes.length * DRAWN_FLOWERS_PER_SPIKE);
    }
    add('leaves', PLUG_TUFT_LEAVES);
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Verbena_HerbaceousStems',
      geometries: [this._sharedGeometry('verbena/stem', {}, createVerbenaStemGeometry), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
      // The dense brush would shade its own thin stalks almost black.
      receivesShadow: false,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Verbena_OvalLeaves',
      geometry: this._sharedGeometry(
        'shared/leaf-card',
        { roundedNormals: this._assets.leaf.roundedNormals },
        createLeafCardGeometry,
      ),
      material: this._materials.leaf,
      group: this._leafGroup,
      // Overlapping leaves cast hard blotches on each other that read as variegation.
      receivesShadow: false,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('flowers', {
      name: 'Verbena_Flowers',
      geometries: FLOWER_LADDER.map((rung, level) =>
        this._sharedGeometry(`verbena/flower-${level}`, rung, createVerbenaFlowerGeometry),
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
    const k = this.#colours;
    if (axis.cohort === 'dry') {
      return k.stemDry.clone().lerp(k.stemWeathered, clamp01(axis.weathering * 0.8));
    }
    // Reddish at the base (the nodes), green above, drying brown from September.
    const base = axis.kind === 'main' ? k.stemNode.clone().lerp(k.stemGreen, clamp01(0.35 + t * 1.8)) : k.stemGreen.clone();
    return base.lerp(k.stemDry, clamp01(phenology.dryProgress * 0.9));
  }

  #leafColour(leaf) {
    const k = this.#colours;
    if (leaf.litter) {
      return k.litterFresh.clone().lerp(k.litterOld, clamp01(leaf.dead));
    }
    // Gray-green, light young green when new, yellowing then brown, then gray and dead.
    const colour = k.leaf.clone();
    colour.lerp(k.leafYoung, clamp01(leaf.newGrowth) * (leaf.young ? 0.9 : 0.6));
    colour.lerp(k.leafYellow, clamp01(leaf.senescence) * 0.8);
    colour.lerp(k.leafBrown, clamp01(leaf.senescence - 0.5) * 1.2);
    colour.lerp(k.leafDead, clamp01(leaf.dead));
    return colour;
  }

  #setAxis(axis, phenology) {
    const segment = new THREE.Object3D();
    let written = 0;
    const last = axis.points.length - 1;
    const hasBody = axis.spikeFrom !== undefined;
    // The part of the axis below the spike is drawn in the coarse sections, as before.
    const stemEnd = hasBody ? Math.max(0, Math.floor(axis.spikeFrom * last - 1e-9)) : last;
    for (let index = 0; index < stemEnd; index += STEM_SECTION_STRIDE) {
      const endIndex = Math.min(index + STEM_SECTION_STRIDE, stemEnd);
      const start = vector(axis.points[index]);
      const end = vector(axis.points[endIndex]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      const sourceRadius = axis.radii[Math.min(index, axis.radii.length - 1)];
      composeSegmentMatrix(segment, start, end, Math.max(0.0005, sourceRadius * axis.radiusScale));
      this._writeInstance(
        'stems',
        this.#identity(`${axis.id}:segment:${index}`, 'stem-segment'),
        segment.matrix,
        this.#stemColour(axis, phenology, index / last),
      );
      written += 1;
    }
    if (!hasBody) return written;
    // The spike body: a gray-green column that narrows to its tip, darker where the buds are
    // still closed, brown once dry. It stands for the calyces, buds and capsules, which are not drawn.
    const on = (f) => {
      const at = clamp01(f) * last;
      const k = Math.min(last - 1, Math.floor(at));
      return vector(axis.points[k]).lerp(vector(axis.points[k + 1]), at - k);
    };
    const k_ = this.#colours;
    const dry = (c) =>
      axis.cohort === 'dry'
        ? k_.spikeDry.clone().lerp(k_.spikeWeathered, clamp01(axis.weathering * 0.8))
        : c.clone().lerp(k_.spikeDry, clamp01(phenology.dryProgress * 0.9));
    const from = stemEnd / last;
    const span = Math.max(1e-6, 1 - axis.spikeFrom);
    // Break points as fractions of the spike, 0 at the first flower and 1 at the tip.
    // The same cuts at every band: a coarse band must keep the fine band's placements.
    const cuts = SPIKE_CUTS.map((cut) => Math.min(1, cut));
    const radii = [1, 1.04, 1.02, 0.98, 0.9, 0.74];
    let prev = on(from);
    for (let k = 1; k < cuts.length; k += 1) {
      const here = on(axis.spikeFrom + cuts[k] * span);
      const radius = Math.max(0.0005, this.#profile.spike.bodyRadiusM * radii[k - 1]);
      // The part above the open band is where the buds are, until the band climbs past it.
      const closed = cuts[k - 1] >= (axis.openTo ?? 0);
      const budTip = k === radii.length && (axis.budding || axis.cohort === 'dry');
      const base = budTip ? k_.spikeTip : closed && axis.budding && axis.cohort !== 'dry' ? k_.spikeBudZone : k_.spikeBody;
      const ripening = budTip ? base.clone() : base.clone().lerp(k_.spikeRipe, smooth01(axis.ripeness?.[k - 1] ?? 0));
      const colour = dry(ripening);
      if (prev.distanceToSquared(here) > 1e-12) {
        composeSegmentMatrix(segment, prev, here, radius);
        this._writeInstance('stems', this.#identity(`${axis.id}:body:${k}`, 'stem-segment'), segment.matrix, colour);
        written += 1;
      }
      prev = here;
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
        new THREE.Vector3(leaf.widthM * detailScale, leaf.lengthM * detailScale, leaf.widthM * detailScale),
      ),
      this.#leafColour(leaf),
    );
  }

  #setFlower(flower, detailScale) {
    const direction = vector(flower.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, vector(flower.tangent, UP));
    const size = flower.sizeScale * detailScale;
    const wilted = flower.stage === 'faded' || flower.stage === 'capsule';
    const colour = this.#colours.white.clone();
    // A multiplier that turns the violet lobes a dry tan-brown (linear; eyeballed).
    if (wilted) colour.setRGB(0.5, 0.32, 0.05);
    // Two blue units per quantised step carry the corolla's visibility; the shader restores the tint.
    colour.b += Math.round(clamp01(wilted ? WILTED_VISIBILITY : flower.rayVisibility) * 255) * 2;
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
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale);
      visibleLeaves += 1;
      if (leaf.litter) visibleLitterLeaves += 1;
    }
    for (const flower of snapshot.flowers) {
      // Open flowers are geometry, plus every other freshly spent one under the band, wilted and
      // brown. Buds and older capsules are counted, not drawn.
      const wilted = flower.stage === 'faded' || (flower.stage === 'capsule' && flower.maturity < WILTED_MATURITY);
      if (wilted ? flower.index % 2 !== 0 : flower.stage !== 'open' && flower.stage !== 'opening') continue;
      // One rescale per band, so a coarse band is the fine band with flowers culled and the rest enlarged.
      const detailScale = this._organDetailScale(flower.id, flowerStride, flowerScale);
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
    return evaluateVerbenaModel(this.#model, {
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
   * Where the review camera looks for the close views the demo offers:
   * 'head-side' (one spike from the side), 'head-top' (the same spike from
   * above), 'flower' (one open flower) and 'leaf' (one stem leaf). The spike is the most open one on
   * the plant, a main-axis spike first; the flower is the open flower nearest
   * the middle of that spike's open ring. Returns world-space `target`, a
   * unit `offset` direction from the target to the eye and a `distance` in
   * metres, or null when the plant has no head (age 0, winter).
   */
  reviewFocus(kind = 'head-side') {
    const snapshot = this._snapshot;
    const open = new Map();
    for (const f of snapshot.flowers) {
      if (f.ball || (f.stage !== 'open' && f.stage !== 'opening')) continue;
      if (!open.has(f.headId)) open.set(f.headId, []);
      open.get(f.headId).push(f);
    }
    let best = null;
    let bestScore = 0;
    for (const head of snapshot.heads) {
      const n = open.get(head.id)?.length ?? 0;
      const score = n + (head.late ? 0 : 0.5);
      if (n > 0 && score > bestScore) {
        bestScore = score;
        best = head;
      }
    }
    if (!best) best = snapshot.heads.find((h) => !h.late) ?? snapshot.heads[0];
    if (!best) return null;
    if (kind === 'leaf') {
      const live = snapshot.leaves.filter((l) => l.kind === 'stem' && !l.litter && l.dead < 0.5);
      const pool = live.length ? live : snapshot.leaves;
      const pick = pool.reduce((a, l) => (Math.abs((l.fraction ?? 0.3) - 0.3) < Math.abs((a.fraction ?? 0.3) - 0.3) ? l : a), pool[0]);
      if (!pick) return null;
      const at = vector(pick.position).addScaledVector(vector(pick.direction, UP).normalize(), pick.lengthM * 0.5);
      const face = vector(pick.normal, UP).normalize();
      if (face.y < 0) face.negate();
      const offset = face.multiplyScalar(0.8).addScaledVector(UP, 0.4).normalize();
      return { target: at.toArray(), offset: offset.toArray(), distance: 0.22, near: 0.005 };
    }
    const axis = snapshot.axes.find((a) => a.id === best.axisId);
    if (!axis) return null;
    const last = axis.points.length - 1;
    const tip = vector(axis.points[last]);
    const below = vector(axis.points[Math.max(0, last - 2)]);
    const tangent = tip.clone().sub(below).normalize();
    const side = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0.3, 0, 1)).normalize();
    const flowers = open.get(best.id) ?? [];
    const ring = flowers.length
      ? flowers.reduce((sum, f) => sum.add(vector(f.position)), new THREE.Vector3()).multiplyScalar(1 / flowers.length)
      : tip.clone();
    if (kind === 'flower') {
      const pick = flowers.length
        ? flowers.reduce((a, f) => (vector(f.position).distanceTo(ring) < vector(a.position).distanceTo(ring) ? f : a))
        : null;
      const at = pick ? vector(pick.position) : ring;
      const facing = pick ? vector(pick.direction, UP).normalize() : UP.clone();
      const offset = facing.clone().multiplyScalar(0.85).addScaledVector(tangent, 0.35).normalize();
      return { target: at.clone().addScaledVector(facing, 0.0035).toArray(), offset: offset.toArray(), distance: 0.035, near: 0.002 };
    }
    if (kind === 'head-top') {
      // Almost straight down: the orbit controls keep the eye a few degrees off vertical.
      const target = ring.clone().lerp(tip, 0.4);
      const offset = new THREE.Vector3(0, 1, 0).addScaledVector(side, 0.16).normalize();
      return { target: target.toArray(), offset: offset.toArray(), distance: 0.09, near: 0.003 };
    }
    // Side: centred on the upper spike, the open ring and the tip cluster in frame.
    const target = ring.clone().lerp(tip, 0.3);
    const offset = side.clone().addScaledVector(tangent, -0.08).normalize();
    return { target: target.toArray(), offset: offset.toArray(), distance: 0.2, near: 0.003 };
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
      type: 'Verbena',
      plantId: this._plantId,
      species: this.#profile.species,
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

export default Verbena;
