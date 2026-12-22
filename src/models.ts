import type { CustomLayerInterface, Map as MapLibre, Point } from 'maplibre-gl';
import {
  AmbientLight,
  Camera,
  DirectionalLight,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Raycaster,
  Scene,
  Vector3,
  WebGLRenderer,
  type MeshStandardMaterial
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { MONUMENTS, type Monument } from './monuments';
import { EARTH_RADIUS, groundDistance, moved, project, WORLD, type Place } from './terrain';

const RANGE = 15_000;
const MIN_ZOOM = 12;
const HIDDEN = 0.35;
const CUTOUT = 0.3;
const RETRY = 10_000;

interface Model {
  scene: Scene;
  materials: MeshLambertMaterial[];
  onScreen: Matrix4;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function load(url: URL): Promise<Model> {
  const { scene: group } = await loader.loadAsync(url.href);
  const materials: MeshLambertMaterial[] = [];
  group.traverse(node => {
    if (node instanceof Mesh) {
      const { map, color, side, transparent, vertexColors }: MeshStandardMaterial = node.material;
      const material = new MeshLambertMaterial({ map, side, vertexColors });
      material.color.copy(color);
      material.alphaTest = transparent ? CUTOUT : 0;
      material.userData.color = color;
      node.material = material;
      materials.push(material);
    }
  });
  const sun = new DirectionalLight('#ffffff', 2);
  sun.position.set(-1, 1.6, 1.2);
  const sky = new DirectionalLight('#cfe0ff', 1.6);
  sky.position.set(1, 0.6, -0.5);
  const scene = new Scene();
  scene.add(group, sun, sky, new AmbientLight('#ffffff', 1.1));
  return { scene, materials, onScreen: new Matrix4() };
}

export class Models {
  readonly layer: CustomLayerInterface = {
    id: 'line-of-sight-models',
    type: 'custom',
    renderingMode: '3d',
    onAdd: (map, gl) => {
      this.renderer = new WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl as WebGL2RenderingContext
      });
      this.renderer.autoClear = false;
    },
    onRemove: () => this.renderer.dispose(),
    render: (_, { defaultProjectionData }) => this.render(defaultProjectionData.fallbackMatrix)
  };
  private readonly map: MapLibre;
  private readonly camera = new Camera();
  private readonly models = new Map<Monument, Model>();
  private readonly asked = new Set<Monument>();
  private renderer: WebGLRenderer;
  private hidden = new Set<string>();

  constructor(map: MapLibre) {
    this.map = map;
  }

  shade(hidden: string[]): void {
    this.hidden = new Set(hidden);
    this.models.forEach(({ materials }, { name }) => {
      const light = this.hidden.has(name) ? HIDDEN : 1;
      materials.forEach(({ color, userData }) => color.copy(userData.color).multiplyScalar(light));
    });
    this.map.triggerRepaint();
  }

  at({ x, y }: Point): { place: Place; name: string } | undefined {
    const { clientWidth, clientHeight } = this.map.getContainer();
    const hits = this.near().flatMap(monument => {
      const model = this.models.get(monument);
      if (!model) {
        return [];
      }
      const toModel = model.onScreen.clone().invert();
      const [from, to] = [-1, 1].map(depth =>
        new Vector3((x / clientWidth) * 2 - 1, 1 - (y / clientHeight) * 2, depth).applyMatrix4(toModel)
      );
      const [hit] = new Raycaster(from, to.sub(from).normalize()).intersectObject(model.scene);
      return hit ? [{ monument, hit }] : [];
    });
    const [nearest] = hits.sort((a, b) => a.hit.distance - b.hit.distance);
    if (!nearest) {
      return undefined;
    }
    const { monument, hit } = nearest;
    const place = moved(moved(monument, 90, hit.point.x), 180, hit.point.z);
    return { place, name: monument.name };
  }

  private near(): Monument[] {
    const centre = this.map.getCenter();
    return this.map.getZoom() < MIN_ZOOM
      ? []
      : MONUMENTS.filter(monument => groundDistance(centre, monument) < RANGE);
  }

  private render(flat: ArrayLike<number>): void {
    const { lat } = this.map.getCenter();
    for (const monument of this.near()) {
      const model = this.models.get(monument);
      if (!model) {
        void this.load(monument);
        continue;
      }
      const { x, y } = project(monument);
      const across = 1 / (2 * Math.PI * EARTH_RADIUS * Math.cos((monument.lat * Math.PI) / 180));
      const up = 1 / (2 * Math.PI * EARTH_RADIUS * Math.cos((lat * Math.PI) / 180));
      const ground = this.map.queryTerrainElevation(monument) ?? 0;
      model.onScreen.set(
        across, 0, 0, x / WORLD,
        0, 0, across, y / WORLD,
        0, up, 0, ground * up,
        0, 0, 0, 1
      );
      model.onScreen.premultiply(new Matrix4().fromArray(flat));
      this.camera.projectionMatrix.copy(model.onScreen);
      this.renderer.resetState();
      this.renderer.render(model.scene, this.camera);
    }
  }

  private async load(monument: Monument): Promise<void> {
    if (this.asked.has(monument)) {
      return;
    }
    this.asked.add(monument);
    try {
      this.models.set(monument, await load(monument.model));
    } catch (error) {
      console.error(error);
      setTimeout(() => this.asked.delete(monument), RETRY);
      return;
    }
    this.shade([...this.hidden]);
  }
}
