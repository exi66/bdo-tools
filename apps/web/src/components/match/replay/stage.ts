// The three.js side of the arena: its model, the camera and the lines drawn in it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { download } from './download';

/** A point of the game: east, up and north, in its units (centimetres). */
export type Spot = [number, number, number];

/** Lines of one look: the ends of every segment, two points each. */
export interface Stroke {
  color: string;
  width: number;
  opacity: number;
  points: Spot[];
}

/** What the model holds that is not shown: what one walks through, and what one bumps into. */
const HIDDEN = ['decor', 'collision'];

/**
 * Surfaces of the game lying in one another (a slab on the ground, dirt on a wall) would flicker. Each mesh, and each
 * place of it, is drawn a few millimetres nearer to the eye, along the line of sight: it stays where it is on the screen
 * and only its depth changes. The ground is left as it is; decals go over what they lie on.
 */
function settle(root: THREE.Object3D) {
  let count = 0;
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || mesh.name === 'ground') return;
    const material = (mesh.material as THREE.Material).clone();
    let nearer = 0.005 + ((count++ * 3) % 8) * 0.0015;
    if (material.transparent) nearer += 0.02;
    else if (material.alphaTest > 0) nearer += 0.012;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.nearer = { value: nearer };
      shader.vertexShader = `uniform float nearer;\n${shader.vertexShader}`.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        float towards = nearer;
        #ifdef USE_INSTANCING
          towards += float(gl_InstanceID % 5) * 0.012;
        #endif
        gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - towards / length(mvPosition.xyz)), 1.0);`,
      );
    };
    mesh.material = material;
  });
}

/** Where the camera starts: north is up, as on a map. */
const START = new THREE.Vector3(0, 95, 110);
/** Following the fight: the ground kept around the fighters, the closest it comes and how fast it gets there. */
const MARGIN = 8;
const CLOSEST = 45;
const EASE_MS = 450;

export class Stage {
  private renderer = new THREE.WebGLRenderer({ antialias: true });
  private labels = new CSS2DRenderer();
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 1, 2000);
  private controls: OrbitControls;
  private observer: ResizeObserver;
  private lines: LineSegments2[] = [];
  /** The point of the game at the origin of the scene, as the model says it. */
  private origin: Spot;
  private ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  private colors = new Map<string, THREE.Color>();
  private disposed = false;
  /** How much of the bottom of the view is under the controls, in pixels. */
  private covered = 0;
  private host: HTMLElement;
  /** Where the camera is on its way to, if anywhere. */
  private goal: { target: THREE.Vector3; distance: number } | null = null;
  private following = false;
  /** What the wheel has made of the distance chosen while following, and the one last set. */
  private closeness = 1;
  private set = 0;
  private gliding = 0;

  constructor(host: HTMLElement, origin: Spot, onView: () => void) {
    this.host = host;
    this.origin = origin;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.labels.domElement.className = 'pointer-events-none absolute inset-0';
    host.append(this.renderer.domElement, this.labels.domElement);

    this.scene.background = new THREE.Color('#0b0d10');
    const sun = new THREE.DirectionalLight('#fff2dd', 3);
    sun.position.set(-1, 1.6, -1);
    this.scene.add(new THREE.HemisphereLight('#f2f5fa', '#8d8272', 4.2), sun);

    this.camera.position.copy(START);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = 20;
    this.controls.maxDistance = 280;
    this.controls.update();
    this.controls.addEventListener('change', () => {
      this.render();
      onView();
    });

    this.observer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: height } = host;
      this.renderer.setSize(width, height);
      this.labels.setSize(width, height);
      this.frame();
      this.render();
      onView();
    });
    this.observer.observe(host);
  }

  /** Keeps the arena in the middle of what is left over the controls. */
  cover(pixels: number) {
    this.covered = pixels;
    this.frame();
    this.render();
  }

  private frame() {
    const { clientWidth: width, clientHeight: height } = this.host;
    this.camera.aspect = width / (height || 1);
    // A view higher than it is wide steps back, or the sides of the arena are cut off.
    this.camera.zoom = Math.min(1, this.camera.aspect);
    // Sets the projection anew as well.
    this.camera.setViewOffset(width, height || 1, 0, this.covered / 2, width, height || 1);
  }

  /**
   * Keeps these in sight, coming closer as they gather: the angle stays the user's, and so does the wheel. With null the
   * whole arena is shown again.
   */
  follow(spots: Spot[] | null) {
    if (!spots) {
      if (!this.following) return;
      this.following = false;
      this.controls.enablePan = true;
      this.goal = { target: new THREE.Vector3(), distance: START.length() };
    } else {
      if (!spots.length) return;
      if (!this.following) {
        this.closeness = 1;
        this.set = 0;
      }
      this.following = true;
      // A pan would be taken back at once.
      this.controls.enablePan = false;
      const box = new THREE.Box3().setFromPoints(spots.map((s) => this.local(s)));
      const target = box.getCenter(new THREE.Vector3());
      const radius = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + MARGIN;
      const { clientHeight: height } = this.host;
      // What is under the controls shows nothing.
      const room = height / Math.max(height / 2, height - this.covered);
      const distance = (radius / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) * room;
      this.goal = { target, distance: Math.max(CLOSEST, distance) };
    }
    if (!this.gliding) this.glide(performance.now());
  }

  private glide(before: number) {
    this.gliding = requestAnimationFrame((now) => {
      const { goal, controls, camera } = this;
      if (!goal || this.disposed) return void (this.gliding = 0);
      const offset = camera.position.clone().sub(controls.target);
      let distance = offset.length();
      if (this.following && this.set) this.closeness *= distance / this.set;
      const wanted = THREE.MathUtils.clamp(
        goal.distance * (this.following ? this.closeness : 1),
        controls.minDistance,
        controls.maxDistance,
      );
      const share = 1 - Math.exp(-Math.max(0, now - before) / EASE_MS);
      const arrived = controls.target.distanceTo(goal.target) < 0.05 && Math.abs(distance - wanted) < 0.05;
      controls.target.lerp(goal.target, share);
      distance += (wanted - distance) * share;
      this.set = distance;
      camera.position.copy(controls.target).add(offset.setLength(distance));
      // Draws and tells of the move.
      controls.update();
      if (arrived && !this.following) this.goal = null;
      // While following it goes on watching for the wheel, and for where the fighters are next.
      if (this.goal) this.glide(now);
      else this.gliding = 0;
    });
  }

  /** Puts the arena under the players. */
  async load(url: string, onProgress: (share: number) => void) {
    const gltf = await new GLTFLoader().parseAsync(await download(url, onProgress), '');
    if (this.disposed) return;
    const { centre, base } = gltf.asset.extras as { centre: [number, number]; base: number };
    this.origin = [centre[0], base, centre[1]];
    for (const name of HIDDEN) {
      const layer = gltf.scene.getObjectByName(name);
      if (layer) layer.visible = false;
    }
    settle(gltf.scene);
    // The ground is seen at a slant, where its picture blurs without this.
    const anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    gltf.scene.traverse((o) => {
      const map = ((o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined)?.map;
      if (map) map.anisotropy = anisotropy;
    });
    this.scene.add(gltf.scene);
    this.render();
  }

  /** In place of a model that is not there. */
  blank() {
    this.scene.add(new THREE.GridHelper(192, 24, '#3a404a', '#23272e'));
    this.render();
  }

  local([x, y, z]: Spot) {
    const [cx, base, cz] = this.origin;
    // The scene is in metres and looks at the south.
    return new THREE.Vector3((x - cx) / 100, (y - base) / 100, -(z - cz) / 100);
  }

  /** Where a point is on the view, in pixels. */
  screen(spot: Spot) {
    const point = this.local(spot).project(this.camera);
    const { clientWidth: width, clientHeight: height } = this.host;
    return { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height, width, height };
  }

  add(object: THREE.Object3D) {
    this.scene.add(object);
    // A thing may come back with nothing else changing, as when React runs the effects twice in development.
    queueMicrotask(() => this.render());
  }

  /** Moves a thing to a point of the game; of two at one place the one of the higher order is over the other. */
  place(object: THREE.Object3D, spot: Spot, order: number) {
    object.position.copy(this.local(spot));
    object.renderOrder = order;
  }

  remove(object: THREE.Object3D) {
    this.scene.remove(object);
  }

  /** Replaces the lines with these. Points handed over again as the same array are not built anew. */
  draw(strokes: Stroke[]) {
    strokes.forEach((stroke, i) => {
      let line = this.lines[i];
      if (!line) {
        line = this.lines[i] = new LineSegments2(new LineSegmentsGeometry(), new LineMaterial({ transparent: true }));
        this.scene.add(line);
      }
      line.visible = stroke.points.length > 0;
      if (!line.visible) return;
      if (line.userData.points !== stroke.points) {
        line.userData.points = stroke.points;
        line.geometry.dispose();
        line.geometry = new LineSegmentsGeometry().setPositions(stroke.points.flatMap((p) => this.local(p).toArray()));
      }
      line.material.color = this.color(stroke.color);
      line.material.linewidth = stroke.width;
      line.material.opacity = stroke.opacity;
    });
  }

  /** A colour of the theme, which CSS alone can tell. */
  private color(name: string) {
    let color = this.colors.get(name);
    if (!color) {
      this.ink.fillStyle = getComputedStyle(this.host).getPropertyValue(name);
      this.ink.fillRect(0, 0, 1, 1);
      const [r, g, b] = this.ink.getImageData(0, 0, 1, 1).data;
      color = new THREE.Color().setRGB(r! / 255, g! / 255, b! / 255, THREE.SRGBColorSpace);
      this.colors.set(name, color);
    }
    return color;
  }

  render() {
    if (this.disposed) return;
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.gliding);
    this.observer.disconnect();
    this.controls.dispose();
    this.scene.traverse((o) => {
      const { geometry, material } = o as THREE.Mesh;
      geometry?.dispose();
      if (!material) return;
      const one = material as THREE.MeshBasicMaterial;
      one.map?.dispose();
      one.dispose();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.labels.domElement.remove();
  }
}
