import * as THREE from 'three';

import { createLeafCardGeometry } from '../../leaf-geometry.js';
import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  createHairyStemGeometry,
  createRudbeckiaAtlas,
  createRudbeckiaHeadGeometry,
  createRudbeckiaLeafTexture,
  stemHairBoundaryU,
} from './geometry.js';
import { HIRTA_PROFILE } from './hirta.js';
import { HEAD_STAGE, createRudbeckiaModel, evaluateRudbeckiaModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);
export const HEAD_DEFORMATION = 'rudbeckia-head-stage-v1';

/** Geometry rungs of one head, finest first. */
const HEAD_LADDER = Object.freeze([
  Object.freeze({}),
  Object.freeze({ raySegments: 2, radialSegments: 9, diskRings: 3, bractSegments: 1, cupSegments: 0, pollenDots: 8, pollenDotM: 0.0017 }),
  Object.freeze({ rays: 8, rayWidthM: 0.0125, raySegments: 1, radialSegments: 6, diskRings: 2, bracts: 0, cupSegments: 0, pollenDots: 0 }),
]);

const DEFAULT_LOD_LEVELS = Object.freeze([
  Object.freeze({ distance: 0, detail: Object.freeze({ organLevel: 0 }) }),
  Object.freeze({ distance: 6, hysteresis: 0.1, detail: Object.freeze({ leafStride: 2, leafScale: 1.3, organLevel: 1 }) }),
  Object.freeze({ distance: 11, hysteresis: 0.12, detail: Object.freeze({ leafStride: 4, leafScale: 1.75, organLevel: 2 }) }),
]);

// Stem tints multiply the painted green.
const STEM_GREEN = new THREE.Color(1, 1, 1);
const STEM_NOVEMBER = new THREE.Color(0.62, 0.22, 0.7);
const STEM_JANUARY = new THREE.Color(1.3, 0.68, 2.4);

const LEAF_YOUNG = new THREE.Color(0x84a055);
const LEAF_SUMMER = new THREE.Color(0x667c42);
const LEAF_WINTER = new THREE.Color(0x56693a);
const LEAF_PURPLE = new THREE.Color(0x6a4a44);
const LEAF_YELLOW = new THREE.Color(0x8d8440);
const LEAF_BROWN = new THREE.Color(0x716048);
const LITTER = new THREE.Color(0x5f4f3c);

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);

/*
 * One head instance is any stage. The stage is packed into the instance colour:
 * each channel is 1 + 2 * code (ray length in percent, stage, hinge angle).
 */
const MORPH = `
attribute vec2 headPart;

vec3 rudbeckiaCode() {
#if defined(USE_INSTANCING_COLOR)
  return instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  return getColorTexture().rgb;
#else
  return vec3(201.0, 5.0, 201.0);
#endif
}

void rudbeckiaHead(inout vec3 p, inout vec3 n) {
  vec3 instanceColor_ = rudbeckiaCode();
  float rayLength = floor(instanceColor_.r * 0.5) / 100.0;
  float stage = floor(instanceColor_.g * 0.5);
  float droop = floor(instanceColor_.b * 0.5) - 100.0;
  float part = headPart.x;
  if (part > 2.5 && part < 3.5) {
    // Pollen shows on mid-age open heads only.
    if (abs(stage - 2.0) > 0.5) p = vec3(0.0);
    return;
  }
  bool ray = part < 0.5;
  bool bract = part > 1.5 && part < 2.5;
  if (!ray && !bract) return;
  float angle = radians(droop);
  float stretch = rayLength;
  if (bract) {
    // Bracts close round a bud and curl down under a seed head.
    angle = radians(stage < 0.5 ? -68.0 : stage > 4.5 ? 48.0 : 0.0);
    stretch = stage < 0.5 ? 0.85 : stage > 5.5 ? 0.75 : 1.0;
  }
  float r = length(p.xz);
  if (r < 0.000001) return;
  vec2 dir = p.xz / r;
  float s = (r - headPart.y) * stretch;
  float h = (p.y - 0.0012) * stretch;
  float c = cos(angle);
  float sn = sin(angle);
  float radial = headPart.y + s * c + h * sn;
  p = vec3(dir.x * radial, 0.0012 + h * c - s * sn, dir.y * radial);
  float along = dot(n.xz, dir);
  vec2 side = n.xz - dir * along;
  float turned = along * c + n.y * sn;
  n = vec3(side.x + dir.x * turned, n.y * c - along * sn, side.y + dir.y * turned);
}
`;

/** Linear tints for each part by stage, over the painted summer colours. */
const TINT = `
vec3 rudbeckiaTint() {
  float stage = floor(rudbeckiaCode().g * 0.5);
  float part = headPart.x;
  if (part < 0.5) {
    if (stage > 3.5) return vec3(0.62, 0.45, 0.8);
    if (stage < 0.5) return vec3(0.75, 1.0, 1.0);
    return vec3(1.0);
  }
  if (part < 1.5) {
    if (stage < 0.5) return vec3(6.0, 17.0, 3.0);
    if (stage > 5.5) return vec3(1.5, 1.9, 1.8);
    if (stage > 4.5) return vec3(0.9, 1.1, 1.0);
    return vec3(1.0);
  }
  if (part > 2.5 && part < 3.5) return vec3(1.0);
  // The cup under a dark seed head stays dark, with no pale rim.
  if (part > 3.5 && stage > 4.5) return vec3(0.5, 0.3, 0.7);
  if (stage > 5.5) return vec3(1.25, 0.55, 2.6);
  if (stage > 4.5) return vec3(1.15, 0.72, 1.6);
  return vec3(1.0);
}
`;

function installHeadMorph(material, { shadowPass = false } = {}) {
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
      .replace('#include <color_pars_vertex>', `#include <color_pars_vertex>\n${MORPH}${shadowPass ? '' : TINT}`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
{ vec3 unused = vec3(position); rudbeckiaHead(unused, objectNormal); }`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{ vec3 unused = vec3(normal); rudbeckiaHead(transformed, unused); }
${
  shadowPass
    ? ''
    : `#if defined(USE_INSTANCING_COLOR) || defined(USE_INSTANCING_COLOR_INDIRECT)
  vColor.rgb = color.rgb * rudbeckiaTint();
#endif`
}`,
      );
  };
  material.customProgramCacheKey = () => `${key()}|${HEAD_DEFORMATION}|${shadowPass ? 'shadow' : 'surface'}`;
  // The WebGPU field cannot translate this yet; naming it makes it say so.
  return shadowPass ? material : setInstanceDeformation(material, HEAD_DEFORMATION);
}

/**
 * Drop the specular term: its white sheen washed the gold rays out to pale
 * lemon. Petals, bracts and hairy stems are all matte.
 */
function removeSpecular(material) {
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
reflectedLight.directSpecular = vec3(0.0);
reflectedLight.indirectSpecular = vec3(0.0);`,
    );
  };
  material.customProgramCacheKey = () => `${key()}|matte`;
  return material;
}

/** Stem hairs stay pale: they take only the brightness of the stem's season tint. */
function keepHairsNeutral(material) {
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
#if defined(USE_MAP) && (defined(USE_INSTANCING_COLOR) || defined(USE_INSTANCING_COLOR_INDIRECT))
  if (uv.x > ${stemHairBoundaryU().toFixed(5)}) {
    vec3 seasonTint = vColor.rgb / max(color.rgb, vec3(0.0001));
    vColor.rgb = color.rgb * dot(seasonTint, vec3(0.2126, 0.7152, 0.0722));
  }
#endif`,
    );
  };
  material.customProgramCacheKey = () => `${key()}|neutral-hair`;
  return material;
}

/** A Rudbeckia patch. Species figures come from the profile; R. hirta is the default. */
export class Rudbeckia extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const profile = options.profile ?? HIRTA_PROFILE;
    const leafPlate = sharedTexture('rudbeckia/leaf', {}, createRudbeckiaLeafTexture);
    super({
      profile,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Rudbeckia',
      detailStrideSalt: 'rudbeckia-detail',
      plantId: options.plantId ?? `rudbeckia:${options.seed ?? 1931}`,
      seed: options.seed ?? 1931,
      maxYears: options.maxYears ?? profile.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 183,
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: { strength: new THREE.Vector3(0.03, 0, 0.03), frequency: 0.4, scale: 0.6, ...options.leafWind },
    });
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createRudbeckiaModel(profile, { seed: this.seed, maxYears: this.maxYears });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();
    this.#createMaterials();
    this.#sizePools();
    // Stems are an instanced kind, so the woody mesh stays empty.
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const atlas = sharedTexture('rudbeckia/atlas', { ...this._profile.colours }, createRudbeckiaAtlas);
    const surface = (name, roughness) => {
      const material = keepAuthoredNormalsOnBackFaces(
        this._material({
          name,
          map: atlas,
          vertexColors: true,
          side: THREE.DoubleSide,
          alphaTest: 0.45,
          roughness,
          metalness: 0,
        }),
      );
      material.alphaToCoverage = true;
      return removeSpecular(material);
    };
    const leaf = createLeafMaterialSet({
      name: 'Rudbeckia_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'rudbeckia-leaves',
    });
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    const shadow = { map: atlas, alphaTest: 0.45, side: THREE.DoubleSide };
    this._materials = {
      stem: keepHairsNeutral(surface('Rudbeckia_Stem', 0.9)),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      head: installHeadMorph(surface('Rudbeckia_Head', 0.85)),
      headDepth: this._resources.trackMaterial(
        installHeadMorph(new THREE.MeshDepthMaterial({ ...shadow, depthPacking: THREE.RGBADepthPacking }), { shadowPass: true }),
      ),
      headDistance: this._resources.trackMaterial(
        installHeadMorph(new THREE.MeshDistanceMaterial(shadow), { shadowPass: true }),
      ),
    };
  }

  /** Room for the busiest year: its own organs plus the year before, still lying or standing. */
  #sizePools() {
    const totals = this.#model.patches.map((patch) => {
      const counts = { stems: 0, leaves: patch.rosettes.length, heads: 0 };
      for (const stem of patch.stems) {
        for (const axis of stem.axes) counts.stems += axis.points.length - 1;
        counts.leaves += stem.leaves.length;
        counts.heads += stem.heads.length;
      }
      return counts;
    });
    const bound = this._emptyInstanceCounts();
    totals.forEach((now, age) => {
      const before = totals[Math.max(0, age - 1)];
      bound.stems = Math.max(bound.stems, now.stems, before.stems);
      bound.heads = Math.max(bound.heads, now.heads, before.heads);
      // This year's leaves, plus last year's rosettes and litter in spring.
      bound.leaves = Math.max(bound.leaves, now.leaves + before.leaves);
    });
    this._sizeInstancePool({ historicalCounts: bound, annualOrganCounts: new Map(), unknownYearCounts: bound });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Rudbeckia_HairyStems',
      geometries: [this._sharedGeometry('rudbeckia/hairy-stem', {}, createHairyStemGeometry), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    // The coarse card has no UVs; the hairy-stem atlas would sample one texel.
    this._addInstancedOrgan('leaves', {
      name: 'Rudbeckia_Leaves',
      geometry: this._sharedGeometry('shared/leaf-card', { roundedNormals: this._assets.leaf.roundedNormals }, createLeafCardGeometry),
      material: this._materials.leaf,
      group: this._leafGroup,
    });
    const leaves = this._instancePool.mesh('leaves');
    leaves.customDepthMaterial = this._materials.leafDepth;
    leaves.customDistanceMaterial = this._materials.leafDistance;
    this._addInstancedOrgan('heads', {
      name: 'Rudbeckia_Capitula',
      geometries: HEAD_LADDER.map((rung, level) =>
        this._sharedGeometry(`rudbeckia/head-${level}`, { ...this._profile.head, ...rung }, createRudbeckiaHeadGeometry),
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

  #stemColour(axis, phenology) {
    if (!axis.dry) return STEM_GREEN.clone().lerp(STEM_NOVEMBER, clamp01(phenology.dryProgress * 0.8));
    const { dayOfYear: day, calendar } = phenology;
    const since = day >= calendar.dryFull ? day - calendar.dryFull : day + 365 - calendar.dryFull;
    return STEM_NOVEMBER.clone().lerp(STEM_JANUARY, clamp01(since / 70));
  }

  #leafColour(leaf) {
    if (leaf.litter) return LITTER;
    if (leaf.kind === 'basal') {
      const colour = (leaf.young ? LEAF_YOUNG : LEAF_SUMMER).clone().lerp(LEAF_WINTER, leaf.winter);
      if (leaf.spotted) colour.lerp(LEAF_PURPLE, leaf.winter * 0.8);
      return colour;
    }
    return LEAF_SUMMER.clone().lerp(LEAF_YELLOW, clamp01(leaf.dry * 1.8)).lerp(LEAF_BROWN, clamp01(leaf.dry * 2 - 1));
  }

  #setAxis(axis, phenology) {
    const segment = new THREE.Object3D();
    let written = 0;
    for (let index = 0; index < axis.points.length - 1; index += 1) {
      const start = vector(axis.points[index]);
      const end = vector(axis.points[index + 1]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      composeSegmentMatrix(segment, start, end, Math.max(0.0007, axis.radii[index] * axis.radiusScale));
      this._writeInstance('stems', this.#identity(`${axis.id}:${index}`, 'stem-segment'), segment.matrix, this.#stemColour(axis, phenology));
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
        new THREE.Vector3(leaf.widthM * detailScale, leaf.lengthM, leaf.widthM * detailScale),
      ),
      this.#leafColour(leaf),
    );
  }

  #setHead(head) {
    const quaternion = makeBasisQuaternion(vector(head.direction, UP).normalize(), UP);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, head.spin));
    const stage = head.stage === 'open' ? HEAD_STAGE[head.headAge] : head.stage === 'opening' ? HEAD_STAGE.young : HEAD_STAGE[head.stage];
    const code = new THREE.Color(
      1 + 2 * Math.round(clamp01(head.rayLength) * 100),
      1 + 2 * stage,
      1 + 2 * Math.round(head.droopDeg + 100),
    );
    this._writeInstance(
      'heads',
      this.#identity(head.id, 'flower-head'),
      new THREE.Matrix4().compose(vector(head.position), quaternion, new THREE.Vector3().setScalar(head.scale)),
      code,
    );
  }

  _applySnapshot(snapshot) {
    this._instancePool.beginFrame();
    this._instancePool.suppress(this._detail.dropKinds);
    let stemSegments = 0;
    let visibleLeaves = 0;
    for (const axis of snapshot.axes) stemSegments += this.#setAxis(axis, snapshot.phenology);
    for (const leaf of snapshot.leaves) {
      const detailScale = this._organDetailScale(leaf.id);
      if (detailScale <= 0) continue;
      this.#setLeaf(leaf, detailScale);
      visibleLeaves += 1;
    }
    // Every head survives every band: it is the plant's signature.
    for (const head of snapshot.heads) this.#setHead(head);
    this._instancePool.commitFrame();
    this._renderStats = { stemSegments, visibleLeaves, ...this._drawCallStats() };
  }

  _evaluate() {
    return evaluateRudbeckiaModel(this.#model, {
      ageYears: this.ageYears,
      dayOfYear: this.dayOfYear,
      seasonProfile: this.seasonProfile,
      offsetDays: this.offsetDays,
    });
  }

  setPhenologyProfile({ seasonProfile = this.seasonProfile, offsetDays = this.offsetDays } = {}) {
    return this.setState({ seasonProfile, offsetDays });
  }

  /**
   * Close views of one head and its neighbour: `head` (three-quarter),
   * `head-top`, `head-side`.
   */
  reviewFocus(kind = 'head') {
    const heads = this._snapshot?.heads ?? [];
    const first = heads.find((head) => head.headAge === 'mid') ?? heads[0];
    if (!first) return null;
    const axis = new THREE.Vector3(...[first.direction.x, first.direction.y, first.direction.z]);
    const flat = new THREE.Vector3(first.position.x, 0, first.position.z + 0.02).normalize();
    const offset = {
      'head-top': axis.clone().addScaledVector(flat, 0.04),
      'head-side': flat.clone().addScaledVector(UP, 0.12),
      head: flat.clone().addScaledVector(UP, 0.75),
    }[kind];
    if (!offset) return null;
    return { target: [first.position.x, first.position.y, first.position.z], offset: offset.toArray(), distance: 0.19 };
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
      dimensions: this._snapshot.dimensions,
      phenology: this._snapshot.phenology,
      careHints: this._snapshot.careHints,
    };
  }

  serialize() {
    return {
      schemaVersion: 1,
      type: 'Rudbeckia',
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

export default Rudbeckia;
