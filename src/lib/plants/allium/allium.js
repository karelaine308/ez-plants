import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { makeBasisQuaternion, vector } from '../../plant-transforms.js';
import {
  ANTHER_RADIUS_M,
  FLOWER_LILAC,
  createOnionBladeGeometry,
  createOnionFlowerGeometry,
  createOnionStemGeometry,
} from './geometry.js';
import { CERNUUM_PROFILE } from './cernuum.js';
import { PEDICEL_ARC, createCernuumModel, evaluateCernuumModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'flowers']);
const SECTIONS = CERNUUM_PROFILE.scape.shaftSections + CERNUUM_PROFILE.scape.hookSections;

const BLADE_LADDER = Object.freeze([
  Object.freeze({ segments: 4, keel: true }),
  Object.freeze({ segments: 3, keel: false }),
  Object.freeze({ segments: 2, keel: false }),
]);
const FLOWER_LADDER = Object.freeze([Object.freeze({ rung: 0 }), Object.freeze({ rung: 1 }), Object.freeze({ rung: 2 })]);

const DEFAULT_LOD_LEVELS = Object.freeze([
  Object.freeze({ distance: 0, detail: Object.freeze({ organLevel: 0 }) }),
  Object.freeze({ distance: 5, hysteresis: 0.1, detail: Object.freeze({ leafStride: 3, leafScale: 1.35, organLevel: 1 }) }),
  Object.freeze({ distance: 10, hysteresis: 0.12, detail: Object.freeze({ leafStride: 5, leafScale: 1.6, organLevel: 2 }) }),
]);

const STALK_GREEN = new THREE.Color(0x8aa862);
const STALK_DRY = new THREE.Color(0xb49c72);
const STALK_WEATHERED = new THREE.Color(0x968465);

// A bright fresh yellow-green: the owner's choice over the research's #5f8a4a.
const LEAF_GREEN = new THREE.Color(0x8db63c);
const LEAF_NEW = new THREE.Color(0xa6c94a);
const LEAF_YELLOW = new THREE.Color(0xc4b348);
const LEAF_WINTER = new THREE.Color(0x87a043);
const LEAF_LITTER = new THREE.Color(0xa8946a);
const LEAF_LITTER_OLD = new THREE.Color(0x857253);
const TIP_BROWN = new THREE.Color(0xb09a55);
const SPATHE = new THREE.Color(0xc3d49a);
const PAPERY = new THREE.Color(0xd8ccb4);

// Flower tints multiply the vertex colours (lilac petals): each is the wanted
// colour over the lilac. Red carries the stamen flag and blue the tip opening
// above 2, so red and blue tints stay below 2.
const tint = (hex) => {
  const c = new THREE.Color(hex);
  return new THREE.Color(
    Math.min(1.98, c.r / FLOWER_LILAC.r),
    c.g / FLOWER_LILAC.g,
    Math.min(1.98, c.b / FLOWER_LILAC.b),
  );
};
const FLOWER_OPEN = new THREE.Color(1, 1, 1);
const FLOWER_BUD = tint(0xdfe6cc);
const FLOWER_BUD_PINK = tint(0xdcc4d2);
const FLOWER_FADED = tint(0xd8ccb4);
const CAPSULE_GREEN = tint(0x8a9e5a);
const CAPSULE_DRY = tint(0xc9bb98);
const CAPSULE_EMPTY = tint(0xb8ab8c);

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

const FLOWER_MORPH_VERSION = 'cernuum-flower-morph-v3';

/**
 * Close the tepal tips as a flower buds or sets seed, and show the stamens only
 * on an open one. Tip opening is packed into instance blue (two units per
 * quantised step) and a stamen flag into red; each channel's remainder modulo
 * two is the real tint. The morph follows the coneflower's ray morph (rule 7
 * forbids importing it); `magnusRay` and `magnusHead` are the shared contract,
 * so the WebGPU field applies the same morph. A dry capsule (tip opening about
 * a quarter, no stamens) also turns its stalk straw and three faces black; that
 * colour touch is WebGL only.
 */
function installFlowerMorph(material, { shadowPass = false } = {}) {
  const previousCompile = material.onBeforeCompile.bind(material);
  const previousCacheKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    if (shadowPass) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <batching_pars_vertex>',
        '#include <batching_pars_vertex>\n#include <color_pars_vertex>',
      );
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n#include <color_pars_fragment>');
    } else {
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vOnionGlow;\nvarying float vOnionAnther;\nvarying vec2 vOnionCorner;')
        // Cut each anther round, and shade the inside of a bell a little so it reads as a hollow.
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  if (dot(vOnionCorner, vOnionCorner) > 1.0 && vOnionAnther > 0.5) discard;
  if (!gl_FrontFacing && vOnionAnther < 0.5) diffuseColor.rgb *= 0.8;`,
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance = mix(totalEmissiveRadiance * vOnionGlow, diffuseColor.rgb * 0.55, vOnionAnther);');
    }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float magnusRay;
attribute float magnusHead;
attribute float onionPart;${shadowPass ? '' : '\nvarying float vOnionGlow;\nvarying float vOnionAnther;\nattribute vec2 onionCorner;\nattribute float onionWidth;\nvarying vec2 vOnionCorner;'}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 onionTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 onionTint = getColorTexture().rgb;
#else
  vec3 onionTint = vec3(3.0, 1.0, 511.0);
#endif
  float onionStamens = clamp(floor(onionTint.r * 0.5), 0.0, 1.0);
  float onionOpen = clamp(floor(onionTint.b * 0.5) / 255.0, 0.0, 1.0);
  transformed.xz *= mix(1.0, onionStamens, magnusHead);
  transformed.y = mix(transformed.y, 1.0, magnusHead * (1.0 - onionStamens));
  transformed.xz *= mix(1.0, onionOpen, magnusRay);
#if ${shadowPass ? '0' : '1'}
  vColor.r *= mod(onionTint.r, 2.0) / max(onionTint.r, 0.000001);
  vColor.b *= mod(onionTint.b, 2.0) / max(onionTint.b, 0.000001);
  float onionDry = (1.0 - onionStamens) * step(abs(onionOpen - 0.25), 0.03);
  float onionEmpty = (1.0 - onionStamens) * step(abs(onionOpen - 0.2), 0.02);
  if (onionDry + onionEmpty > 0.5 && onionPart > 0.5) {
    // Straw stalks; black seed shows in the ripe capsule, pale husk once it is shed.
    vColor.rgb = onionPart < 1.5 ? vec3(0.456, 0.332, 0.168) : mix(vec3(0.584, 0.497, 0.314), vec3(0.008), onionDry);
  }
  // A little glow keeps the bells lilac in shade; only live petals take it.
  vOnionGlow = (onionPart > 0.5 || magnusHead > 0.5) ? 0.0 : onionStamens;
  // Anthers and filaments light themselves a little, so they never read dark from behind.
  vOnionAnther = magnusHead;
  vOnionCorner = onionCorner;
#endif`,
      );
    if (!shadowPass) {
      // Flower stalks turn their flat side to the camera. Anthers face it too,
      // so each is a round dot from any side and never under about two pixels.
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
#ifdef USE_INSTANCING
  if (dot(onionCorner, onionCorner) > 0.0 && onionStamens > 0.5) {
    vec4 onionCentre = modelViewMatrix * instanceMatrix * vec4(transformed - vec3(onionCorner * ${ANTHER_RADIUS_M}, 0.0), 1.0);
    float onionRadius = max(${ANTHER_RADIUS_M} * length(instanceMatrix[0].xyz), 0.0009 * -onionCentre.z);
    mvPosition = onionCentre + vec4(onionCorner * onionRadius, 0.0, 0.0);
    gl_Position = projectionMatrix * mvPosition;
  }
  if (onionWidth != 0.0) {
    mat4 onionToView = modelViewMatrix * instanceMatrix;
    vec4 onionSpine = onionToView * vec4(transformed - vec3(onionWidth, 0.0, 0.0), 1.0);
    vec3 onionAcross = cross(mat3(onionToView) * vec3(0.0, 1.0, position.z > 0.002 ? -0.8 : -0.25), -onionSpine.xyz);
    float onionHalf = abs(onionWidth) * length(instanceMatrix[0].xyz);
    mvPosition = onionSpine + vec4(normalize(onionAcross) * sign(onionWidth) * onionHalf, 0.0);
    gl_Position = projectionMatrix * mvPosition;
  }
#endif`,
      );
    }
  };
  material.customProgramCacheKey = () => `${previousCacheKey()}|${FLOWER_MORPH_VERSION}|${shadowPass ? 'shadow' : 'surface'}`;
  material.needsUpdate = true;
  return setInstanceDeformation(material, MAGNUS_HEAD_DEFORMATION);
}

/** Yellow-brown leaf tips from mid summer: one uniform per plant. */
function installTipBrown(material, uniform) {
  const previousCompile = material.onBeforeCompile.bind(material);
  const previousCacheKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    shader.uniforms.uOnionTip = uniform;
    shader.uniforms.uOnionTipColour = { value: TIP_BROWN };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vOnionAlong;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vOnionAlong = uv.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vOnionAlong;\nuniform float uOnionTip;\nuniform vec3 uOnionTipColour;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb, uOnionTipColour, uOnionTip * smoothstep(0.72, 0.9, vOnionAlong));',
      );
  };
  material.customProgramCacheKey = () => `${previousCacheKey()}|cernuum-tip-v1`;
  material.needsUpdate = true;
  return material;
}

/**
 * Allium cernuum, nodding onion.
 *
 * A clump of flat strap leaves from one tight base, under leafless stalks that
 * each bend into a hook and hang a loose half globe of small bells. No wood:
 * the stalks are the `stems` instance kind, the leaves (with the bud spathes
 * and fallen litter) one blade card, and every flower one instance on its own
 * short stalk.
 */
export class Allium extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? CERNUUM_PROFILE.cultivar;
    if (cultivar !== CERNUUM_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    super({
      profile: CERNUUM_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Allium',
      detailStrideSalt: 'allium-cernuum-detail',
      plantId: options.plantId ?? `allium-cernuum:${options.seed ?? 1756}`,
      seed: options.seed ?? 1756,
      maxYears: options.maxYears ?? CERNUUM_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 213,
      assets: options.assets ?? {},
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.025, 0, 0.025),
        frequency: 0.4,
        scale: 0.5,
        ...options.leafWind,
      },
    });
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createCernuumModel({ seed: this.seed, maxYears: this.maxYears });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; the stalks are instances, so the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: 'Allium_Cernuum_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      vertexColors: true,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'allium-cernuum-leaves',
    });
    leaf.surface.roughness = 0.65;
    this._protect('_tipBrown');
    this._tipBrown = { value: 0 };
    installTipBrown(leaf.surface, this._tipBrown);
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    const flower = installFlowerMorph(
      keepAuthoredNormalsOnBackFaces(
        this._material({
          color: 0xffffff,
          vertexColors: true,
          side: THREE.DoubleSide,
          roughness: 0.75,
          metalness: 0,
          emissive: 0x9a6c9c,
          emissiveIntensity: 0.38,
        }),
      ),
    );
    const shadow = (Class, name, extra = {}) =>
      this._resources.trackMaterial(installFlowerMorph(new Class({ name, side: THREE.DoubleSide, ...extra }), { shadowPass: true }));
    this._materials = {
      stem: this._material({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      flower,
      flowerDepth: shadow(THREE.MeshDepthMaterial, 'Allium_Flower_Depth', { depthPacking: THREE.RGBADepthPacking }),
      flowerDistance: shadow(THREE.MeshDistanceMaterial, 'Allium_Flower_Distance'),
    };
  }

  #buildStableGraph() {
    const model = this.#model;
    const flowers = model.scapes.reduce((total, scape) => total + scape.florets.length, 0);
    const counts = {
      // This year's stalks and last year's never stand on the same day, but the bound is safe.
      stems: model.scapes.length * SECTIONS * 2,
      // Each slot: this year's blade or litter and last year's; each stalk: up to three bracts, twice.
      leaves: model.slots.length * 2 + model.scapes.length * 6,
      flowers: flowers * 2,
    };
    // Bound the pools by what one age can show, not the whole horizon (the clump holds from age 5).
    this._sizeInstancePool({ historicalCounts: { ...counts }, annualOrganCounts: new Map(), unknownYearCounts: { ...counts } });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Allium_Scapes',
      geometries: [
        this._sharedGeometry('allium/stem', { sides: 3 }, createOnionStemGeometry),
        this._stemCardGeometry(),
        this._stemCardGeometry(),
      ],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Allium_Leaves',
      geometries: BLADE_LADDER.map((rung, level) => this._sharedGeometry(`allium/blade-${level}`, rung, createOnionBladeGeometry)),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('flowers', {
      name: 'Allium_Umbels',
      geometries: FLOWER_LADDER.map((rung) => this._sharedGeometry(`allium/flower-${rung.rung}`, rung, createOnionFlowerGeometry)),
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

  #setAxis(axis) {
    const shaft = CERNUUM_PROFILE.scape.shaftSections;
    const planeNormal = vector(axis.planeNormal);
    const colour = STALK_GREEN.clone().lerp(STALK_DRY, clamp01(axis.dry)).lerp(STALK_WEATHERED, clamp01(axis.weathering) * 0.7);
    let written = 0;
    for (let index = 0; index < axis.points.length - 1; index += 1) {
      const start = vector(axis.points[index]);
      const end = vector(axis.points[index + 1]);
      const length = start.distanceTo(end);
      if (length <= 1e-6) continue;
      // A hair of overlap closes the wedge between bent segments.
      end.addScaledVector(end.clone().sub(start).divideScalar(length), axis.radiusM * 0.3);
      // Slightly stouter at the base, even around the hook.
      const radius = axis.radiusM * (1.2 - 0.35 * Math.min(1, index / shaft));
      const along = end.clone().sub(start);
      const span = along.length();
      const matrix = new THREE.Matrix4().compose(
        start,
        makeBasisQuaternion(along.divideScalar(span), planeNormal),
        new THREE.Vector3(radius, span, radius),
      );
      this._writeInstance('stems', this.#identity(`${axis.id}:segment:${index}`, 'stem-segment'), matrix, colour);
      written += 1;
    }
    return written;
  }

  #bladeColour(leaf) {
    if (leaf.tone === 'spathe') return SPATHE.clone();
    if (leaf.tone === 'papery') return PAPERY.clone();
    const tone = leaf.tone;
    if (tone.litter) return LEAF_LITTER.clone().lerp(LEAF_LITTER_OLD, clamp01(tone.ageing));
    return LEAF_GREEN.clone()
      .lerp(LEAF_NEW, clamp01(tone.newness))
      .lerp(LEAF_YELLOW, clamp01(tone.yellow))
      .lerp(LEAF_WINTER, clamp01(tone.winter));
  }

  #setBlade(leaf, detailScale) {
    const direction = vector(leaf.direction, UP).normalize();
    const normal = vector(leaf.normal, new THREE.Vector3(0, 0, 1)).normalize();
    const quaternion = makeBasisQuaternion(direction, normal);
    if (leaf.roll) quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, leaf.roll));
    this._writeInstance(
      'leaves',
      this.#identity(leaf.id, leaf.kind === 'basal' ? 'leaf' : 'bract'),
      new THREE.Matrix4().compose(
        vector(leaf.position),
        quaternion,
        new THREE.Vector3(leaf.widthM * detailScale, leaf.lengthM * detailScale, leaf.depthM * detailScale),
      ),
      this.#bladeColour(leaf),
    );
  }

  #flowerColour(flower) {
    switch (flower.stage) {
      case 'bud':
        return FLOWER_BUD.clone().lerp(FLOWER_BUD_PINK, flower.size > 0.7 ? 0.5 : 0.15);
      case 'open':
        return FLOWER_OPEN.clone();
      case 'faded':
        return FLOWER_OPEN.clone().lerp(FLOWER_FADED, clamp01(0.35 + flower.maturity));
      case 'capsule':
        return CAPSULE_GREEN.clone().lerp(CAPSULE_DRY, clamp01(flower.maturity) * 0.7);
      case 'dry':
        return CAPSULE_DRY.clone();
      default:
        return CAPSULE_EMPTY.clone();
    }
  }

  #setFlower(flower) {
    const direction = vector(flower.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, vector(flower.normal, UP));
    const colour = this.#flowerColour(flower);
    if (flower.stamens) colour.r += 2;
    // Empty winter capsules sit at 0.2 so only a ripe dry one shows black seed.
    const opening = flower.stage === 'empty' ? 0.2 : flower.ray;
    colour.b += Math.round(clamp01(opening) * 255) * 2;
    const size = flower.size;
    this._writeInstance(
      'flowers',
      this.#identity(`${flower.id}${flower.stage === 'empty' ? ':old' : ''}`, 'flower'),
      new THREE.Matrix4().compose(
        // The geometry's flower stalk starts off its axis: put that start on the umbel centre.
        vector(flower.position).sub(new THREE.Vector3(0, PEDICEL_ARC.start.y, PEDICEL_ARC.start.z).multiplyScalar(size).applyQuaternion(quaternion)),
        quaternion,
        new THREE.Vector3(size, size, size),
      ),
      colour,
    );
  }

  _applySnapshot(snapshot) {
    this._instancePool.beginFrame();
    this._instancePool.suppress(this._detail.dropKinds);
    const day = snapshot.dayOfYear;
    const calendar = snapshot.phenology.calendar;
    this._tipBrown.value = day < calendar.leafEmergenceStart
      ? 0.8
      : THREE.MathUtils.smoothstep(day, calendar.tipBrownStart, calendar.tipBrownEnd) * 0.9;

    let stemSegments = 0;
    for (const axis of snapshot.axes) stemSegments += this.#setAxis(axis);
    let visibleLeaves = 0;
    let visibleLitterLeaves = 0;
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setBlade(leaf, detailScale);
      visibleLeaves += 1;
      if (leaf.litter) visibleLitterLeaves += 1;
    }
    // Bracts and flowers survive every band: the umbels are the plant.
    for (const bract of snapshot.bracts) this.#setBlade(bract, this._organDetailScale(bract.id, 1, this._detail.leafScale));
    for (const flower of snapshot.florets) this.#setFlower(flower);
    this._instancePool.commitFrame();
    const stats = snapshot.stats;
    this._renderStats = {
      visibleStems: stats.visibleStems,
      visibleShoots: stats.visibleStems,
      stemSegments,
      visibleLeaves,
      visibleLitterLeaves,
      flowerInstances: snapshot.florets.length,
      ...this._drawCallStats(),
    };
  }

  /**
   * Close camera poses on one umbel, for the review page: the tallest open one,
   * or the tallest of any stage. Returns null when no umbel stands.
   */
  reviewFocus(name) {
    const heads = this._snapshot?.heads ?? [];
    const pool = heads.some((h) => h.openFlowers > 0) ? heads.filter((h) => h.openFlowers > 0) : heads;
    if (pool.length === 0) return null;
    const head = pool.reduce((best, h) => (h.position.y > best.position.y ? h : best));
    const axis = this._snapshot.axes.find((entry) => entry.id === head.axisId);
    // Look across the plane of the hook, so its bend shows.
    const tip = head.position;
    const across = vector(axis.planeNormal);
    const offset = name === 'head-top' ? [0.02, 1, 0.02] : [across.x, 0.12, across.z];
    return {
      target: [tip.x, tip.y - 0.006, tip.z],
      offset,
      distance: name === 'head' ? 0.3 : 0.17,
      near: 0.003,
    };
  }

  _evaluate() {
    return evaluateCernuumModel(this.#model, {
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
      crown: this._snapshot.crown,
      dimensions: this._snapshot.dimensions,
      phenology: this._snapshot.phenology,
      careHints: this._snapshot.careHints,
    };
  }

  serialize() {
    return {
      schemaVersion: 1,
      type: 'Allium',
      plantId: this._plantId,
      species: CERNUUM_PROFILE.species,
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

export default Allium;
