import * as THREE from 'three';

import { createLeafMaterialSet, keepAuthoredNormalsOnBackFaces } from '../../leaf-material.js';
import { createLeafCardGeometry } from '../../leaf-geometry.js';
import { MAGNUS_HEAD_DEFORMATION, setInstanceDeformation } from '../../instance-deformation.js';
import { PlantRenderer } from '../../plant-renderer.js';
import { composeSegmentMatrix, makeBasisQuaternion, vector } from '../../plant-transforms.js';
import { sharedTexture } from '../../shared-resources.js';
import {
  CALICO_BLOOM_CELLS,
  createCalicoBloomTexture,
  createCalicoHeadGeometry,
  createCalicoHeadTexture,
  createLanceLeafTexture,
} from './geometry.js';
import { CALICO_PROFILE } from './calico.js';
import { BLOOM_CARDS_PER_SPRAY, BLOOM_CARD_FAN, createLateriflorumModel, evaluateLateriflorumModel } from './model.js';

const UP = new THREE.Vector3(0, 1, 0);
const INSTANCE_KINDS = Object.freeze(['stems', 'leaves', 'heads']);
const LEAF_POOL_HEADROOM = 1.5;

/**
 * A head is a small cup, a ray plate (a quad) and a disc cone: 13
 * triangles at band 0, then 5 and 3. The rays are a texture (rule 9).
 */
/** A stable number in [0, 1) from an id. */
function stableShare(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

const HEAD_LADDER = Object.freeze([
  Object.freeze({ sides: 0, discSides: 2, cupSides: 3, puff: 1 }),
  Object.freeze({ sides: 0, discSides: 1, cupSides: 0, puff: 0 }),
  Object.freeze({ sides: 0, discSides: 1, cupSides: 0, puff: 0 }),
]);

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

const STEM_SECTION_STRIDE = 1;
const STEM_GREEN = new THREE.Color(0x7f9a58);
const STEM_RED = new THREE.Color(0x8a5a45);
const STEM_DRY = new THREE.Color(0x5e4a3a);
const STEM_WEATHERED = new THREE.Color(0x4e4036);

const LEAF_GREEN = new THREE.Color(0x6a9246);
const LEAF_BRONZE = new THREE.Color(0x8a7340);
const LEAF_AUTUMN = new THREE.Color(0x7d5e34);
const LEAF_YELLOW = new THREE.Color(0xa09a50);
const LEAF_DEAD = new THREE.Color(0x4a3727);
/** Fallen leaves are a lighter tan-brown than the soil under them, so litter reads on the ground. */
const LEAF_LITTER = new THREE.Color(0x9a7a4c);

const clamp01 = (value) => Math.max(0, Math.min(1, value));

const HEAD_WHITE = [1, 1, 1];
const HEAD_FADING = [0.97, 0.95, 0.93];
const HEAD_SEED = [1, 0.98, 0.94];
const HEAD_WINTER_FRESH = [0.6, 0.46, 0.33];
const HEAD_WINTER_OLD = [0.44, 0.33, 0.23];

const RAY_MORPH_VERSION = 'lateriflorum-head-morph-v2';

/**
 * Per-head shader state, packed into the instance colour (each channel's
 * remainder modulo two is the real tint; the quotient is state):
 * red: 0 normal, 1 spent head (shows its pappus), 2 fading (rays shrinking and drooping);
 * green: disc hue in 255 steps (0 cream-yellow, 0.38 pink, 0.7 magenta, 1 dark);
 * blue: ray visibility in 255 steps. One head kind, one draw, through every stage.
 * The disc takes its own colour, independent of the white rays. Adapted from the
 * coneflower and New England aster morphs (rule 7 forbids importing them); the
 * attribute names are this plant's own.
 */
/**
 * Bloom cards ride in the leaf mesh and its draw call: a leaf instance whose colour red channel is 2 or more is a
 * card, not a leaf. Red carries 2 + the card's strength (how much of its segment is in bloom), green the
 * plate cell (0, 0.5, 1: young, mid, late discs), blue the share gone to seed (brown). Strength is the alpha
 * of the strip, so a fading card thins out; the plate holds the white rays and coloured dots.
 */
const BLOOM_VERSION = 'lateriflorum-bloom-cards-v1';
function installBloomCards(material, bloomTexture) {
  const previousCompile = material.onBeforeCompile.bind(material);
  const previousCacheKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    previousCompile(shader, renderer);
    shader.uniforms.uBloomMap = { value: bloomTexture };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vBloom;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#if defined(USE_INSTANCING_COLOR)
  float bloomCard = step(2.0, instanceColor.r);
  vBloom = vec4(bloomCard, clamp(instanceColor.r - 2.0, 0.0, 1.0), floor(clamp(instanceColor.g, 0.0, 1.0) * ${(CALICO_BLOOM_CELLS - 1).toFixed(1)} + 0.5), clamp(instanceColor.b, 0.0, 1.0));
  vColor.rgb = mix(vColor.rgb, vec3(1.0), bloomCard);
#else
  vBloom = vec4(0.0);
#endif`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uBloomMap;\nvarying vec4 vBloom;')
      .replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D(map, vMapUv);
  if (vBloom.x > 0.5) {
    sampledDiffuseColor = texture2D(uBloomMap, vec2((vMapUv.x + vBloom.z) / ${CALICO_BLOOM_CELLS.toFixed(1)}, vMapUv.y));
    sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(0.5, 0.36, 0.22) * (0.6 + 0.4 * sampledDiffuseColor.r), vBloom.w);
    sampledDiffuseColor.a *= smoothstep(0.0, 0.6, vBloom.y);
  }
  diffuseColor *= sampledDiffuseColor;
#endif`,
      );
  };
  material.customProgramCacheKey = () => `${previousCacheKey()}|${BLOOM_VERSION}`;
  material.needsUpdate = true;
  return material;
}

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
      // The plate marks the disc's centre dot with a darker texel; here it becomes the centre colour, with a sharp edge.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vCalicoDisc;\nvarying vec3 vCalicoCentre;')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
#ifdef USE_MAP
  float calicoDot = vCalicoDisc * smoothstep(0.9, 0.6, texture2D(map, vMapUv).r);
  diffuseColor.rgb = mix(diffuseColor.rgb, vCalicoCentre, calicoDot);
#endif`,
        );
    }
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float calicoRay;
attribute float calicoHead;
attribute float calicoDisc;
attribute vec3 calicoBudPos;
attribute vec3 calicoBudColor;
varying float vCalicoDisc;
varying vec3 vCalicoCentre;
vec3 calicoDiscColour(float h) {
  vec3 c0 = vec3(1.0, 0.74, 0.10);
  vec3 c1 = vec3(0.88, 0.52, 0.52);
  vec3 c2 = vec3(0.62, 0.12, 0.38);
  vec3 c3 = vec3(0.27, 0.11, 0.13);
  vec3 c = h < 0.38 ? mix(c0, c1, h / 0.38) : (h < 0.7 ? mix(c1, c2, (h - 0.38) / 0.32) : mix(c2, c3, clamp((h - 0.7) / 0.3, 0.0, 1.0)));
  return pow(c, vec3(2.2));
}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
#if defined(USE_INSTANCING_COLOR)
  vec3 calicoTint = instanceColor;
#elif defined(USE_INSTANCING_COLOR_INDIRECT)
  vec3 calicoTint = getColorTexture().rgb;
#else
  vec3 calicoTint = vec3(1.0, 1.0, 511.0);
#endif
  float calicoCode = clamp(floor(calicoTint.r * 0.5), 0.0, 2.0);
  float calicoSpent = step(0.5, calicoCode) * step(calicoCode, 1.5);
  float calicoFading = step(1.5, calicoCode);
  float calicoHue = clamp(floor(calicoTint.g * 0.5) / 255.0, 0.0, 1.0);
  float calicoRayVis = clamp(floor(calicoTint.b * 0.5) / 255.0, 0.0, 1.0);
  // Pappus cards show only on spent heads.
  transformed.xz *= mix(1.0, calicoSpent, calicoHead);
  transformed.y = mix(transformed.y, 1.0, calicoHead * (1.0 - calicoSpent));
  transformed.xz *= mix(1.0, calicoRayVis, calicoRay);
  // Spent and fading rays droop as they shrink.
  transformed.y -= calicoRay * max(calicoSpent, calicoFading) * (1.0 - calicoRayVis) * 0.003;
  // A bud (no rays yet, not spent, not fading) folds the ray star and disc into a green ovoid.
  float calicoBudFold = (1.0 - calicoRayVis) * (1.0 - calicoSpent) * (1.0 - calicoFading);
  transformed = mix(transformed, calicoBudPos, calicoBudFold * (1.0 - calicoHead));
#if ${shadowPass ? '0' : '1'}
  vec3 calicoTintRgb = vec3(mod(calicoTint.r, 2.0), mod(calicoTint.g, 2.0), mod(calicoTint.b, 2.0));
  vColor.rgb = color.rgb * calicoTintRgb;
  vec3 calicoDiscRgb = calicoDiscColour(calicoHue);
  vColor.rgb = mix(vColor.rgb, calicoDiscRgb * calicoTintRgb, calicoDisc);
  // The disc's centre: a clean orange-red dot while young, a darker shade of the disc once it is pink or magenta.
  vec3 calicoDot = pow(vec3(0.90, 0.48, 0.10), vec3(2.2));
  vCalicoCentre = mix(calicoDot, calicoDiscRgb * 0.45, smoothstep(0.12, 0.45, calicoHue)) * calicoTintRgb;
  vCalicoDisc = calicoDisc;
#if defined(USE_MAP) && defined(USE_INSTANCING)
  // Each head takes one of the plate's three ray cells (14, 17 or 20 rays) by its place on the plant.
  float calicoVariant = floor(fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 3.0);
  vMapUv.x += calicoVariant * 0.2 * (1.0 - calicoHead) * (1.0 - calicoDisc);
#endif
  // The cup dries to tan once the head is fading or spent.
  float calicoIsCup = (1.0 - calicoRay) * (1.0 - calicoDisc) * (1.0 - calicoHead);
  vColor.rgb = mix(vColor.rgb, vec3(0.16, 0.10, 0.045) * calicoTintRgb, calicoIsCup * (calicoSpent + 0.5 * calicoFading));
  vColor.rgb = mix(vColor.rgb, calicoBudColor * calicoTintRgb, calicoBudFold * (1.0 - calicoHead));
#endif`,
      );
  };
  material.customProgramCacheKey = () =>
    `${previousCacheKey()}|${RAY_MORPH_VERSION}|${shadowPass ? 'shadow' : 'surface'}`;
  material.needsUpdate = true;
  return setInstanceDeformation(material, MAGNUS_HEAD_DEFORMATION);
}

/**
 * Symphyotrichum lateriflorum, calico aster.
 *
 * Herbaceous like Echinacea and New England aster: the crown persists and
 * everything above it is rebuilt each year. Stems, branches and twigs are one
 * instanced tube kind; leaves are small sessile lance cards; each head is one
 * instance of a small cup, white ray plate and a disc whose colour runs cream,
 * pink, magenta with the head's age.
 */
export class Lateriflorum extends PlantRenderer {
  #model;

  constructor(options = {}) {
    const cultivar = options.cultivar ?? CALICO_PROFILE.cultivar;
    if (cultivar !== CALICO_PROFILE.cultivar) {
      throw new RangeError('This renderer currently supports only the straight species profile.');
    }
    const leafPlate = sharedTexture('lateriflorum/lance-leaf', {}, createLanceLeafTexture);
    super({
      profile: CALICO_PROFILE,
      organKinds: INSTANCE_KINDS,
      namePrefix: 'Lateriflorum',
      detailStrideSalt: 'symphyotrichum-lateriflorum-detail',
      plantId: options.plantId ?? `symphyotrichum-lateriflorum:${options.seed ?? 1790}`,
      seed: options.seed ?? 1790,
      maxYears: options.maxYears ?? CALICO_PROFILE.architecture.modelHorizonYears,
      ageYears: options.ageYears ?? 5,
      dayOfYear: options.dayOfYear ?? 270,
      assets: options.assets ?? {},
      defaultLeafPlate: leafPlate,
      extraStateKeys: ['seasonProfile', 'offsetDays'],
      lodLevels: options.lodLevels ?? DEFAULT_LOD_LEVELS,
      leafWind: {
        strength: new THREE.Vector3(0.05, 0, 0.05),
        frequency: 0.42,
        scale: 0.6,
        ...options.leafWind,
      },
    });
    this.seasonProfile = options.seasonProfile ?? 'typical';
    this.offsetDays = options.offsetDays ?? 0;
    this.#model = createLateriflorumModel({ seed: this.seed, maxYears: this.maxYears });
    this._initialiseEvents(options.events ?? []);
    this._runtime.identities = new Map();

    this.#createMaterials();
    this.#buildStableGraph();
    this._createWoodMesh(this._materials.stem);
    this.#createInstances();
    this.setTime({ ageYears: this.ageYears, dayOfYear: this.dayOfYear });
  }

  #createMaterials() {
    const leaf = createLeafMaterialSet({
      name: 'Lateriflorum_Leaves',
      map: this._assets.leaf.map,
      tint: this._assets.leaf.tint,
      alphaTest: this._assets.leaf.alphaTest,
      roundedNormals: true,
      wind: this._leafWind,
      windVariant: 'lateriflorum-leaves',
    });
    this._protect('_bloomTexture');
    this._bloomTexture = sharedTexture('lateriflorum/bloom-plate', {}, createCalicoBloomTexture);
    installBloomCards(leaf.surface, this._bloomTexture);
    this._resources.trackMaterial(leaf.surface);
    this._resources.trackMaterial(leaf.depth);
    this._resources.trackMaterial(leaf.distance);
    this._protect('_headTexture');
    this._headTexture = sharedTexture('lateriflorum/head-plate', {}, createCalicoHeadTexture);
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
          // Seen from behind a white head must not go near black.
          emissive: 0x404040,
          emissiveIntensity: 0.6,
        }),
      ),
    );
    head.alphaToCoverage = true;
    this._materials = {
      // A little emissive keeps a thin stem that happens to lie along the sun's rays from going black (no direct light on a cylinder parallel to the light).
      stem: this._material({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x201c14 }),
      leaf: leaf.surface,
      leafDepth: leaf.depth,
      leafDistance: leaf.distance,
      head,
      headDepth: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDepthMaterial({
            name: 'Lateriflorum_Head_Depth',
            side: THREE.DoubleSide,
            depthPacking: THREE.RGBADepthPacking,
          }),
          { shadowPass: true },
        ),
      ),
      headDistance: this._resources.trackMaterial(
        installHeadMorph(
          new THREE.MeshDistanceMaterial({ name: 'Lateriflorum_Head_Distance', side: THREE.DoubleSide }),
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
      for (const axis of shoot.axes) if (axis.drawn) add('stems', axis.points.length - 1);
      add('leaves', Math.ceil(shoot.leaves.length * LEAF_POOL_HEADROOM) + shoot.sprays.length * BLOOM_CARDS_PER_SPRAY * BLOOM_CARD_FAN);
      add('heads', shoot.heads.length);
    }
    this._sizeInstancePool({ historicalCounts, annualOrganCounts: new Map(), unknownYearCounts });
  }

  #createInstances() {
    this._addInstancedOrgan('stems', {
      name: 'Lateriflorum_HerbaceousStems',
      geometries: [this._stemGeometry(3, { openEnded: true }), this._stemCardGeometry()],
      material: this._materials.stem,
      group: this._woodyGroup,
    });
    this._addInstancedOrgan('leaves', {
      name: 'Lateriflorum_LanceLeaves',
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
      name: 'Lateriflorum_Capitula',
      geometries: HEAD_LADDER.map((rung, level) =>
        this._sharedGeometry(`lateriflorum/head-${level}`, rung, createCalicoHeadGeometry),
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
    if (axis.cohort === 'dry') {
      return STEM_DRY.clone().lerp(STEM_WEATHERED, clamp01(axis.weathering * 0.8));
    }
    // Green in summer, redder as the season goes (Minnesota Wildflowers: red later), dark when dry.
    const reddish = (axis.kind === 'main' ? 0.3 : 0.2) + 0.5 * clamp01((phenology.dayOfYear - 225) / 70);
    return STEM_GREEN.clone().lerp(STEM_RED, clamp01(reddish)).lerp(STEM_DRY, clamp01(phenology.dryProgress * 0.9));
  }

  #leafColour(leaf) {
    if (leaf.litter) return LEAF_LITTER.clone().multiplyScalar(0.85 + 0.3 * Math.abs((leaf.roll * 7.3) % 1));
    const colour = LEAF_GREEN.clone();
    colour.lerp(LEAF_BRONZE, clamp01(leaf.newness));
    colour.lerp(LEAF_YELLOW, 0.5 * clamp01(leaf.senescence));
    colour.lerp(LEAF_AUTUMN, clamp01(leaf.autumnProgress * 1.2));
    colour.lerp(LEAF_DEAD, clamp01((leaf.autumnProgress - 0.3) * 1.5));
    return colour;
  }

  /** Instance colour for a head: tint plus the packed state the head shader reads. */
  #headInstanceColour(head) {
    let tint = HEAD_WHITE;
    let code = 0;
    switch (head.stage) {
      case 'fading':
        tint = HEAD_FADING;
        code = 2;
        break;
      case 'seed':
        tint = HEAD_SEED;
        code = 1;
        break;
      case 'winter':
        tint = HEAD_WINTER_FRESH.map((v, i) => v + (HEAD_WINTER_OLD[i] - v) * clamp01(head.weathering));
        code = 1;
        break;
      default:
        break;
    }
    return new THREE.Color(
      tint[0] + 2 * code,
      tint[1] + 2 * Math.round(clamp01(head.discHue) * 255),
      tint[2] + 2 * Math.round(clamp01(head.rayVisibility) * 255),
    );
  }

  #setAxis(axis, phenology) {
    if (!axis.drawn) return 0;
    // Past band 0 peduncles are dropped (none is drawn now: heads sit on the twig tip).
    if (axis.kind === 'peduncle' && this._detail.leafStride >= 3) return 0;
    // At the coarsest band only half the twigs are drawn (a stable subset).
    if (axis.kind === 'twig' && this._detail.leafStride >= 5 && this._organDetailScale(axis.id, 2, 1) <= 0) {
      return 0;
    }
    const segment = new THREE.Object3D();
    let written = 0;
    for (let index = 0; index < axis.points.length - 1; index += STEM_SECTION_STRIDE) {
      const endIndex = Math.min(index + STEM_SECTION_STRIDE, axis.points.length - 1);
      const start = vector(axis.points[index]);
      const end = vector(axis.points[endIndex]);
      if (start.distanceToSquared(end) <= 1e-12) continue;
      const sourceRadius = axis.radii[Math.min(index, axis.radii.length - 1)];
      const radius = Math.max(0.0003, sourceRadius * axis.radiusScale);
      composeSegmentMatrix(segment, start, end, radius);
      this._writeInstance(
        'stems',
        this.#identity(`${axis.id}:segment:${index}`, 'stem-segment'),
        segment.matrix,
        this.#stemColour(axis, phenology),
      );
      written += 1;
    }
    return written;
  }

  /** A bloom card: a strip along the spray, written into the leaf mesh as a leaf-shaped instance with a card colour. */
  #setBloomCard(card, widen) {
    const direction = vector(card.direction, UP).normalize();
    const normal = vector(card.normal, new THREE.Vector3(0, 0, 1)).normalize();
    const quaternion = makeBasisQuaternion(direction, normal);
    const hueCell = card.hue < 0.25 ? 0 : card.hue < 0.62 ? 0.5 : 1;
    this._writeInstance(
      'leaves',
      this.#identity(card.id, 'bloom-card'),
      new THREE.Matrix4().compose(
        vector(card.position),
        quaternion,
        new THREE.Vector3(card.widthM * widen, card.lengthM * widen, card.widthM * widen),
      ),
      new THREE.Color(2 + card.fade, hueCell, card.brown),
    );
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

  #setHead(head, detailScale) {
    const direction = vector(head.direction, UP).normalize();
    const quaternion = makeBasisQuaternion(direction, UP);
    quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(UP, head.spin));
    const size = head.visualScale * head.headScale * detailScale;
    this._writeInstance(
      'heads',
      this.#identity(head.id, 'flower-head'),
      new THREE.Matrix4().compose(vector(head.position), quaternion, new THREE.Vector3(size, size, size)),
      this.#headInstanceColour(head),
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
    let visibleBloomCards = 0;
    let visibleHeads = 0;
    let visibleFlowers = 0;
    let visibleFlowerBuds = 0;
    let visibleFadedHeads = 0;
    let visibleSeedHeads = 0;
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
      this.#setLeaf(leaf, detailScale);
      visibleLeaves += 1;
      if (leaf.litter) visibleLitterLeaves += 1;
    }
    // Bloom cards stay at every band; where heads are a few pixels wide they carry the bloom, a little wider.
    const widen = this._detail.leafScale ?? 1; // the same widening as the leaves, so the leaf mesh keeps one scale per band
    for (const card of snapshot.cards ?? []) {
      // At the coarsest band only one of each pair of cards is drawn, wider.
      if (this._detail.organLevel >= 2 && card.id.endsWith(':1')) continue;
      this.#setBloomCard(card, widen);
      visibleBloomCards += 1;
    }
    // Every head survives every band: it is the plant's signature.
    // At the coarsest band a stable three in five heads are drawn, each a third wider, so the plant keeps its white
    // without paying for every 3 mm head.
    // Band 1 draws four in five, each an eighth wider; band 2 draws three in five, each a third wider.
    const keepShare = this._detail.organLevel >= 2 ? 0.5 : this._detail.organLevel >= 1 ? 0.8 : 1;
    const farThin = keepShare < 1;
    for (const head of snapshot.heads) {
      let detailScale = this._organDetailScale(head.id, 1, 1);
      if (detailScale <= 0) continue;
      if (farThin) {
        if (stableShare(head.id) >= keepShare) continue;
        detailScale *= Math.sqrt(1 / keepShare);
      }
      this.#setHead(head, detailScale);
      visibleHeads += 1;
      if (head.stage === 'bud') visibleFlowerBuds += 1;
      else if (head.stage === 'open' || head.stage === 'opening') visibleFlowers += 1;
      else if (head.stage === 'fading') visibleFadedHeads += 1;
      else visibleSeedHeads += 1;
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
      visibleBloomCards,
      visibleHeads,
      visibleFlowers,
      visibleFlowerBuds,
      visibleFadedHeads,
      visibleSeedHeads,
      ...this._drawCallStats(),
    };
  }

  _evaluate() {
    return evaluateLateriflorumModel(this.#model, {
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
   * Where the review camera should look for the close views the demo offers
   * ('spray', 'head', 'head-top', 'head-side'): one spray on the first stem's
   * lower branches, and the most telling head on it (an open head partway
   * out along it). Returns world-space `target`, a unit `offset` direction
   * from the target to the eye, and a `distance` in metres; null if the plant
   * has no spray at this age and day.
   */
  reviewFocus(kind = 'spray') {
    const snapshot = this._snapshot;
    const stem = snapshot.shoots[0];
    if (!stem) return null;
    const perSpray = new Map();
    for (const head of snapshot.heads) {
      if (head.stemId !== stem.id) continue;
      if (!perSpray.has(head.sprayId)) perSpray.set(head.sprayId, []);
      perSpray.get(head.sprayId).push(head);
    }
    const candidates = snapshot.sprays.filter((s) => s.stemId === stem.id && s.t < 0.999);
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      const ha = perSpray.get(a.id)?.length ?? 0;
      const hb = perSpray.get(b.id)?.length ?? 0;
      const fa = ha >= 12 ? 0 : 1;
      const fb = hb >= 12 ? 0 : 1;
      return fa - fb || Math.abs(a.t - 0.3) - Math.abs(b.t - 0.3);
    });
    const spray = candidates[0];
    const branch = snapshot.axes.find((a) => a.id === spray.branchId);
    if (!branch) return null;
    const at = (u) => {
      const last = branch.points.length - 1;
      const f = clamp01(u) * last;
      const i = Math.min(last - 1, Math.floor(f));
      return new THREE.Vector3().copy(branch.points[i]).lerp(vector(branch.points[i + 1]), f - i);
    };
    const tangent = at(0.7).sub(at(0.5)).normalize();
    const side = new THREE.Vector3().crossVectors(tangent, UP).normalize();
    const outward = tangent.clone().setY(0).normalize();
    const heads = perSpray.get(spray.id) ?? [];
    if (kind === 'spray') {
      const target = at(0.62);
      const offset = side.clone().multiplyScalar(0.8).addScaledVector(UP, 0.45).addScaledVector(outward, 0.1).normalize();
      return { target: target.toArray(), offset: offset.toArray(), distance: 0.55, near: 0.01 };
    }
    // A head partway out along the spray, most open, in mid disc colour if there is a choice.
    let best = null;
    let bestScore = -Infinity;
    for (const head of heads) {
      const open = head.stage === 'open' ? 1 : head.stage === 'opening' ? 0.5 : head.stage === 'fading' ? 0.7 : 0.2;
      const score = open * 2 - Math.abs(head.rank - 0.68) * 2 - Math.abs(head.discHue - 0.4);
      if (score > bestScore) {
        bestScore = score;
        best = head;
      }
    }
    const headPosition = best ? vector(best.position) : at(0.7);
    const facing = best ? vector(best.direction, UP).normalize() : UP.clone();
    const target = headPosition.clone().addScaledVector(facing, 0.003);
    let offset;
    if (kind === 'head-top') offset = facing.clone();
    else if (kind === 'head-side') offset = side.clone().addScaledVector(facing, 0.12).normalize();
    else offset = facing.clone().multiplyScalar(0.7).addScaledVector(side, 0.55).addScaledVector(outward, 0.3).normalize();
    const distance = kind === 'head' ? 0.05 : 0.04;
    return { target: target.toArray(), offset: offset.toArray(), distance, near: 0.003, headId: best?.id ?? null };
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
      type: 'Lateriflorum',
      plantId: this._plantId,
      species: CALICO_PROFILE.species,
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

export default Lateriflorum;
