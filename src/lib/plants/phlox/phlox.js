import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import { createDrape, drapeSnapshot } from './drape.js';
import { CARD_CELLS, CARD_CELL_COUNT, createCardGeometry, createCardTexture, createShootGeometry } from './geometry.js';
import { createPhloxModel, evaluatePhloxModel } from './model.js';
import { SUBULATA_PROFILE } from './subulata.js';

/** Species this folder can draw. A new phlox adds its profile here. */
const SPECIES = Object.freeze({ subulata: SUBULATA_PROFILE });
const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['shoots', 'flowers']);
const STEM_SEGMENTS = 4;
/** Drawn width of a stem card: the strip fills about a third of it. */
const STEM_CARD_M = 0.0045;

/** Near: 24 fine needle blades and a stem (25 triangles); then 10 and 5 broader ones. */
const SHOOT_LADDER = Object.freeze([
  Object.freeze({ leaves: 24, width: 0.029 }),
  Object.freeze({ leaves: 10, width: 0.07 }),
  Object.freeze({ leaves: 5, width: 0.12 }),
]);

const DEFAULT_LOD_LEVELS = Object.freeze([
  Object.freeze({ distance: 0, detail: Object.freeze({ organLevel: 0 }) }),
  Object.freeze({ distance: 5, hysteresis: 0.1, detail: Object.freeze({ leafStride: 2, leafScale: 1.35, organLevel: 1 }) }),
  Object.freeze({ distance: 10, hysteresis: 0.12, detail: Object.freeze({ leafStride: 4, leafScale: 1.75, organLevel: 2 }) }),
]);

// The shoot's vertex shade averages about 0.85 and faces tilt away from the key light.
const LEAF_BOOST = 0.8;
/** The warm key light turns the mat yellow, so leaf tints lean a little cool. */
const LEAF_COOL = new THREE.Color(0.86, 0.95, 1);
/** Flower stalks, reddish brown. */
const STALK_COLOUR = '#8a5446';
const CARD_VARIANT_VERSION = 'phlox-card-cells-v1';

/**
 * One card texture, many organs: whole multiples of two in instance red pick
 * the cell; the remainder is the real tint.
 */
function installCardCells(material) {
  const previousCompile = material.onBeforeCompile.bind(material);
  const previousCacheKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `#include <color_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 cardTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 cardTint = getColorTexture().rgb;
#else
  vec3 cardTint = vec3(1.0);
#endif
  float cardShift = floor(cardTint.r * 0.5) / ${CARD_CELL_COUNT}.0;
#ifdef USE_MAP
  vMapUv.x += cardShift;
#endif
#ifdef USE_EMISSIVEMAP
  vEmissiveMapUv.x += cardShift;
#endif
#if defined(USE_INSTANCING_COLOR) || defined(USE_INSTANCING_COLOR_INDIRECT)
  vColor.r *= mod(cardTint.r, 2.0) / max(cardTint.r, 0.000001);
#endif`,
    );
  };
  material.customProgramCacheKey = () => `${previousCacheKey()}|${CARD_VARIANT_VERSION}`;
  material.needsUpdate = true;
  return material;
}

/** Shadow passes must cut the same cell out. */
function installCardShadowCells(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <batching_pars_vertex>', '#include <batching_pars_vertex>\n#include <color_pars_vertex>')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#if defined(USE_INSTANCING_COLOR) && defined(USE_MAP)
  vMapUv.x += floor(instanceColor.r * 0.5) / ${CARD_CELL_COUNT}.0;
#endif`,
      );
  };
  material.customProgramCacheKey = () => `${CARD_VARIANT_VERSION}|shadow`;
  return material;
}

/**
 * Mat phloxes. A low evergreen dome of needle-leaved shoot tufts, sheeted with
 * flowers in spring. Two instanced kinds and no wood: `shoots` (the tufts,
 * including straw ones) and `flowers` (one card each for flowers, buds, spent
 * flecks, stem pieces and fallen leaves).
 */
export class Phlox extends PlantRenderer {
  #model;
  #drape = null;
  #groundKey = '';

  constructor(options = {}) {
    const species = options.species ?? 'subulata';
    const profile = SPECIES[species];
    if (!profile) throw new RangeError(`Unknown phlox species: ${species}`);
    if ((options.cultivar ?? profile.cultivar) !== profile.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    super({
      profile,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Phlox',
      detailStrideSalt: 'phlox-mat-detail',
      plantId: options.plantId ?? `phlox:${options.seed ?? 1121}`,
      seed: options.seed ?? 1121,
      maxYears: options.maxYears ?? profile.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? profile.calendar.floweringPeak,
      assets: options.assets ?? {},
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      // A cushion of stiff needles barely stirs.
      leafWind: {
        strength: new THREE.Vector3(0.0015, 0, 0.0015),
        frequency: 0.4,
        scale: 0.5,
        ...options.leafWind,
      },
    });
    this.species = species;
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createPhloxModel({ profile, seed: this.seed, maxYears: this.maxYears });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; the mat has no woody mesh.
    this._createWoodMesh(this._materials.wood);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: 'Phlox_Needles',
      vertexColors: true,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'phlox-needles',
    });
    leaf.surface.roughness = 0.82;
    leaf.surface.emissive = new THREE.Color(0x0c1406);
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);

    const colours = this._profile.colours;
    this._protect('_cardTexture');
    this._cardTexture = sharedTexture(
      'phlox/card-plate',
      {
        petal: colours.petal,
        petalShade: colours.petalShade,
        eye: colours.eye,
        anther: colours.anther,
        bud: colours.bud,
        calyx: colours.calyx,
        faded: colours.straw,
      },
      createCardTexture,
    );
    const card = installCardCells(
      keepAuthoredNormalsOnBackFaces(
        this._material({
          color: 0xffffff,
          map: this._cardTexture,
          alphaTest: 0.4,
          side: THREE.DoubleSide,
          roughness: 1,
          metalness: 0,
          // A low neutral lift through the same texture, so shaded petals stay lavender.
          emissive: 0xffffff,
          emissiveMap: this._cardTexture,
          emissiveIntensity: 0.03,
        }),
      ),
    );
    card.alphaToCoverage = true;
    // Coverage still smooths the card edges, but the edge alpha must not reach the
    // canvas: a page behind it shows through there as a pale fringe.
    card.blending = THREE.CustomBlending;
    card.blendSrc = THREE.OneFactor;
    card.blendDst = THREE.ZeroFactor;
    card.blendSrcAlpha = THREE.ZeroFactor;
    card.blendDstAlpha = THREE.OneFactor;
    const shadow = { map: this._cardTexture, alphaTest: 0.4, side: THREE.DoubleSide };
    this._materials = {
      wood: this._material({ color: 0xffffff, roughness: 1 }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      card,
      cardDepth: this._resources.trackMaterial(
        installCardShadowCells(new THREE.MeshDepthMaterial({ name: 'Phlox_Card_Depth', depthPacking: THREE.RGBADepthPacking, ...shadow })),
      ),
      cardDistance: this._resources.trackMaterial(
        installCardShadowCells(new THREE.MeshDistanceMaterial({ name: 'Phlox_Card_Distance', ...shadow })),
      ),
    };
  }

  #buildStableGraph() {
    const model = this.#model;
    const flowers = model.clusters.reduce((sum, c) => sum + c.flowers.length, 0);
    const counts = {
      shoots: model.shoots.length,
      // Cards also carry the understory sprigs and the cluster stalks.
      flowers: flowers + model.shoots.length + model.clusters.length + model.stems.length * STEM_SEGMENTS + model.fallen.length,
    };
    this._sizeInstancePool({ historicalCounts: counts, annualOrganCounts: new Map(), unknownYearCounts: counts });
  }

  #createInstances() {
    this._addInstancedOrgan('shoots', {
      name: 'Phlox_Shoots',
      geometries: SHOOT_LADDER.map((rung, level) =>
        this._sharedGeometry(`phlox/shoot-${level}`, rung, createShootGeometry),
      ),
      material: this._materials.leaf,
      group: this._leafGroup,
      // Self-shadow between thousands of blades reads as black mottle.
      receivesShadow: false,
    });
    const shoots = this._instancePool.mesh('shoots');
    shoots.customDepthMaterial = this._materials.leafDepth;
    shoots.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('flowers', {
      name: 'Phlox_Flowers',
      geometry: this._sharedGeometry('phlox/card', {}, createCardGeometry),
      material: this._materials.card,
      group: this._flowerGroup,
      receivesShadow: false,
    });
    const cards = this._instancePool.mesh('flowers');
    cards.customDepthMaterial = this._materials.cardDepth;
    cards.customDistanceMaterial = this._materials.cardDistance;
  }

  #identity(organId, kind) {
    let identity = this._runtime.identities.get(organId);
    if (!identity) {
      identity = this._renderIdentity(organId, kind);
      this._runtime.identities.set(organId, identity);
    }
    return identity;
  }

  #leafColour(shoot) {
    const c = this._profile.colours;
    const tone = shoot.tone;
    if (tone.straw > 0) return new THREE.Color(c.straw).multiplyScalar(0.42 + 0.22 * tone.shade);
    const colour = new THREE.Color(c.leafSummer);
    colour.lerp(new THREE.Color(c.leafNew), Math.max(tone.fresh, tone.young * 0.85));
    colour.lerp(new THREE.Color(c.leafWinter), tone.winter * (tone.young ? 0.7 : 1));
    return colour.multiply(LEAF_COOL).multiplyScalar(LEAF_BOOST * (0.86 + 0.28 * tone.shade) * (shoot.lower ? 0.85 : 1));
  }

  #write(kind, id, organ, position, quaternion, size, colour) {
    this._writeInstance(kind, this.#identity(id, organ), new THREE.Matrix4().compose(position, quaternion, size), colour);
  }

  /** A card facing `normal`, turned by `spin` about it. */
  #facing(normal, spin) {
    const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, vector(normal, UP).normalize());
    return quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
  }

  #setShoot(shoot, detailScale) {
    const quaternion = this.#facing(shoot.direction, shoot.spin);
    const l = shoot.lengthM;
    const w = l * shoot.widthScale * detailScale;
    this.#write('shoots', shoot.id, 'leaf', vector(shoot.position), quaternion, new THREE.Vector3(w, l, w), this.#leafColour(shoot));
  }

  /** An understory shoot as one flat sprig card at its tip, facing along the shoot. */
  #setSprig(shoot, detailScale) {
    const colour = this.#leafColour(shoot);
    colour.r = Math.min(colour.r, 1.999) + 2 * CARD_CELLS.sprig;
    const size = shoot.lengthM * shoot.widthScale * 0.95 * detailScale;
    this.#write('flowers', shoot.id, 'leaf', vector(shoot.tip), this.#facing(shoot.direction, shoot.spin), new THREE.Vector3(size, size, size), colour);
  }

  /** The short reddish stalk under a cluster: a flat strip along it. */
  #setStalk(axis, detailScale) {
    const colour = new THREE.Color(STALK_COLOUR);
    colour.r += 2 * CARD_CELLS.stem;
    const start = vector(axis.points[0]);
    const end = vector(axis.points[1]);
    const along = end.clone().sub(start);
    const length = along.length();
    const quaternion = makeBasisQuaternion(along.normalize(), UP);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    this.#write('flowers', axis.id, 'stem-segment', start.add(end).multiplyScalar(0.5), quaternion, new THREE.Vector3(STEM_CARD_M * 0.8, STEM_CARD_M, length).multiplyScalar(detailScale), colour);
  }

  #setFlower(flower, detailScale) {
    let cell;
    let size = flower.diameterM * detailScale;
    let width = size;
    const colour = new THREE.Color(1, 1, 1);
    if (flower.stage === 'bud') {
      cell = CARD_CELLS.bud;
      const length = lerpNumber(0.006, 0.012, flower.grow) * detailScale;
      width = length;
      size = length;
    } else if (flower.stage === 'faded') {
      cell = CARD_CELLS.faded;
      size *= 0.75 * (1 - 0.45 * flower.grow);
      width = size;
    } else {
      cell = flower.pale < 0.35 ? CARD_CELLS.flowerAlt : CARD_CELLS.flower;
      if (flower.stage === 'opening') {
        size *= 0.45 + 0.45 * flower.grow;
        width = size;
      }
      // Flower to flower from deeper to paler lavender, around a medium one.
      // The lights lift a flat petal, so the tint sits a little under white.
      colour.setRGB(0.6 + 0.3 * flower.pale, 0.5 + 0.36 * flower.pale, 0.76 + 0.21 * flower.pale);
      colour.multiplyScalar(0.9 + 0.13 * flower.lift);
    }
    colour.r = Math.min(colour.r, 1.999) + 2 * cell;
    this.#write('flowers', flower.id, 'flower', vector(flower.position), this.#facing(flower.direction, flower.spin), new THREE.Vector3(width, size, size), colour);
  }

  #setStem(axis, detailScale) {
    const c = this._profile.colours;
    const colour = new THREE.Color(0x74804a).lerp(new THREE.Color(c.stem), axis.bare).multiplyScalar(0.75);
    colour.r += 2 * CARD_CELLS.stem;
    let written = 0;
    for (let i = 0; i < axis.points.length - 1; i += 1) {
      const start = vector(axis.points[i]);
      const end = vector(axis.points[i + 1]);
      const along = end.clone().sub(start);
      const length = along.length();
      if (length < 1e-6) continue;
      const quaternion = makeBasisQuaternion(along.normalize(), UP);
      // makeBasisQuaternion aims local +Y along the stem; the card lies in XZ.
      quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
      this.#write(
        'flowers',
        `${axis.id}:segment:${i}`,
        'stem-segment',
        start.add(end).multiplyScalar(0.5),
        quaternion,
        new THREE.Vector3(STEM_CARD_M, STEM_CARD_M, length * 1.08).multiplyScalar(detailScale),
        colour,
      );
      written += 1;
    }
    return written;
  }

  #setFallen(leaf, detailScale) {
    const colour = new THREE.Color(this._profile.colours.fallenLeaf);
    colour.r += 2 * CARD_CELLS.fallen;
    const l = leaf.lengthM * detailScale;
    this.#write('flowers', leaf.id, 'litter', vector(leaf.position), this.#facing(leaf.direction, leaf.spin), new THREE.Vector3(l * 0.8, l * 0.6, l), colour);
  }

  _applySnapshot(snapshot) {
    this._instancePool.beginFrame();
    this._instancePool.suppress(this._detail.dropKinds);
    let shoots = 0;
    let litter = 0;
    let stems = 0;
    let fallen = 0;
    let stemSegments = 0;
    const stages = { bud: 0, opening: 0, open: 0, faded: 0 };
    const heads = new Set();
    // Flowers are the signature: thinned less than the leaves at distance. Every
    // card (flower, sprig, stem, fallen leaf) grows by the same factor at a
    // band, so a coarse band stays a subset of the fine one.
    const flowerStride = Math.max(1, Math.min(3, this._detail.leafStride));
    const cardScale = flowerStride > 1 ? Math.sqrt(flowerStride) * 1.05 : 1;
    for (const shoot of snapshot.leaves) {
      const detailScale = this._organDetailScale(shoot.id);
      if (detailScale <= 0) continue;
      if (shoot.card) this.#setSprig(shoot, cardScale);
      else this.#setShoot(shoot, detailScale);
      shoots += 1;
      if (shoot.litter) litter += 1;
    }
    for (const axis of snapshot.axes) {
      if (axis.kind === 'flower-stalk') {
        // About half the clusters show a stalk, near the eye only.
        if (flowerStride === 1 && this._organDetailScale(axis.id, 2, 1) > 0) this.#setStalk(axis, 1);
        continue;
      }
      if (axis.kind !== 'stem') continue;
      if (this._organDetailScale(axis.id) <= 0) continue;
      stemSegments += this.#setStem(axis, cardScale);
      stems += 1;
    }
    for (const flower of snapshot.flowers) {
      if (this._organDetailScale(flower.id, flowerStride, 1) <= 0) continue;
      this.#setFlower(flower, cardScale);
      stages[flower.stage] += 1;
      heads.add(flower.headId);
    }
    for (const leaf of snapshot.fallen) {
      this.#setFallen(leaf, cardScale);
      fallen += 1;
    }
    this._instancePool.commitFrame();
    this._renderStats = {
      visibleShoots: shoots,
      visibleLeaves: shoots * SHOOT_LADDER[Math.min(this._detail.organLevel, SHOOT_LADDER.length - 1)].leaves,
      visibleStems: stems,
      stemSegments,
      visibleLitterLeaves: litter + fallen,
      visibleFallenLeaves: fallen,
      visibleHeads: heads.size,
      visibleFlowers: stages.open + stages.opening,
      visibleFlowerBuds: stages.bud,
      visibleBuds: stages.bud,
      visibleFadedFlowers: stages.faded,
      visibleSeedHeads: 0,
      ...this._drawCallStats(),
    };
  }

  /**
   * The ground under and around the plant: `ground(x, z)` is its height in this plant's frame, in metres above
   * the base. The mat follows it and hangs over sharp edges. Pass nothing for level ground.
   */
  setGround(ground) {
    const { matWidthAnchorsM } = this._profile.architecture;
    const reach = Math.max(...matWidthAnchorsM.map((anchor) => (Array.isArray(anchor) ? anchor[1] : anchor))) / 2 + 0.37;
    const drape = createDrape(ground, reach);
    const key = drape ? JSON.stringify(drape) : '';
    if (key === this.#groundKey) return this;
    this.#drape = drape;
    this.#groundKey = key;
    return this.setState({});
  }

  _evaluate() {
    const snapshot = evaluatePhloxModel(this.#model, {
      ageYears: this.ageYears,
      dayOfYear: this.dayOfYear,
      events: this._events,
      seasonProfile: this.seasonProfile,
      offsetDays: this.offsetDays,
    });
    return drapeSnapshot(snapshot, this.#drape);
  }

  /**
   * Close views for the review page: `close-up` looks across the edge of the
   * mat (flowers and needle leaves together), `head-top` down onto a cluster
   * near the edge.
   */
  reviewFocus(kind = 'close-up') {
    const { radiusM, heightM } = this._snapshot.dimensions;
    const rim = radiusM * 0.72;
    const target = [rim * 0.71, heightM * 0.72, rim * 0.71];
    if (kind === 'top') return { target: [0, heightM * 0.5, 0], offset: [0.01, 1, 0.03], distance: radiusM * 2.7, near: 0.004 };
    if (kind === 'head-top') return { target, offset: [0.12, 1, 0.12], distance: 0.17, near: 0.004 };
    return { target, offset: [0.6, 0.55, 0.6], distance: 0.24, near: 0.004 };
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
      type: 'Phlox',
      plantId: this._plantId,
      species: this._profile.species,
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

function lerpNumber(a, b, t) {
  return a + (b - a) * t;
}

export default Phlox;
