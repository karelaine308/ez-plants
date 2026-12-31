import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { keyedRandom } from '../../keyed-random.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import { AMERICANA_PROFILE } from './americana.js';
import {
  PLATE_GREEN,
  createAlumrootBladeGeometry,
  createAlumrootFlowerGeometry,
  createAlumrootLeafPlate,
} from './geometry.js';
import { createAmericanaModel, evaluateAmericanaModel } from './model.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'flowers']);
const SEGMENTS = AMERICANA_PROFILE.stem.mainAxisSections;
const BRANCHES = AMERICANA_PROFILE.stem.branchesPerSpray;
/** Silver marbling strength differs from plant to plant: three plates. */
const SILVER_LEVELS = Object.freeze([
  Object.freeze({ silver: 0.28, dusky: true }),
  Object.freeze({ silver: 0.42, dusky: false }),
  Object.freeze({ silver: 0.6, dusky: false }),
]);

/** The flowers are thinned at distance but never enlarged (the owner: no bigger than the sourced size). */
const DEFAULT_LOD_LEVELS = Object.freeze([
  Object.freeze({ distance: 0, detail: Object.freeze({ organLevel: 0 }) }),
  Object.freeze({ distance: 6, hysteresis: 0.1, detail: Object.freeze({ leafStride: 2, leafScale: 1.3, organLevel: 1 }) }),
  Object.freeze({ distance: 11, hysteresis: 0.12, detail: Object.freeze({ leafStride: 4, leafScale: 1.7, organLevel: 2 }) }),
]);

const STEM_TAPER = 0.85;
function createTaperedStem({ sides }) {
  const geometry = new THREE.CylinderGeometry(STEM_TAPER, 1, 1, sides, 1, true);
  geometry.translate(0, 0.5, 0);
  return geometry;
}

const FLOWER_MORPH_VERSION = 'heuchera-stamen-morph-v1';

/**
 * Stamens show only on open flowers: their vertices (`magnusRay` 1) close to
 * the flower's axis unless instance blue carries ray visibility. Red carries a
 * head flag and blue two units per visibility step, the contract shared with
 * the WebGPU field's ray morph; each channel's remainder modulo two is the tint.
 */
function installFlowerMorph(material) {
  const previousCompile = material.onBeforeCompile.bind(material);
  const previousCacheKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float magnusRay;')
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 alumrootTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 alumrootTint = getColorTexture().rgb;
#else
  vec3 alumrootTint = vec3(3.0, 1.0, 511.0);
#endif
#if defined(USE_INSTANCING_COLOR) || defined(USE_INSTANCING_COLOR_INDIRECT)
  vColor.r *= mod(alumrootTint.r, 2.0) / max(alumrootTint.r, 0.000001);
  vColor.b *= mod(alumrootTint.b, 2.0) / max(alumrootTint.b, 0.000001);
#endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#if defined(USE_INSTANCING_COLOR)
  float alumrootStamens = clamp(floor(instanceColor.b * 0.5) / 255.0, 0.0, 1.0);
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  float alumrootStamens = clamp(floor(getColorTexture().b * 0.5) / 255.0, 0.0, 1.0);
#else
  float alumrootStamens = 1.0;
#endif
  transformed.xz *= mix(1.0, alumrootStamens, magnusRay);`,
      );
  };
  material.customProgramCacheKey = () => `${previousCacheKey()}|${FLOWER_MORPH_VERSION}`;
  material.needsUpdate = true;
  return setInstanceDeformation(material, MAGNUS_HEAD_DEFORMATION);
}

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

/**
 * Summer tints show the plate as painted, a little dimmed for the review light.
 * Autumn and winter tints are divided by about the blade's mean silver lift, so
 * the named colour is what the whole leaf averages.
 */
const SUMMER_MEAN = Object.freeze([1.3, 1.24, 1.28]);
const COOL_MEAN = Object.freeze([1.7, 1.48, 1.9]);

const plateTint = new THREE.Color(...PLATE_GREEN);

/**
 * Heuchera americana, American alumroot.
 *
 * A clump of long-stalked, lobed, silver-marbled leaves in a low dome, with thin
 * stalks of tiny greenish bells above it in May and June. Herbaceous: the leaf
 * stalks, flower stalks and side branches are the `stems` instance kind, each
 * blade is one card of a marbled outline plate and each flower one small mesh.
 */
export class Heuchera extends PlantRenderer {
  #model;
  #colours;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? AMERICANA_PROFILE.cultivar;
    if (cultivar !== AMERICANA_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const seed = options.seed ?? 1836;
    const silver = SILVER_LEVELS[Math.floor(keyedRandom(seed, 'silver') * SILVER_LEVELS.length)];
    const leafPlate = sharedTexture('heuchera/leaf-plate', silver, createAlumrootLeafPlate);
    super({
      profile: AMERICANA_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Heuchera',
      detailStrideSalt: 'heuchera-americana-detail',
      plantId: options.plantId ?? `heuchera:${seed}`,
      seed,
      maxYears: options.maxYears ?? AMERICANA_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 152,
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: { strength: new THREE.Vector3(0.03, 0, 0.03), frequency: 0.38, scale: 0.5, ...options.leafWind },
    });
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createAmericanaModel({ seed: this.seed, maxYears: this.maxYears });
    this.#colours = this.#readColours(AMERICANA_PROFILE.colours);
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #readColours(source) {
    const read = (hex) => new THREE.Color(hex);
    const ratio = (hex) => {
      const c = read(hex);
      const base = read(source.flowerCup);
      return new THREE.Color(c.r / base.r, c.g / base.g, c.b / base.b);
    };
    return {
      summer: read(source.leafSummer),
      shade: read(0x416032),
      fresh: read(source.leafNew),
      // Dead and cool-season tones read far brighter lit than in the photographs: dimmed here.
      autumn: source.leafAutumn.map((hex) => read(hex).multiplyScalar(0.62)),
      winter: source.leafWinter.map((hex) => read(hex).multiplyScalar(0.72)),
      litter: read(source.leafLitter).multiply(new THREE.Color().setRGB(0.6, 0.64, 0.45)),
      petiole: read(source.petiole),
      petioleCool: read(0x7a4c46),
      stalk: read(source.stalk),
      hairs: read(0xd6e0c4),
      stalkDry: read(source.stalkDry),
      flower: {
        open: new THREE.Color(1, 1, 1),
        bud: ratio(source.flowerBud),
        'capsule-green': ratio(source.capsuleGreen),
        'capsule-brown': ratio(source.capsuleBrown),
      },
    };
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: 'Heuchera_Americana_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'heuchera-americana-leaves',
    });
    leaf.surface.roughness = 0.97;
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    const flower = installFlowerMorph(
      keepAuthoredNormalsOnBackFaces(
        // A little self-light, so a bell turned from the sun is not a black fleck.
        this._material({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, metalness: 0, emissive: 0x42472a }),
      ),
    );
    this._materials = {
      stem: this._material({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      flower,
    };
  }

  #buildStableGraph() {
    const counts = this._emptyInstanceCounts();
    for (const stalk of this.#model.stalks) {
      counts.stems += SEGMENTS + BRANCHES;
      counts.flowers += stalk.flowers.length;
    }
    // This year's leaf and last year's, each with a two-segment stalk.
    counts.leaves += this.#model.leafSlots.length * 2;
    counts.stems += this.#model.leafSlots.length * 6;
    this._sizeInstancePool({ historicalCounts: counts, annualOrganCounts: new Map(), unknownYearCounts: { ...counts } });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Heuchera_Stalks',
      geometries: [
        this._sharedGeometry('heuchera/stem-taper', { sides: 3 }, createTaperedStem),
        this._stemCardGeometry(),
        this._stemCardGeometry(),
      ],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Heuchera_Leaves',
      geometries: [false, true, true].map((flat, level) =>
        this._sharedGeometry(`heuchera/blade-${level}`, { flat }, createAlumrootBladeGeometry),
      ),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('flowers', {
      name: 'Heuchera_Flowers',
      geometries: [0, 1, 2].map((level) =>
        this._sharedGeometry(`heuchera/flower-${level}`, { level }, createAlumrootFlowerGeometry),
      ),
      material: this._materials.flower,
      group: this._flowerGroup,
      receivesShadow: false,
    });
  }

  #identity(organId, kind) {
    let identity = this._runtime.identities.get(organId);
    if (!identity) {
      identity = this._renderIdentity(organId, kind);
      this._runtime.identities.set(organId, identity);
    }
    return identity;
  }

  #leafColour(tone) {
    const c = this.#colours;
    const colour = c.summer.clone().lerp(c.shade, tone.hue);
    colour.lerp(c.fresh, clamp01(tone.newness));
    // Some leaves turn only part way, so autumn is a mottle and not a patchwork.
    colour.lerp(c.autumn[tone.autumnIndex], clamp01(tone.autumn) * clamp01(0.35 + tone.hue * 0.9));
    colour.lerp(c.winter[tone.winterIndex], clamp01(tone.winter));
    colour.lerp(c.litter, clamp01(tone.dead));
    const cool = clamp01(Math.max(tone.autumn, tone.winter, tone.newness));
    for (const [i, key] of ['r', 'g', 'b'].entries()) {
      const mean = THREE.MathUtils.lerp(SUMMER_MEAN[i], COOL_MEAN[i], cool);
      colour[key] *= tone.tint / (plateTint[key] * mean);
    }
    return colour;
  }

  #stemColour(axis) {
    const c = this.#colours;
    if (axis.kind === 'petiole') {
      const { autumn, winter, newness } = axis.tone;
      return c.petiole.clone().lerp(c.petioleCool, clamp01(Math.max(autumn, winter, newness) * 0.8)).lerp(c.stalkDry, clamp01(axis.dry));
    }
    const colour = c.stalk.clone();
    // Hair-thin side branches catch the light; a little paler so they do not read as black thorns.
    // The white hairs give the whole stalk a soft pale cast.
    colour.lerp(c.hairs, axis.kind === 'branch' ? 0.15 : 0.12);
    return colour.lerp(c.stalkDry, clamp01(axis.dry));
  }

  #setAxis(axis) {
    const level = this._detail.organLevel;
    // At the far band the leaf stalks and side branches are below a pixel.
    if (level >= 2 && axis.kind !== 'main') return 0;
    const segment = new THREE.Object3D();
    const colour = this.#stemColour(axis);
    let written = 0;
    for (let i = 0; i < axis.points.length - 1; i += 1) {
      const start = vector(axis.points[i]);
      const end = vector(axis.points[i + 1]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      composeSegmentMatrix(segment, start, end, axis.radii[Math.min(i, axis.radii.length - 1)]);
      this._writeInstance('stems', this.#identity(`${axis.id}:segment:${i}`, 'stem-segment'), segment.matrix, colour);
      written += 1;
    }
    return written;
  }

  #setLeaf(leaf, detailScale) {
    const direction = vector(leaf.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, vector(leaf.normal, UP).normalize());
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, leaf.roll));
    this._writeInstance(
      'leaves',
      this.#identity(leaf.id, 'leaf'),
      new THREE.Matrix4().compose(
        vector(leaf.position),
        quaternion,
        new THREE.Vector3(leaf.widthM * detailScale, leaf.lengthM * detailScale, leaf.depthM * detailScale),
      ),
      this.#leafColour(leaf.tone),
    );
  }

  #setFlower(flower, detailScale) {
    const quaternion = new THREE.Quaternion().setFromUnitVectors(DOWN, vector(flower.direction).normalize());
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, flower.spin));
    const size = flower.scale * detailScale;
    const bud = flower.stage === 'bud';
    const colour = this.#colours.flower[flower.stage].clone();
    colour.r += 2;
    colour.b += Math.round(clamp01(flower.rayVisibility) * 255) * 2;
    this._writeInstance(
      'flowers',
      this.#identity(flower.id, 'flower'),
      new THREE.Matrix4().compose(
        vector(flower.position),
        quaternion,
        // A bud is a squat round ball.
        new THREE.Vector3(size * (bud ? 1.1 : 1), size * (bud ? 0.75 : 1), size * (bud ? 1.1 : 1)),
      ),
      colour,
    );
  }

  _applySnapshot(snapshot) {
    this._instancePool.beginFrame();
    this._instancePool.suppress(this._detail.dropKinds);
    let visibleStems = 0;
    let visibleAxes = 0;
    let stemSegments = 0;
    let visibleLeaves = 0;
    let visibleLitterLeaves = 0;
    let visibleFlowers = 0;
    let visibleFlowerBuds = 0;
    let visibleGreenCapsules = 0;
    let visibleCapsules = 0;

    const drawnLeaves = new Set();
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      drawnLeaves.add(leaf.id);
      this.#setLeaf(leaf, detailScale);
      visibleLeaves += 1;
      if (leaf.litter) visibleLitterLeaves += 1;
    }
    for (const axis of snapshot.axes) {
      if (axis.kind === 'petiole' && !drawnLeaves.has(axis.leafId)) continue;
      visibleAxes += 1;
      if (axis.kind === 'main') visibleStems += 1;
      stemSegments += this.#setAxis(axis);
    }
    for (const flower of snapshot.flowers) {
      // Thinned with distance, never enlarged.
      const detailScale = this._organDetailScale(flower.id, this._detail.leafStride >= 4 ? 3 : this._detail.leafStride, 1);
      if (detailScale <= 0) continue;
      this.#setFlower(flower, detailScale);
      if (flower.stage === 'open') visibleFlowers += 1;
      else if (flower.stage === 'bud') visibleFlowerBuds += 1;
      else {
        visibleCapsules += 1;
        if (flower.stage === 'capsule-green') visibleGreenCapsules += 1;
      }
    }
    this._instancePool.commitFrame();
    this._renderStats = {
      visibleShoots: visibleStems,
      visibleStems,
      visibleAxes,
      stemSegments,
      visibleLeaves,
      visibleLitterLeaves,
      visibleHeads: snapshot.heads.length,
      visibleFlowers,
      visibleFlowerBuds,
      visibleBuds: visibleFlowerBuds,
      visibleGreenCapsules,
      visibleCapsules,
      visibleFadedHeads: snapshot.stats.visibleFadedHeads,
      visibleSeedHeads: snapshot.stats.visibleSeedHeads,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateAmericanaModel(this.#model, {
      ageYears: this.ageYears,
      dayOfYear: this.dayOfYear,
      events: this._events,
      seasonProfile: this.seasonProfile,
      offsetDays: this.offsetDays,
    });
  }

  /**
   * Close views for review: `leaf` looks square at one upper blade, `stalk` at
   * one flower spray from the front, `flower` at a few bells on one branch.
   */
  reviewFocus(kind = 'leaf') {
    const snapshot = this._snapshot;
    if (kind === 'leaf') {
      const live = snapshot.leaves.filter((l) => !l.litter && l.widthM > 0.05 && l.tone.newness < 0.2);
      if (!live.length) return null;
      // A front leaf with nothing lying over it and no flower stalk in the way.
      const centre = (l) => vector(l.position).addScaledVector(vector(l.direction, UP).normalize(), l.lengthM * 0.26);
      const view = (l) => vector(l.normal, UP).add(new THREE.Vector3(0, 0, 0.35)).normalize();
      const score = (l) => {
        const at = centre(l);
        const toward = view(l);
        let covering = 0;
        for (const other of snapshot.leaves) {
          if (other === l) continue;
          const gap = centre(other).sub(at);
          const along = gap.dot(toward);
          if (along > 0.004 && gap.addScaledVector(toward, -along).length() < 0.09) covering += 1;
        }
        return l.position.z - 0.4 * covering;
      };
      const pick = live.reduce((best, l) => (score(l) > score(best) ? l : best));
      const at = centre(pick);
      const offset = view(pick);
      return { target: at.toArray(), offset: offset.toArray(), distance: pick.lengthM * 2.9 };
    }
    const heads = snapshot.heads.filter((h) => (kind === 'flower' ? h.openFlowers > 0 : h.flowers > 0));
    if (!heads.length) return null;
    const pick = heads.reduce((best, h) => (h.position.z + h.openFlowers * 0.001 > best.position.z + best.openFlowers * 0.001 ? h : best));
    if (kind === 'flower') return this.#bellFocus();
    return {
      target: [pick.position.x, pick.position.y - pick.lengthM * 0.5, pick.position.z],
      offset: [0, 0.08, 1],
      distance: pick.lengthM * 1.5,
    };
  }

  /**
   * One open bell with nothing in front of it: of the bells on the front half of
   * the plant, and twelve sides to look from, the pair with the fewest flowers
   * and stalks between bell and camera.
   */
  #bellFocus() {
    const snapshot = this._snapshot;
    const open = snapshot.flowers.filter((f) => f.stage === 'open' && f.position.z > 0);
    if (!open.length) return null;
    const centre = (f) => vector(f.position).addScaledVector(vector(f.direction).normalize(), f.lengthM * 0.6);
    const flowers = snapshot.flowers.map((f) => ({ id: f.id, at: centre(f) }));
    const stalks = snapshot.axes.filter((a) => a.kind === 'main').map((a) => a.points.map((p) => vector(p)));
    const hidden = (bell, at, toward) => {
      let count = 0;
      const gap = new THREE.Vector3();
      for (const other of flowers) {
        if (other.id === bell.id) continue;
        const along = gap.subVectors(other.at, at).dot(toward);
        if (along > 0.001 && gap.addScaledVector(toward, -along).length() < 0.005) count += 1;
      }
      const end = at.clone().addScaledVector(toward, 0.04);
      const line = new THREE.Line3();
      const on = new THREE.Vector3();
      for (const points of stalks) {
        for (let i = 1; i < points.length; i += 1) {
          line.set(points[i - 1], points[i]);
          for (const step of [0, 0.25, 0.5, 0.75]) {
            const probe = at.clone().lerp(end, step);
            if (line.closestPointToPoint(probe, true, on).distanceTo(probe) < 0.0035) count += 3;
          }
        }
      }
      return count;
    };
    let best = null;
    for (const flower of open) {
      const at = centre(flower);
      // Sides facing the front of the bed, so the rest of the plant is behind.
      for (let k = -5; k <= 5; k += 1) {
        const toward = new THREE.Vector3(Math.sin(k * 0.22), 0.1, Math.cos(k * 0.22)).normalize();
        const score = hidden(flower, at, toward) - at.z;
        if (!best || score < best.score) best = { score, at, toward };
        if (best.score <= -at.z && best.at === at) break;
      }
    }
    return { target: best.at.toArray(), offset: best.toward.toArray(), distance: 0.035 };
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
      type: 'Heuchera',
      plantId: this._plantId,
      species: AMERICANA_PROFILE.species,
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

export default Heuchera;
