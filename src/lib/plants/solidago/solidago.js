import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { createLeafCardGeometry } from '../../leaf-geometry.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  createGoldenrodClusterGeometry,
  createGoldenrodClusterTexture,
  createGoldenrodLeafTexture,
} from './geometry.js';
import { NEMORALIS_PROFILE } from './nemoralis.js';
import { createNemoralisModel, evaluateNemoralisModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);
/** Spare leaf slots: last year's litter and this year's leaves overlap for a month in spring. */
const LEAF_POOL_HEADROOM = 1.4;

/**
 * A cluster is crossed cards painted with eight heads (6, 4 and 4 triangles
 * by band): 1,300 heads cannot be modelled one by one, and fuzz is a texture
 * (rule 9).
 */
const HEAD_LADDER = Object.freeze([Object.freeze({ planes: 3 }), Object.freeze({ planes: 2 }), Object.freeze({ planes: 2 })]);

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

// Base colours are the research's eyeballed hex, lightened a little where the
// leaf plate shades them (library colour rule).
const STEM_RED = new THREE.Color(0x9a7a62);
const STEM_GREEN = new THREE.Color(0xa3ae88);
const STEM_DRY = new THREE.Color(0x7d6451);
const STEM_WEATHERED = new THREE.Color(0x6e5a4b);

const BASAL_GREEN = new THREE.Color(0x7a9c5c);
const BASAL_YOUNG = new THREE.Color(0x98bd6c);
const STEM_LEAF_GREEN = new THREE.Color(0x92a578);
const LEAF_YELLOW = new THREE.Color(0xa8a455);
const LEAF_DEAD = new THREE.Color(0x6b5238);
const LEAF_LITTER_FRESH = new THREE.Color(0x9c8760);
const LEAF_LITTER_OLD = new THREE.Color(0x5f4a33);

// Head colours: every stage is painted at the same base brightness.
const HEAD_BUD = new THREE.Color(0xc4b83a);
const HEAD_OPEN = new THREE.Color(0xdcad10);
const HEAD_BROWN = new THREE.Color(0x8c7458);
const HEAD_FLUFF = new THREE.Color(0xe4dfd2);
const HEAD_FLUFF_WEATHERED = new THREE.Color(0xc4bdac);

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

/**
 * Solidago nemoralis, gray goldenrod.
 *
 * Herbaceous like Echinacea and Eutrochium: the crown persists and everything
 * above it is rebuilt each year. Each stem is a thin hooked axis with short
 * side branches on the outer side of the arch; all are drawn as one instanced
 * tube kind. Leaves are simple lance and spoon cards (stem leaves, the basal
 * tuft and fallen litter share one pool); each of up to about 160 clusters is
 * one instance of crossed cards painted with eight heads.
 */
export class Solidago extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? NEMORALIS_PROFILE.cultivar;
    if (cultivar !== NEMORALIS_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('solidago/leaf', {}, createGoldenrodLeafTexture);
    super({
      profile: NEMORALIS_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Solidago',
      detailStrideSalt: 'solidago-nemoralis-detail',
      plantId: options.plantId ?? `solidago:${options.seed ?? 1796}`,
      seed: options.seed ?? 1796,
      maxYears: options.maxYears ?? NEMORALIS_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 255,
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.04, 0, 0.04),
        frequency: 0.42,
        scale: 0.6,
        ...options.leafWind,
      },
    });
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createNemoralisModel({ seed: this.seed, maxYears: this.maxYears });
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
      name: 'Solidago_Nemoralis_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'solidago-nemoralis-leaves',
    });
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    this._protect('_headTexture');
    this._headTexture = sharedTexture('solidago/cluster', {}, createGoldenrodClusterTexture);
    const head = keepAuthoredNormalsOnBackFaces(
      this._material({
        color: 0xffffff,
        map: this._headTexture,
        alphaTest: 0.4,
        vertexColors: true,
        side: THREE.DoubleSide,
        roughness: 0.85,
        metalness: 0,
      }),
    );
    head.alphaToCoverage = true;
    this._materials = {
      // A small emissive lift: a thin tube seen against a pale sky should never go black.
      stem: this._material({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x3a3228, emissiveIntensity: 0.6 }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      head,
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
      // Segments of the stem, its branches and twigs, and a stub's spare segments.
      add('stems', shoot.axes[0].points.length - 1 + shoot.branches.length * 2 + 4 + 12);
      add('leaves', Math.ceil(shoot.leaves.length * LEAF_POOL_HEADROOM));
      add('heads', shoot.heads.length);
    }
    // This year's tuft and last year's litter overlap for a month.
    add('leaves', this.#model.basalLeaves.length * 2);
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Solidago_HerbaceousStems',
      geometries: [this._stemGeometry(3, { openEnded: true }), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Solidago_Leaves',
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
    this._addInstancedOrgan('heads', {
      name: 'Solidago_Clusters',
      geometries: HEAD_LADDER.map((rung, level) =>
        this._sharedGeometry(`solidago/cluster-${level}`, rung, createGoldenrodClusterGeometry),
      ),
      material: this._materials.head,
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

  #stemColour(axis, phenology, t) {
    if (axis.kind === 'stub') return STEM_WEATHERED.clone();
    if (axis.cohort === 'dry') {
      return STEM_DRY.clone().lerp(STEM_WEATHERED, clamp01(axis.weathering * 0.8));
    }
    // Reddish low, gray-green above and on the branches.
    const colour = STEM_RED.clone().lerp(STEM_GREEN, clamp01(axis.kind === 'main' ? t / 0.45 : 1));
    return colour.lerp(STEM_DRY, clamp01(phenology.dryProgress * 0.9));
  }

  #leafColour(leaf, phenology) {
    if (leaf.litter) {
      // Last year's litter (still lying in spring) is old; this year's darkens through autumn.
      const old = phenology.dayOfYear < 200 ? 1 : clamp01(phenology.autumnProgress);
      return LEAF_LITTER_FRESH.clone().lerp(LEAF_LITTER_OLD, old * 0.85);
    }
    if (leaf.kind === 'basal') {
      return BASAL_GREEN.clone().lerp(BASAL_YOUNG, clamp01(leaf.young)).lerp(LEAF_DEAD, clamp01(leaf.senescence));
    }
    const colour = STEM_LEAF_GREEN.clone();
    colour.lerp(LEAF_YELLOW, clamp01(leaf.senescence));
    colour.lerp(LEAF_DEAD, clamp01((leaf.autumnProgress - 0.1) * 1.3));
    return colour;
  }

  #headColour(head) {
    switch (head.stage) {
      case 'bud':
        return HEAD_BUD.clone();
      case 'opening':
        return HEAD_BUD.clone().lerp(HEAD_OPEN, clamp01(head.openProgress));
      case 'open':
        return HEAD_OPEN.clone();
      case 'fading':
        return HEAD_OPEN.clone().lerp(HEAD_BROWN, clamp01(head.fade));
      case 'seed':
        return HEAD_BROWN.clone().lerp(HEAD_FLUFF, clamp01(head.fluff));
      default:
        return HEAD_FLUFF.clone().lerp(HEAD_FLUFF_WEATHERED, clamp01(head.weathering));
    }
  }

  #setAxis(axis, phenology) {
    // At the coarsest band only half the short side branches and twigs are drawn (the same
    // stable subset every time); their clusters and leaves carry on.
    if (
      (axis.kind === 'branch' || axis.kind === 'twig') &&
      this._detail.leafStride >= 5 &&
      this._organDetailScale(axis.id, 2, 1) <= 0
    ) {
      return 0;
    }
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
        this.#stemColour(axis, phenology, index / Math.max(1, last)),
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

  #setHead(head) {
    const direction = vector(head.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, UP);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, head.spin));
    const size = head.visualScale * head.headScale;
    this._writeInstance(
      'heads',
      this.#identity(head.id, 'flower-cluster'),
      new THREE.Matrix4().compose(vector(head.position), quaternion, new THREE.Vector3(size, size, size)),
      this.#headColour(head),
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
    this._instancePool.suppress(this._detail.dropKinds);

    for (const axis of snapshot.axes) {
      if (!axis.visible) continue;
      visibleAxes += 1;
      if (axis.kind === 'main') visibleStems += 1;
      stemSegments += this.#setAxis(axis, phenology);
    }
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale, phenology);
      visibleLeaves += 1;
      if (leaf.litter) visibleLitterLeaves += 1;
    }
    // Every cluster survives every band: it is the plant's signature.
    let visibleHeadClusters = 0;
    for (const head of snapshot.heads) {
      this.#setHead(head);
      visibleHeadClusters += 1;
    }
    this._instancePool.commitFrame();
    this._renderStats = {
      visibleCanes: visibleStems,
      visibleShoots: visibleStems,
      visibleStems,
      visibleAxes,
      stemSegments,
      visibleLeaves,
      visibleLitterLeaves,
      visibleHeadClusters,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateNemoralisModel(this.#model, {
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
      type: 'Solidago',
      plantId: this._plantId,
      species: NEMORALIS_PROFILE.species,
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

export default Solidago;
