import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CREAM, drawCourt, NIGHT, SANS } from "./draw";
import { dist, HOOP, isDefender, stateAt, type Step, type Timed } from "./engine";
import { courtOf, END_LINES, LANE_ARC, LANE_DASH } from "./shapes";
import type { Play, Pt } from "./types";

/**
 * The 3D court. One unit is one foot: X runs across the floor (0 is the middle), Y is up, and Z is the play's own y,
 * so the basket the offense attacks is at Z 5.25. It draws the same compiled steps as the flat court; heights, poses
 * and facing are worked out here because plays don't store them.
 */
export type View = "coach" | "side" | { player: string };
export type Frame = { step: Step; t: number };

const RED = "#a81c1c";
const SKIN = ["#e8b98f", "#8d5a3b", "#c98f63", "#f0cba8", "#6b4028"];
const HAIR = ["#2a1a12", "#120d0b", "#5b3a1f", "#8a5a2b", "#1a1210"];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DOWN = V(0, -1, 0);
const clamp = THREE.MathUtils.clamp;
/** How far to move toward a target this frame, so motion looks the same at any frame rate. */
const toward = (dt: number, seconds: number) => 1 - Math.exp(-dt / seconds);
const turn = (from: number, to: number, f: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * f;

const LEG = 1.38;
const ARM = 0.98;
const UPPER = 1.62;
/** Players are a little larger than life, so they read on a phone. */
const SIZE = 1.18;

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Middle joint and end of a two-part limb reaching for a target, bending toward `pole`. */
function reach(a: THREE.Vector3, target: THREE.Vector3, len: number, pole: THREE.Vector3): [THREE.Vector3, THREE.Vector3] {
  const d = target.clone().sub(a);
  const l = clamp(d.length(), 0.3, len * 2 - 0.02);
  d.normalize();
  const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  const mid = a.clone().addScaledVector(d, l / 2).addScaledVector(side, Math.sqrt(Math.max(0, len * len - (l * l) / 4)));
  return [mid, a.clone().addScaledVector(d, l)];
}

function place(part: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  part.position.copy(a);
  part.quaternion.setFromUnitVectors(DOWN, b.clone().sub(a).normalize());
}

/** A rounded limb hanging down from its top joint. */
function limb(len: number, r: number, material: THREE.Material) {
  const geometry = new THREE.CapsuleGeometry(r, len, 4, 10);
  geometry.translate(0, -len / 2, 0);
  return new THREE.Mesh(geometry, material);
}

class Figure {
  root = new THREE.Group();
  upper = new THREE.Group();
  tag: THREE.Sprite;
  heading = 0;
  look = 0;
  gait = 0;
  speed = 0;
  fresh = true;
  /** Where the hands are now, left then right, relative to the hips. */
  hands = [V(0.8, 0.5, 0.3), V(-0.8, 0.5, 0.3)];
  private hip = 2.6;
  private legs: THREE.Mesh[][];
  private arms: THREE.Mesh[][];
  private feet: THREE.Mesh[];
  private palms: THREE.Mesh[];

  constructor(readonly id: string) {
    const defender = isDefender(id);
    const n = Number(id.replace("x", "")) - 1;
    const cloth = new THREE.MeshStandardMaterial({ color: defender ? "#fffaf0" : "#2a211f", roughness: 0.8 });
    const trim = new THREE.MeshStandardMaterial({ color: defender ? RED : "#f2600c", roughness: 0.8 });
    const skin = new THREE.MeshStandardMaterial({ color: SKIN[(n + (defender ? 2 : 0)) % 5], roughness: 0.7 });
    const hair = new THREE.MeshStandardMaterial({ color: HAIR[(n + (defender ? 3 : 0)) % 5], roughness: 0.9 });
    const shoe = new THREE.MeshStandardMaterial({ color: defender ? RED : "#fffaf0", roughness: 0.6 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 0.75, 6, 16), cloth);
    torso.scale.set(1.12, 1, 0.68);
    torso.position.y = 0.9;
    this.root.scale.setScalar(SIZE);
    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.7, 0.75, 16), cloth);
    shorts.scale.z = 0.75;
    shorts.position.y = -0.1;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.585, 0.59, 0.12, 16), trim);
    belt.scale.z = 0.76;
    belt.position.y = 0.28;
    const neck = limb(0.3, 0.17, skin);
    neck.position.y = 2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 16), skin);
    head.position.y = 2.42;
    head.scale.set(0.92, 1.08, 1);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.475, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hair);
    cap.position.set(0, 2.47, -0.05);
    cap.rotation.x = -0.45;
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), hair);
    bun.position.set(0, 2.62, -0.52);
    this.upper.add(torso, shorts, belt, neck, head, cap, bun);

    const number = canvasTexture(128, 128, (ctx) => {
      ctx.font = `800 104px ${SANS}`;
      ctx.textAlign = "center";
      ctx.fillStyle = defender ? RED : CREAM;
      ctx.fillText(id.replace("x", ""), 64, 102);
    });
    for (const back of [false, true]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.82), new THREE.MeshStandardMaterial({ map: number, transparent: true, roughness: 0.8 }));
      plate.position.set(0, 1.06, back ? -0.4 : 0.4);
      if (back) plate.rotation.y = Math.PI;
      this.upper.add(plate);
    }

    const pair = (make: () => THREE.Mesh, to: THREE.Group) => [0, 1].map(() => { const m = make(); to.add(m); return m; });
    this.arms = [pair(() => limb(ARM, 0.17, skin), this.upper), pair(() => limb(ARM, 0.14, skin), this.upper)];
    this.palms = pair(() => new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), skin), this.upper);
    this.legs = [pair(() => limb(LEG, 0.25, skin), this.root), pair(() => limb(LEG, 0.18, skin), this.root)];
    this.feet = pair(() => {
      const g = new THREE.CapsuleGeometry(0.19, 0.5, 4, 10);
      g.rotateX(Math.PI / 2);
      g.translate(0, 0, 0.16);
      return new THREE.Mesh(g, shoe);
    }, this.root);
    this.root.add(this.upper);
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.userData.id = id; } });

    const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.5, 40), new THREE.MeshBasicMaterial({ color: defender ? RED : NIGHT, transparent: true, opacity: 0.75 }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    this.root.add(ring);

    const label = canvasTexture(128, 128, (ctx) => {
      ctx.beginPath();
      ctx.arc(64, 64, 56, 0, Math.PI * 2);
      ctx.fillStyle = defender ? "#fffaf0" : NIGHT;
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = defender ? RED : "#fffaf0";
      ctx.stroke();
      ctx.font = `800 ${defender ? 56 : 74}px ${SANS}`;
      ctx.textAlign = "center";
      ctx.fillStyle = defender ? RED : "#fffaf0";
      ctx.fillText(id.toUpperCase(), 64, defender ? 84 : 90);
    });
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: label }));
    this.tag.scale.setScalar(1.7);
    this.tag.position.y = 6.7;
    this.tag.userData.id = id;
    this.root.add(this.tag);
  }

  /** Feet, hips and lean. `v` is feet per second on the floor, `moved` is how far since the last frame. */
  body(dt: number, v: THREE.Vector3, moved: number, jump: number, low: boolean) {
    this.speed += (v.length() - this.speed) * (this.fresh ? 1 : toward(dt, 0.07));
    const amp = clamp(this.speed / 14, 0, 1);
    const local = v.clone().applyAxisAngle(V(0, 1, 0), -this.heading);
    if (local.lengthSq() > 0.01) local.normalize(); else local.set(0, 0, 1);
    const stride = 0.2 + 1.25 * amp;
    this.gait += (moved * Math.PI * 2) / (stride * 6.5);

    const hip = (low ? 2.3 : 2.62) - 0.12 * amp + Math.abs(Math.sin(this.gait)) * 0.16 * amp;
    this.hip += (hip - this.hip) * toward(dt, 0.1);
    this.root.position.y = jump;
    this.upper.position.y = this.hip;
    this.upper.rotation.x = (low ? 0.26 : 0.06) + 0.24 * amp * Math.max(0, local.z);

    for (const i of [0, 1]) {
      const side = i ? -1 : 1;
      const phase = this.gait + i * Math.PI;
      const reachOut = Math.cos(phase) * stride * Math.min(1, amp * 5);
      const lift = Math.max(0, -Math.sin(phase)) * 1.05 * amp + (jump ? 0.1 : 0);
      const wide = (low ? 0.78 : 0.45) * (1 - amp * 0.55);
      const foot = V(side * wide + local.x * reachOut, 0.24 + lift, local.z * reachOut + (low ? 0.1 : 0));
      const [knee, ankle] = reach(V(side * 0.34, this.hip - 0.1, 0), foot, LEG, V(side * 0.15, 0, 1));
      place(this.legs[0][i], V(side * 0.34, this.hip - 0.1, 0), knee);
      place(this.legs[1][i], knee, ankle);
      this.feet[i].position.copy(ankle).add(V(0, -0.04, 0));
      this.feet[i].rotation.x = lift * 0.8;
    }
  }

  /** Moves both hands toward their targets, given relative to the hips. */
  reachFor(dt: number, targets: THREE.Vector3[]) {
    for (const i of [0, 1]) {
      const side = i ? -1 : 1;
      this.hands[i].lerp(targets[i], this.fresh ? 1 : toward(dt, 0.05));
      const shoulder = V(side * 0.7, UPPER, 0);
      const [elbow, wrist] = reach(shoulder, this.hands[i], ARM, V(side * 0.7, -0.5, -0.6));
      place(this.arms[0][i], shoulder, elbow);
      place(this.arms[1][i], elbow, wrist);
      this.palms[i].position.copy(wrist);
    }
    this.fresh = false;
  }
}

function floorTexture() {
  const px = 26;
  const [w, h] = [66, 114];
  return canvasTexture(w * px, h * px, (ctx) => {
    ctx.scale(px, px);
    ctx.fillStyle = "#8f3a12";
    ctx.fillRect(0, 0, w, h);
    ctx.translate(8, 10);
    // Planks: a fixed pattern, so the floor is the same every time.
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let x = 0; x < 50; x += 0.5) {
      for (let y = 0; y < 94; ) {
        const len = y ? 5 + rand() * 6 : 1 + rand() * 9;
        ctx.fillStyle = `hsl(${35 + rand() * 4} ${62 + rand() * 8}% ${74 + rand() * 6}%)`;
        ctx.fillRect(x, y, 0.5, Math.min(len, 94 - y));
        y += len;
      }
    }
    ctx.lineWidth = 0.3;
    ctx.strokeStyle = "#fffaf0";
    const end = () => {
      ctx.fillStyle = "rgba(217, 72, 15, 0.62)";
      ctx.fillRect(19, 0, 12, 19);
      for (const l of END_LINES) ctx.stroke(new Path2D(l));
      ctx.setLineDash(LANE_DASH);
      ctx.stroke(new Path2D(LANE_ARC));
      ctx.setLineDash([]);
    };
    end();
    ctx.save();
    ctx.transform(1, 0, 0, -1, 0, 94);
    end();
    ctx.restore();
    ctx.fillStyle = "rgba(217, 72, 15, 0.5)";
    ctx.beginPath();
    ctx.arc(25, 47, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.stroke(new Path2D("M0 0H50V94H0ZM0 47H50"));
  });
}

function basket() {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: "#3a2f2b", roughness: 0.5, metalness: 0.3 });
  const orange = new THREE.MeshStandardMaterial({ color: "#f2500c", roughness: 0.45 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = !material.transparent;
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(6, 3.5, 0.12), new THREE.MeshStandardMaterial({ color: "#dff1ff", transparent: true, opacity: 0.28, roughness: 0.1 }), 0, 11.2, 4);
  const line = new THREE.MeshBasicMaterial({ color: "#fffaf0" });
  for (const [w, h, x, y] of [[6, 0.14, 0, 9.5], [6, 0.14, 0, 12.9], [0.14, 3.5, -3, 11.2], [0.14, 3.5, 3, 11.2], [2, 0.12, 0, 10.4], [2, 0.12, 0, 11.8], [0.12, 1.5, -1, 11.1], [0.12, 1.5, 1, 11.1]]) add(new THREE.BoxGeometry(w, h, 0.16), line, x, y, 4);
  const rim = add(new THREE.TorusGeometry(0.78, 0.07, 10, 36), orange, 0, 10, HOOP.y);
  rim.rotation.x = Math.PI / 2;
  add(new THREE.BoxGeometry(0.5, 0.12, 0.5), orange, 0, 9.98, 4.3);
  // Hung from the ceiling, like many school gyms, so no pole blocks the view from behind.
  for (const x of [-1.6, 1.6]) {
    const strut = add(new THREE.CylinderGeometry(0.035, 0.035, 18, 6), steel, x, 20.4, 1);
    strut.rotation.x = -0.32;
    strut.castShadow = false;
  }
  const net: number[] = [];
  const knot = (ring: number, i: number) => {
    const a = ((i + (ring % 2) / 2) / 12) * Math.PI * 2;
    const r = [0.76, 0.62, 0.52, 0.47][ring];
    return [Math.cos(a) * r, 10 - ring * 0.5, HOOP.y + Math.sin(a) * r];
  };
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 12; i++) net.push(...knot(ring, i), ...knot(ring + 1, i), ...knot(ring, i), ...knot(ring + 1, ring % 2 ? i + 1 : i - 1));
  const lines = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(net, 3));
  g.add(new THREE.LineSegments(lines, new THREE.LineBasicMaterial({ color: "#fffaf0" })));
  return g;
}

export class Stage {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.5, 400);
  private controls: OrbitControls;
  private sun = new THREE.DirectionalLight("#fff3dd", 2.6);
  private ball: THREE.Mesh;
  private figures = new Map<string, Figure>();
  private arrows: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; drawn: string };
  private view: View = "coach";
  private frame: Frame | null = null;
  private drawnStep: Step | null = null;
  private last = 0;
  private request = 0;
  private drop = { y: 10, v: 0 };
  /** The part of the floor being watched; follows the ball up and down a full court. */
  private focus = 20;
  private settle = true;

  constructor(private host: HTMLElement, private play: Play, private mirror: boolean) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.shadowMap.enabled = true;
    host.append(this.renderer.domElement);
    const { scene } = this;
    scene.background = new THREE.Color("#1b1210");
    scene.fog = new THREE.Fog("#1b1210", 90, 190);

    scene.add(new THREE.HemisphereLight("#fff6e6", "#7a4a2a", 1.7), this.sun, this.sun.target);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 5;
    this.sun.shadow.normalBias = 0.05;
    Object.assign(this.sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 130 });

    const flat = (w: number, h: number, material: THREE.Material, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, y, z);
      scene.add(m);
      return m;
    };
    flat(500, 500, new THREE.MeshStandardMaterial({ color: "#2a1b16", roughness: 1 }), -0.05, 47);
    flat(66, 114, new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.55 }), 0, 47).receiveShadow = true;
    const near = basket();
    const far = basket();
    far.rotation.y = Math.PI;
    far.position.z = 94;
    scene.add(near, far);

    // Bleachers on the far side of the floor from the sideline camera.
    const bench = new THREE.MeshStandardMaterial({ color: "#4a2c20", roughness: 0.9 });
    for (let i = 0; i < 7; i++) {
      const row = new THREE.Mesh(new THREE.BoxGeometry(3, 1.5 * (i + 1), 90), bench);
      row.position.set(-38 - i * 3, 0.75 * (i + 1), 47);
      row.receiveShadow = true;
      scene.add(row);
    }

    // Arrows are the flat court's own drawing, laid on the floor.
    const { view } = courtOf(play);
    const canvas = document.createElement("canvas");
    canvas.width = view.w * 18;
    canvas.height = view.h * 18;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    this.arrows = { canvas, texture, drawn: "" };
    flat(view.w, view.h, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }), 0.04, view.y + view.h / 2);

    for (const c of play.cones ?? []) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 20), new THREE.MeshStandardMaterial({ color: "#f2600c" }));
      cone.position.copy(this.at(c, 0.75));
      cone.castShadow = true;
      scene.add(cone);
    }
    for (const id of Object.keys(play.start)) {
      const f = new Figure(id);
      this.figures.set(id, f);
      scene.add(f.root);
    }
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.46, 24, 18), new THREE.MeshStandardMaterial({ color: "#f07a1c", roughness: 0.6 }));
    this.ball.castShadow = true;
    const seam = new THREE.MeshBasicMaterial({ color: "#3a1a08" });
    for (const r of [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.455, 0.016, 6, 32), seam);
      ring.rotation.set(r[0], r[1], 0);
      this.ball.add(ring);
    }
    scene.add(this.ball);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 95;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.resize();
    this.setView("coach");
    this.request = requestAnimationFrame(this.tick);
  }

  private at = (p: Pt, y = 0) => V((this.mirror ? 50 - p.x : p.x) - 25, y, p.y);

  show(frame: Frame) { this.frame = frame; }

  setView(view: View) {
    this.view = view;
    this.settle = true;
    this.controls.enabled = typeof view === "string";
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.settle = true;
  }

  /** The player under a point on the screen. */
  pick(clientX: number, clientY: number): string | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2), this.camera);
    const hit = ray.intersectObjects([...this.figures.values()].map((f) => f.root)).find((h) => h.object.userData.id);
    return hit ? hit.object.userData.id : null;
  }

  dispose() {
    cancelAnimationFrame(this.request);
    this.controls.dispose();
    this.scene.traverse((o) => {
      const { geometry, material } = o as THREE.Mesh;
      geometry?.dispose();
      for (const m of [material ?? []].flat()) {
        (m as THREE.MeshBasicMaterial).map?.dispose();
        m.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private tick = (time: number) => {
    this.request = requestAnimationFrame(this.tick);
    const dt = clamp((time - this.last) / 1000, 0.001, 0.1);
    this.last = time;
    if (!this.frame) return;
    this.pose(dt, this.frame);
    this.aim(dt);
    // A tag right in front of the camera would cover the play.
    for (const f of this.figures.values()) {
      const own = typeof this.view === "object" && this.view.player === f.id;
      f.tag.visible = !own && f.root.position.distanceTo(this.camera.position) > 15;
    }
    this.renderer.render(this.scene, this.camera);
  };

  private pose(dt: number, { step, t }: Frame) {
    const now = stateAt(step, t);
    const before = stateAt(step, Math.max(0, t - 0.03));
    const jumped = this.drawnStep !== step;
    this.drawnStep = step;
    this.drawArrows(step, t);

    const ballActs = step.acts.filter((a) => a.action.type === "pass" || a.action.type === "handoff" || a.action.type === "shot");
    const flight = ballActs.find((a) => t >= a.t0 && t < a.t1);
    const next = ballActs.find((a) => t < a.t0);
    const ballSpot = this.at(now.holder ? now.pos[now.holder] : now.ball ?? HOOP);
    const attacked = this.at(now.holder && now.pos[now.holder].y > 47 && isDefender(now.holder) ? { x: 25, y: 88.75 } : HOOP);

    for (const [id, f] of this.figures) {
      const p = this.at(now.pos[id]);
      const moved = Math.hypot(p.x - f.root.position.x, p.z - f.root.position.z);
      // A jump to another step: stand there right away instead of sliding over.
      if (moved > 4) f.fresh = true;
      f.root.position.set(p.x, 0, p.z);
      const v = p.clone().sub(this.at(before.pos[id])).divideScalar(0.03);
      const holding = now.holder === id;
      const own = ballActs.find((a) => a.action.from === id && t > a.t0 - 0.3 && t < a.t0 + 0.4);
      const coming = flight?.action.to === id;

      let face = ballSpot;
      if (own) face = this.at(own.path[own.path.length - 1]);
      else if (holding) face = next?.action.from === id && next.action.to && next.t0 - t < 0.5 ? this.at(now.pos[next.action.to]) : attacked;
      const running = v.length() > (isDefender(id) ? 9 : 6) && !own && !coming;
      const to = running ? v : face.clone().sub(p);
      const angle = Math.hypot(to.x, to.z) > 0.5 ? Math.atan2(to.x, to.z) : f.heading;
      const gaze = face.clone().sub(p);
      f.heading = turn(f.heading, angle, f.fresh ? 1 : toward(dt, 0.1));
      if (Math.hypot(gaze.x, gaze.z) > 1) f.look = turn(f.look, Math.atan2(gaze.x, gaze.z), f.fresh ? 1 : toward(dt, 0.45));
      f.root.rotation.y = f.heading;
      const shot = own?.action.type === "shot" ? clamp((t - own.t0 + 0.2) / 0.6, 0, 1) : 0;
      f.body(dt, v, f.fresh ? 0 : moved, Math.sin(shot * Math.PI) * 1.1, isDefender(id));
      f.root.updateMatrixWorld(true);
    }

    this.moveBall(dt, step, t, now, flight, ballActs, jumped);

    for (const [id, f] of this.figures) {
      const amp = clamp(f.speed / 14, 0, 1);
      const own = ballActs.find((a) => a.action.from === id && t >= a.t0 && t < a.t0 + 0.35);
      const swing = (i: number) => Math.cos(f.gait + (1 - i) * Math.PI) * amp;
      let hands = [0, 1].map((i) => V((i ? -1 : 1) * 0.72, 0.55 + 0.35 * amp + swing(i) * 0.35, 0.3 + swing(i) * 0.85));
      if (now.holder === id) {
        const b = f.upper.worldToLocal(this.ball.position.clone());
        const dribbling = step.acts.some((a) => a.action.type === "dribble" && a.action.from === id && t >= a.t0 && t < a.t1);
        hands = dribbling ? [V(0.95, 0.75, 0.75), V(b.x, Math.max(b.y + 0.45, -0.1), b.z)] : [V(b.x + 0.4, b.y, b.z - 0.05), V(b.x - 0.4, b.y, b.z - 0.05)];
      } else if (own) {
        hands = own.action.type === "shot" ? [V(0.25, 3.1, 0.7), V(-0.25, 3.2, 0.8)] : [V(0.3, 1.5, 1.8), V(-0.3, 1.5, 1.8)];
      } else if (flight?.action.to === id) {
        hands = [V(0.4, 1.5, 1.25), V(-0.4, 1.5, 1.25)];
      } else if (isDefender(id) && f.speed < 9) {
        hands = [V(1.5, 1.35, 0.9), V(-1.5, 1.35, 0.9)];
      } else if (step.acts.some((a) => a.action.type === "screen" && a.action.from === id && t > a.t1 - 0.15)) {
        hands = [V(-0.25, 1.05, 0.62), V(0.25, 0.85, 0.62)];
      }
      f.reachFor(dt, hands);
    }
  }

  private moveBall(dt: number, step: Step, t: number, now: ReturnType<typeof stateAt>, flight: Timed | undefined, acts: Timed[], jumped: boolean) {
    let to: THREE.Vector3;
    if (flight) {
      const { action, path, t0, t1 } = flight;
      const f = (t - t0) / (t1 - t0);
      const [a, b] = [this.at(path[0]), this.at(path[path.length - 1])];
      const along = b.clone().sub(a).normalize();
      const feet = dist(path[0], path[path.length - 1]);
      const shot = action.type === "shot";
      a.addScaledVector(along, Math.min(1.2, feet * 0.3)).setY(shot ? 8.6 : 4.5);
      if (!shot) b.addScaledVector(along, -Math.min(1.2, feet * 0.3));
      b.setY(shot ? 10.2 : 4.5);
      const arc = action.type === "handoff" ? 0 : shot ? Math.max(1.6, feet * 0.24) : Math.min(5, feet * 0.075);
      to = a.lerp(b, f);
      to.y += 4 * arc * f * (1 - f);
      this.drop = { y: 10, v: 0 };
    } else if (now.holder) {
      const f = this.figures.get(now.holder)!;
      const dribbling = step.acts.some((a) => a.action.type === "dribble" && a.action.from === now.holder && t >= a.t0 && t < a.t1);
      const shot = acts.find((a) => a.action.type === "shot" && a.action.from === now.holder && t < a.t0);
      const raise = shot ? clamp(1 - (shot.t0 - t) / 0.3, 0, 1) : 0;
      to = dribbling
        ? V(-0.85, 0.46 + 2.1 * Math.abs(Math.cos((t * Math.PI) / 0.5)), 1.15)
        : V(0, 3.5 + 3.4 * raise, 1.15 - 0.35 * raise);
      f.root.localToWorld(to);
    } else {
      // Through the net, then a couple of bounces. The play's clock may already have stopped, so this keeps its own time.
      const scored = acts.some((a) => a.action.type === "shot" && t >= a.t1);
      if (!scored) this.drop = { y: 0.46, v: 0 };
      this.drop.v -= 30 * dt;
      this.drop.y += this.drop.v * dt;
      if (this.drop.y < 0.46) this.drop = { y: 0.46, v: this.drop.v < -3 ? -this.drop.v * 0.55 : 0 };
      const loose = now.ball ?? HOOP;
      to = this.at({ x: loose.x, y: scored ? (loose.y > 47 ? 88.75 : HOOP.y) : loose.y }, this.drop.y);
    }
    const travel = to.distanceTo(this.ball.position);
    this.ball.position.lerp(to, jumped && travel > 4 ? 1 : toward(dt, 0.025));
    this.ball.rotation.x -= travel * 0.4;
  }

  private drawArrows(step: Step, t: number) {
    const { canvas, texture } = this.arrows;
    const key = `${step.acts.map((a) => a.action.id).join()}|${step.acts.map((a) => (t >= a.t1 ? 1 : 0)).join("")}`;
    if (key === this.arrows.drawn) return;
    this.arrows.drawn = key;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const court = { ...courtOf(this.play), floor: 47.5, outline: [], k: 1 };
    drawCourt(ctx, 0, 0, canvas.width, { court, step, cones: [], mirror: this.mirror, bare: true, now: { t, pos: {}, ball: null } });
    texture.needsUpdate = true;
  }

  private aim(dt: number) {
    const { camera, controls, view } = this;
    const full = this.play.court === "full";
    const want = full ? clamp(this.ball.position.z, 12, 80) : 19;
    const shift = this.settle ? want - this.focus : (want - this.focus) * toward(dt, 0.55);
    this.focus += shift;
    this.sun.position.set(18, 62, this.focus + 14);
    this.sun.target.position.set(0, 0, this.focus);

    if (typeof view === "object") {
      const f = this.figures.get(view.player);
      if (!f) return;
      const ahead = V(Math.sin(f.look), 0, Math.cos(f.look));
      const spot = f.root.position.clone().setY(0);
      const to = spot.clone().addScaledVector(ahead, -10).setY(10);
      camera.position.lerp(to, this.settle ? 1 : toward(dt, 0.05));
      controls.target.lerp(spot.addScaledVector(ahead, 11).setY(2.5), this.settle ? 1 : toward(dt, 0.05));
      camera.lookAt(controls.target);
      this.settle = false;
      return;
    }
    if (this.settle) {
      // Narrow screens need to stand further back to fit the width of the floor.
      const back = Math.max(1, 1.3 / camera.aspect) ** 0.95;
      controls.target.set(0, 2, this.focus);
      const from = view === "side" ? V(50, 21, 0) : full ? V(0, 25, 38) : V(0, 22, 39);
      camera.position.copy(controls.target).addScaledVector(from, back);
      this.settle = false;
    } else {
      camera.position.z += shift;
      controls.target.z += shift;
    }
    controls.update();
  }
}

