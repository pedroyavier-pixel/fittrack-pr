import { volumeSkin } from "./volume";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { sides } from "./pose";
import { equipmentView } from "./equipmentView";
import { loadEquipment } from "./equipment";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { equipmentUrl, modelUrl } from "./assets";
import { bake } from "./bake";
import { anatomy, type MotionId } from "./catalog";
import { handShapes } from "./hands";
import { assemble } from "./body";
export type View = "guide" | "front" | "back" | "side";
export interface Frame {
  height: number;
  center: [number, number, number];
  angle: number;
  tilt: number;
  floor: number;
  width?: number;
}

export async function openStudio(
  canvas: HTMLCanvasElement,
  signal?: AbortSignal,
  url = modelUrl,
) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error("Modelo sin conexión");
  const gltf = await new GLTFLoader().parseAsync(
    await response.arrayBuffer(),
    "",
  );
  if (signal?.aborted) throw new DOMException("Cancelado", "AbortError");
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 18);
  const actor = gltf.scene,
    body = assemble(actor),
    mixer = new T.AnimationMixer(actor);
  const bones = body.mesh.skeleton.bones;
  const updateVolume = volumeSkin(body.mesh);
  const grip = handShapes(body.mesh);
  const props = actor.children.filter(
    (o) => o.name !== "FitTrack" && !o.getObjectByName("pelvis"),
  );
  // Keep the original rig and discard its embedded prototype props.
  for (const prop of props) prop.removeFromParent();
  let environment: T.WebGLRenderTarget | undefined;
  function lightEquipment() {
    if (environment) return;
    const pmrem = new T.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    environment = pmrem.fromScene(room, 0.038, 0.1, 20, { size: 64 });
    room.dispose();
    pmrem.dispose();
    scene.environmentIntensity = 0.46;
  }
  scene.add(actor);
  const hemi = new T.HemisphereLight(0xf2f4ff, 0xad9d96, 0.53);
  function softbox(c: number, i: number, x: number, y: number, z: number) {
    const l = new T.DirectionalLight(c, i);
    l.position.set(x, y, z);
    camera.add(l, l.target);
  }
  camera.add(hemi);
  scene.add(camera);
  const keyLight = new T.DirectionalLight(0xfff7ec, 2.36);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(512, 512);
  Object.assign(keyLight.shadow.camera, {
    left: -1.75,
    right: 1.75,
    bottom: -1.75,
    top: 1.75,
    near: 0.45,
    far: 12,
  });
  keyLight.shadow.camera.updateProjectionMatrix();
  keyLight.shadow.normalBias = 0.012;
  keyLight.shadow.bias = -0.0007;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const floor = new T.Mesh(
    new T.PlaneGeometry(8, 8),
    new T.ShadowMaterial({ opacity: 0.26, depthWrite: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  body.mesh.castShadow = body.mesh.receiveShadow = true;
  scene.add(floor, keyLight, keyLight.target);
  softbox(0xe6ebff, 0.37, 4, 1, 2);
  softbox(0xfafaff, 2.89, 2, 3, -3);
  softbox(0xcadaff, 1.31, -3, 1, -3);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1.95, 1.6),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader:
        "varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:
        "varying vec2 vUv;void main(){vec2 d=vUv-.5;gl_FragColor=vec4(.005,.009,.02,.76*exp(-dot(d,d)*22.));}",
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const contacts = sides.map((s) => {
    const spot = shadow.clone();
    spot.scale.set(0.236, 0.354, 1);
    scene.add(spot);
    return { spot, foot: actor.getObjectByName(s === 1 ? "footL" : "footR")! };
  });
  let frame: Frame = {
    height: 2.25,
    center: [0, 1.32, 0],
    floor: 0.425,
    angle: 180,
    tilt: 4,
    width: 1.44,
  };
  let action: T.AnimationAction | undefined;
  let framing: ReturnType<typeof equipmentView> | undefined;
  let built: ReturnType<typeof bake> | undefined;
  function clear() {
    mixer.stopAllAction();
    framing?.dispose();
    framing = undefined;
    if (built) {
      mixer.uncacheClip(built.clip);
      built.gear.dispose();
      built = undefined;
    }
  }
  let revision = 0;
  async function select(id: string) {
    const request = ++revision;
    const active = anatomy(id);
    const models = active
      ? await loadEquipment(id as MotionId, async (part) => {
          const response = await fetch(equipmentUrl(part), { signal });
          if (!response.ok) throw Error("Equipo sin conexión");
          return response.arrayBuffer();
        })
      : new Map();
    if (signal?.aborted || request !== revision)
      throw new DOMException("Cancelado", "AbortError");
    clear();
    body.paint(active || { primary: [], secondary: [] }, active?.side);
    if (active) {
      if (models.size) lightEquipment();
      scene.environment = models.size ? environment!.texture : null;
      built = bake(id as MotionId, bones, models);
      grip(built.closed);
      actor.add(built.gear.group);
      for (const part of built.gear.parts)
        part.castShadow = part.receiveShadow = true;
      frame = built.frame;
      framing = equipmentView(built.gear.kit, frame);
      action = mixer.clipAction(built.clip).reset().play();
      return built.clip.duration;
    }
    grip(new Set());
    action = undefined;
    frame = {
      height: 2.02,
      center: [0, 0.94, 0],
      floor: 0,
      angle: 15,
      tilt: 5,
      width: 1.76,
    };
    return 4;
  }
  function draw(
    time: number,
    view: View = "guide",
    w = canvas.clientWidth,
    h = canvas.clientHeight,
    zoom = 1,
    delta = 0,
    dpr = Math.min(1.65, window.devicePixelRatio),
  ) {
    if (w < 1 || h < 1) return;
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (canvas.width !== width || canvas.height !== height)
      renderer.setSize(width, height, false);
    if (action) mixer.setTime(time);
    const ratio = w / h;
    const az = T.MathUtils.degToRad(
      { guide: frame.angle, front: 0, back: 180, side: 90 }[view] + delta,
    );
    const el = T.MathUtils.degToRad(view === "guide" ? frame.tilt : 3);
    const target = new T.Vector3(...frame.center);
    const half =
      ((framing?.fit(target, az, el, ratio) ??
        Math.max(frame.height, (frame.width || 1.75) / ratio)) *
        0.5) /
      zoom;
    camera.left = -half * ratio;
    camera.right = half * ratio;
    camera.top = half;
    camera.bottom = -half;
    camera.position
      .setFromSphericalCoords(5, Math.PI * 0.5 - el, az)
      .add(target);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    // Use contact shadows on the small player and a 512px shadow map for a
    // close study. The camera-relative studio key remains the same in both.
    const detail = h >= 435 || zoom > 1.1;
    const switching = renderer.shadowMap.enabled && !detail;
    renderer.shadowMap.enabled = detail;
    floor.visible = detail;
    floor.position.y = frame.floor - 0.006;
    keyLight.position
      .set(-3.8, 5.7, 3.1)
      .applyQuaternion(camera.quaternion)
      .add(target);
    keyLight.target.position.copy(target);
    shadow.position.set(0, frame.floor, frame.center[2]);
    if (built)
      for (const part of built.gear.parts) {
        const m = part.position;
        const depth =
          (m.x - target.x) * Math.sin(az) + (m.z - target.z) * Math.cos(az);
        const across = m.x * Math.cos(az) - m.z * Math.sin(az);
        // Cutaway for a vertical mast between the athlete and the lens.
        part.visible = !(
          part.scale.y > 0.9 &&
          depth > 0.36 &&
          Math.abs(across) < 0.235
        );
      }
    for (const { spot, foot } of contacts) {
      foot.getWorldPosition(spot.position);
      spot.visible = spot.position.y - frame.floor < 0.228;
      spot.position.y = frame.floor + 0.002;
      spot.position.z += 0.048;
    }
    // Synchronise the skin before switching between a shadow pass and the
    // small player, including a single paused frame or a still render.
    actor.updateMatrixWorld(true);
    body.mesh.skeleton.update();
    updateVolume();
    renderer.render(scene, camera);
    if (switching) renderer.render(scene, camera);
  }
  function dispose() {
    clear();
    mixer.uncacheRoot(actor);
    revision++;
    environment?.dispose();
    body.mesh.skeleton.dispose();
    body.mesh.customDepthMaterial?.dispose();
    scene.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    keyLight.shadow.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { select, draw, dispose, renderer, bones, actor, body };
}
