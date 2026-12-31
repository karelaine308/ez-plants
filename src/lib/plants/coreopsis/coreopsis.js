import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { sharedTexture } from '../../shared-resources.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import {
  createCoreopsisHeadGeometry,
  createCoreopsisHeadTexture,
  createCoreopsisLeafGeometry,
} from './geometry.js';
import { LANCEOLATA_PROFILE } from './lanceolata.js';
import { createCoreopsisModel, evaluateCoreopsisModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);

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
    detail: Object.freeze({ leafStride: 3, leafScale: 1.55, organLevel: 2 }),
  }),
]);

const STALK_GREEN = new THREE.Color(0x8fae4a);
const STEM_GREEN = new THREE.Color(0x7f9e48);
const STALK_TAN = new THREE.Color(0x8c7a52);
const STALK_WINTER = new THREE.Color(0x76695c);

const LEAF_SPRING = new THREE.Color(0x9cc466);
const LEAF_SUMMER = new THREE.Color(0x7fab58);
const LEAF_SUMMER_DEEP = new THREE.Color(0x6e9442);
const LEAF_AUTUMN = new THREE.Color(0x8e9a48);
const LEAF_WINTER = new THREE.Color(0x6f9350);
const LEAF_WINTER_DULL = new THREE.Color(0x7d8a4c);
const LITTER_PALE = new THREE.Color(0x9a8258);
const LITTER_DARK = new THREE.Color(0x6e5638);

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

const RAY_MORPH_VERSION = 'coreopsis-head-ray-morph-v1';

/**
 * Draw the rays in or away and show or hide the bud, per instance. Ray
 * visibility is packed into instance blue (two units per quantised step) and
 * the bud flag into red; each channel's remainder modulo two is the real tint.
 * One head kind, one draw, through every stage. Copied from the coneflower's
 * ray morph (rule 7 forbids importing it); `magnusRay` and `magnusHead` are
 * the shared contract the field's WebGPU material also reads.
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
    // Petals are matt: the white sheen of the standard material, under four
    // lights and filmic tone mapping, washed the gold out to a pale lemon.
    if (!shadowPass) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  reflectedLight.directSpecular = vec3(0.0);
  reflectedLight.indirectSpecular = vec3(0.0);`,
      );
    }
  };
  material.customProgramCacheKey = () =>
    `${previousCacheKey()}|${RAY_MORPH_VERSION}|${shadowPass ? 'shadow' : 'surface'}`;
  material.needsUpdate = true;
  return setInstanceDeformation(material, MAGNUS_HEAD_DEFORMATION);
}

/** The tint that turns the bud's vertex colour into another stage's colour. */
function tintFor(target, from) {
  const t = new THREE.Color(target);
  const f = new THREE.Color(from);
  const ratio = (a, b) => Math.min(1.9, a / Math.max(b, 0.001));
  return new THREE.Color(ratio(t.r, f.r), ratio(t.g, f.g), ratio(t.b, f.b));
}

/**
 * A clumping coreopsis, lanceleaf by default.
 *
 * Herbaceous: the crown persists and everything above it is rebuilt each year.
 * Three instanced kinds: stems and flower stalks as thin tube segments, narrow
 * leaves (rosette, stem and litter), and one flower head carrying every stage.
 */
export class Coreopsis extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const profile = options.profile ?? LANCEOLATA_PROFILE;
    const cultivar = options.cultivar ?? profile.cultivar;
    if (cultivar !== profile.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    super({
      profile,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Coreopsis',
      detailStrideSalt: 'coreopsis-detail',
      plantId: options.plantId ?? `coreopsis:${options.seed ?? 1826}`,
      seed: options.seed ?? 1826,
      maxYears: options.maxYears ?? profile.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 3,
      dayOfYear: options.dayOfYear ?? profile.flowering.peakDay,
      assets: options.assets ?? {},
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.012, 0, 0.012),
        frequency: 0.4,
        scale: 0.6,
        ...options.leafWind,
      },
    });
    Object.defineProperty(this, 'profile', { value: profile, enumerable: false });
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createCoreopsisModel({ seed: this.seed, maxYears: this.maxYears, profile });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    // Required by the shared accounting contract; stems are an instanced
    // kind, so the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const plate = sharedTexture('coreopsis/head-plate', {}, createCoreopsisHeadTexture);
    // Cut out the ray outlines and the round disc in colour and in shadow.
    const cut = { map: plate, alphaTest: 0.5 };
    const leaf = createLeafMaterialSet({
      name: 'Coreopsis_Leaves',
      vertexColors: true,
      // Leaves seen from behind stay lit, not black.
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'coreopsis-leaves',
    });
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    this._materials = {
      stem: this._material({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      head: installHeadMorph(
        keepAuthoredNormalsOnBackFaces(
          this._material({
            color: 0xffffff,
            vertexColors: true,
            ...cut,
            alphaToCoverage: true,
            // Filmic tone mapping cannot hold a saturated gold: it lifts blue
            // and leaves a pale lemon. The heads skip it.
            toneMapped: false,
            side: THREE.DoubleSide,
            roughness: 1,
            metalness: 0,
          }),
        ),
      ),
      headDepth: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDepthMaterial({
            name: 'Coreopsis_Head_Depth',
            ...cut,
            side: THREE.DoubleSide,
            depthPacking: THREE.RGBADepthPacking,
          }),
          { shadowPass: true },
        ),
      ),
      headDistance: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDistanceMaterial({ name: 'Coreopsis_Head_Distance', ...cut, side: THREE.DoubleSide }),
          { shadowPass: true },
        ),
      ),
    };
  }

  #buildStableGraph() {
    const { cohorts, basalLeaves } = this.#model;
    const most = (fn) => Math.max(...cohorts.map(fn));
    const segments = most(
      (c) =>
        c.stems.reduce((n, s) => n + s.points.length - 1, 0) +
        c.heads.reduce((n, h) => n + h.points.length - 1, 0),
    );
    const stemLeaves = most((c) => [...c.stems, ...c.heads].reduce((n, s) => n + s.leaves.length, 0));
    const lobes = basalLeaves.filter((l) => l.lobed).length + stemLeaves / 3;
    const counts = {
      stems: segments,
      // A basal leaf can be fallen litter and new growth at once in spring.
      leaves: basalLeaves.length * 2 + stemLeaves + Math.ceil(lobes),
      heads: most((c) => c.heads.length),
    };
    this._sizeInstancePool({ historicalCounts: counts, annualOrganCounts: new Map(), unknownYearCounts: counts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Coreopsis_Stalks',
      geometries: [this._stemGeometry(3, { openEnded: true }), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Coreopsis_NarrowLeaves',
      geometries: [0, 1, 2].map((level) =>
        this._sharedGeometry(`coreopsis/leaf-${level}`, { level }, createCoreopsisLeafGeometry),
      ),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    const { head } = this.profile;
    this._addInstancedOrgan('heads', {
      name: 'Coreopsis_Heads',
      geometries: [0, 1, 2].map((level) =>
        this._sharedGeometry(
          `coreopsis/head-${level}`,
          {
            level,
            rays: head.raysPerHead,
            diameterM: head.diameterM,
            discRadiusM: head.discRadiusM,
            colours: head.colours,
          },
          createCoreopsisHeadGeometry,
        ),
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
    const green = axis.kind === 'main' ? STEM_GREEN : STALK_GREEN;
    if (axis.cohort === 'dry') return STALK_WINTER.clone();
    const browning = clamp01(axis.browning);
    return green
      .clone()
      .lerp(STALK_TAN, clamp01(browning * 1.4))
      .lerp(STALK_WINTER, clamp01((browning - 0.7) * 3));
  }

  #leafColour(leaf) {
    switch (leaf.colour) {
      case 'spring':
        return LEAF_SUMMER.clone().lerp(LEAF_SPRING, clamp01(leaf.amount * 2));
      case 'winter':
        return LEAF_WINTER.clone().lerp(LEAF_WINTER_DULL, leaf.amount);
      case 'litter':
        return LITTER_PALE.clone().lerp(LITTER_DARK, leaf.amount);
      default:
        return (leaf.kind === 'basal' ? LEAF_SUMMER : LEAF_SUMMER_DEEP)
          .clone()
          .lerp(LEAF_AUTUMN, clamp01(leaf.amount * 1.5));
    }
  }

  #headColour(head) {
    const { colours } = this.profile.head;
    switch (head.stage) {
      case 'fading':
        return new THREE.Color(1, 1, 1).lerp(new THREE.Color(0.9, 0.6, 0.8), head.maturity);
      case 'cup':
        return tintFor(colours.greenCup, colours.bud);
      case 'seed':
        return tintFor(colours.greenCup, colours.bud).lerp(tintFor(colours.dryCup, colours.bud), head.maturity);
      case 'winter':
        return tintFor(colours.dryCup, colours.bud);
      default:
        return new THREE.Color(1, 1, 1);
    }
  }

  #setAxis(axis) {
    const segment = new THREE.Object3D();
    const colour = this.#stemColour(axis);
    let written = 0;
    for (let index = 0; index < axis.points.length - 1; index += 1) {
      const start = vector(axis.points[index]);
      const end = vector(axis.points[index + 1]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      const taper = 1 - 0.25 * (index / (axis.points.length - 1));
      composeSegmentMatrix(segment, start, end, axis.radiusM * taper);
      this._writeInstance('stems', this.#identity(`${axis.id}:${index}`, 'stem-segment'), segment.matrix, colour);
      written += 1;
    }
    return written;
  }

  #setLeaf(leaf, detailScale) {
    const quaternion = makeBasisQuaternion(vector(leaf.direction, UP), vector(leaf.normal, UP));
    const length = leaf.lengthM * detailScale;
    this._writeInstance(
      'leaves',
      this.#identity(leaf.id, 'leaf'),
      new THREE.Matrix4().compose(
        vector(leaf.position),
        quaternion,
        new THREE.Vector3(leaf.widthM * detailScale, length, length),
      ),
      this.#leafColour(leaf),
    );
  }

  #setHead(head, detailScale) {
    const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, vector(head.direction, UP).normalize());
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, head.spin));
    const size = head.headScale * detailScale;
    const colour = this.#headColour(head);
    // Two red units show the bud or cup; two blue units per quantised step
    // carry ray visibility. The shader restores the tint's remainders.
    if (head.rayVisibility === 0) colour.r += 2;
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
    this._instancePool.suppress(this._detail.dropKinds);
    let stemSegments = 0;
    let visibleLeaves = 0;
    let visibleHeads = 0;
    for (const axis of snapshot.axes) stemSegments += this.#setAxis(axis);
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale);
      visibleLeaves += 1;
    }
    // Every head survives every band: they are the plant's signature.
    for (const head of snapshot.heads) {
      const detailScale = this._organDetailScale(head.id, 1, 1);
      if (detailScale <= 0) continue;
      this.#setHead(head, detailScale);
      visibleHeads += 1;
    }
    this._instancePool.commitFrame();
    this._renderStats = {
      visibleCanes: snapshot.stats.visibleStems,
      stemSegments,
      visibleLeaves,
      visibleHeads,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateCoreopsisModel(this.#model, {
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

  /** A close pose on one high, outlying open head (or the nearest stage to it). */
  reviewFocus(kind = 'head') {
    const heads = this._snapshot.heads;
    if (heads.length === 0) return null;
    const score = (h) => 3 * h.openness + 6 * h.position.y + 2 * Math.hypot(h.position.x, h.position.z);
    const best = heads.reduce((a, b) => (score(b) > score(a) ? b : a));
    const facing = vector(best.direction, UP).normalize();
    const target = vector(best.position).addScaledVector(facing, 0.005);
    const outward = new THREE.Vector3(best.position.x, 0, best.position.z);
    if (outward.lengthSq() < 1e-8) outward.set(1, 0, 0);
    outward.normalize();
    let offset;
    if (kind === 'head-top') offset = facing.clone().addScaledVector(outward, 0.05).normalize();
    else if (kind === 'head-side') offset = outward.clone().addScaledVector(facing, 0.16).normalize();
    else offset = facing.clone().multiplyScalar(0.8).addScaledVector(outward, 0.55).normalize();
    return { target: target.toArray(), offset: offset.toArray(), distance: 0.11, near: 0.004, headId: best.id };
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
      type: 'Coreopsis',
      plantId: this._plantId,
      species: this.profile.species,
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

export default Coreopsis;
