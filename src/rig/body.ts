import {
  BufferAttribute,
  Color,
  Group,
  MeshStandardMaterial,
  SkinnedMesh,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import regions from "./regions.json";

export type Activation = { primary: string[]; secondary: string[] };
export const palette = { primary: "#FF7A1A", secondary: "#319EFF" };
const regionByMaterial = new Map(
  Object.entries(regions).flatMap(([key, r]) =>
    [r.L, r.R].map((n) => [n, key] as const),
  ),
);

// Fibre paths follow the insertions in the bind mesh. The deltoids and
// forearms use a local coordinate around the long axis of each limb.
function strand(key: string, x: number, y: number, z: number) {
  const u = Math.abs(x);
  const h = 0.677 * (u - 0.21) - 0.736 * (y - 1.46),
    r = 0.736 * (u - 0.21) + 0.677 * (y - 1.46);
  switch (key) {
    case "lat":
      return (
        (y - 1.24 - 0.73 * u - 1.39 * (u - 0.113) ** 2 + 0.45 * z) /
        (0.79 + 1.53 * u)
      );
    case "pec":
    case "peccl":
      return (
        (y - 1.415 + 0.34 * (0.12 - z) + 0.014 * Math.sin(16 * u)) /
        (1.36 - 3.25 * u)
      );
    case "lt":
    case "mt":
    case "ut":
      return y + 0.61 * u - 0.74 * u * u - 0.19 * z;
    case "tm":
    case "infra":
      return y - 0.48 * u + 0.23 * z;
    case "dm":
    case "dp":
    case "da":
      return Math.atan2(z, Math.max(0.039, r + 0.022)) * (0.094 + 0.023 * h);
    case "br":
    case "bi":
    case "tri":
      return (r + 0.38 * z + 0.011 * Math.sin(h * 16)) / (1.13 - 0.87 * h);
    case "ext":
    case "bra":
    case "flex":
      return (r + 0.43 * z - 0.036 * Math.sin(h * 9.4)) / (1.32 - 1.15 * h);
    case "quad":
    case "am":
    case "ham":
      return (
        (u - 0.124 + 0.37 * z + 0.016 * Math.sin(10 * y + 6 * u)) /
        (0.62 + 0.59 * y)
      );
    case "gas":
    case "sol":
    case "tib":
      return (
        (u - 0.134 + 0.41 * z + 0.026 * Math.sin(y * 9.2 + u * 8)) /
        (0.63 + 0.91 * y)
      );
    case "gm":
      return y + 0.53 * u;
    case "oe":
    case "sa":
      return y - 0.81 * u + 0.7 * z;
    case "neck":
      return u - 0.41 * (y - 1.54) + 0.2 * z;
    default:
      return u + 0.38 * z + 0.009 * Math.sin(y * 19);
  }
}

function surface() {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.57,
    metalness: 0.026,
  });
  material.onBeforeCompile = (shader) => {
    const varying = "varying vec3 vFibre; varying vec3 vRest;\n";
    shader.vertexShader =
      "attribute vec3 fibre; " +
      varying +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vFibre=fibre;vRest=position;",
      );
    shader.fragmentShader =
      varying +
      shader.fragmentShader
        .replace(
          "#include <normal_fragment_maps>",
          `
      #include <normal_fragment_maps>
      // Screen footprint filtering keeps the strand and cloth patterns
      // stable during camera rotation, including on a small phone canvas.
      float t=vFibre.x*938.0;
      vec2 grad=vec2(dFdx(t),dFdy(t));
      float pixels=length(grad);
      vec3 tangent=vec3(grad/(pixels+.001),0.);
      float phase=t+1.03*sin(.217*t)+.69*sin(39.*vRest.y+32.*vRest.z)+.93*sin(t*.097+24.*vRest.z)
         +.57*sin(t*.263+34.*vRest.y+16.*vRest.x);
      float fine=1.-smoothstep(1.2,3.9,pixels);
      float medium=1.-smoothstep(3.4,8.3,pixels);
      float fineStrand=sin(phase)+.56*sin(1.57*t+.65*sin(t*.31));
      float bundle=sin(.463*phase+.83*sin(t*.11))+.37*sin(.35*phase+2.*sin(t*.077));
      float grain=fract(52.982*fract(dot(floor(vRest*850.),vec3(.06711,.00584,.1277))))-.5;
      float fibre=vFibre.y;
      float ridges=fine*.107*fineStrand+medium*.053*bundle;
      normal=normalize(normal+tangent*ridges*fibre);
      diffuseColor.rgb*=1.+fibre*ridges*.74+.026*fine*grain;
      float cloth=vFibre.z;
      if(cloth>.1) {
        float y=vRest.y;
        float seam=abs(y-1.026);
        float sideStitch=abs(vRest.z-.012-.022*sin(13.*y));
        float fly=abs(abs(vRest.x)-.024-.055*smoothstep(.88,1.05,y));
        float seamline=mix(sideStitch,fly,smoothstep(.052,.074,vRest.z));
        float hem=abs(y-.763);
        float aa=max(.0005,fwidth(y));
        float stitch=(1.-smoothstep(.0008,.0013+aa,min(seam,hem)));
        float welt=(1.-smoothstep(.0018,.0032+aa,min(abs(seam-.004),abs(hem-.004))));
        float rib=sin(1460.*vRest.x+346.*vRest.z)*fine;
        diffuseColor.rgb*=1.-cloth*(.12+.28*(1.-smoothstep(.0006,.002+aa,seamline))+.6*stitch-.2*welt-.053*rib);
        roughnessFactor=mix(roughnessFactor,.78,cloth);
      }
      `,
        )
        .replace(
          "#include <opaque_fragment>",
          `
        float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.3);
        outgoingLight+=vec3(.25,.285,.36)*edge*(1.-.79*vFibre.z);
        #include <opaque_fragment>
      `,
        );
  };
  return material;
}
export function assemble(root: Group) {
  const parts: SkinnedMesh[] = [];
  root.traverse((n) => {
    if (n instanceof SkinnedMesh) parts.push(n);
  });
  const groups = parts.map((p) => {
    const mat = p.material as MeshStandardMaterial;
    return {
      key: regionByMaterial.get(mat.name),
      name: mat.name,
      base: mat.color.clone(),
      count: p.geometry.attributes.position.count,
    };
  });
  const geo = mergeGeometries(
    parts.map((p) => p.geometry),
    false,
  )!;
  const pos = geo.attributes.position;
  const cavity = geo.attributes.color;
  const color = new BufferAttribute(new Float32Array(pos.count * 3), 3);
  const fibre = new BufferAttribute(new Float32Array(pos.count * 3), 3);
  geo.setAttribute("color", color);
  geo.setAttribute("fibre", fibre);
  const first = parts[0];
  const mesh = new SkinnedMesh(geo, surface());
  mesh.frustumCulled = false;
  mesh.bind(first.skeleton, first.bindMatrix);
  first.parent!.add(mesh);
  for (const p of parts) {
    p.removeFromParent();
    p.geometry.dispose();
    (p.material as MeshStandardMaterial).dispose();
  }
  // Reconcile duplicate vertices on material borders. Coordinates are
  // quantised only for this lookup, never in the mesh or in the skin weights.
  const shared = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i++) {
    const key = [pos.getX(i), pos.getY(i), pos.getZ(i)]
      .map((n) => Math.round(n * 100000))
      .join(",");
    const indices = shared.get(key);
    if (indices) indices.push(i);
    else shared.set(key, [i]);
  }
  const seams = Array.from(shared.values()).filter((ids) => ids.length > 1);
  shared.clear();
  // Diffuse just across the boundaries of selected regions. Match pairs
  // across material splits so a moving shoulder has a continuous gradient.
  const canonical = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) canonical[i] = i;
  for (const ids of seams) for (const id of ids) canonical[id] = ids[0];
  const triangles = geo.index!.array;
  const neighbors = new Map<number, Set<number>>();
  for (const ids of seams) neighbors.set(ids[0], new Set());
  for (let i = 0; i < triangles.length; i++) {
    const a = canonical[triangles[i]],
      b = canonical[triangles[i % 3 === 2 ? i - 2 : i + 1]];
    neighbors.get(a)?.add(b);
    neighbors.get(b)?.add(a);
  }
  const on = new Color();
  function paint({ primary, secondary }: Activation, side?: string) {
    let i = 0;
    for (const { key, base, count, name } of groups) {
      const show = key && (!side || name.includes("." + side));
      const role =
        show && primary.includes(key)
          ? "primary"
          : show && secondary.includes(key)
            ? "secondary"
            : undefined;
      const c = role ? on.set(palette[role]) : base;
      const cloth = name === "band" || name === "shorts" || key === "gm";
      for (let j = 0; j < count; j++, i++) {
        color.setXYZ(i, c.r, c.g, c.b);
        fibre.setXYZ(
          i,
          strand(key || "", pos.getX(i), pos.getY(i), pos.getZ(i)),
          role ? 1 : key && !cloth ? 0.385 : 0,
          cloth && !role ? 1 : 0,
        );
      }
    }
    for (const ids of seams) {
      const mean = new Color(0);
      for (const j of ids) mean.add(on.fromBufferAttribute(color, j));
      mean.multiplyScalar(1 / ids.length);
      for (const j of ids) color.setXYZ(j, mean.r, mean.g, mean.b);
    }
    const blurred = new Color();
    const field = color.clone();
    for (const ids of seams) {
      blurred.setRGB(0, 0, 0);
      const rim = neighbors.get(ids[0])!;
      for (const i of rim) blurred.add(on.fromBufferAttribute(field, i));
      if (rim.size)
        blurred
          .multiplyScalar(1 / rim.size)
          .lerp(on.fromBufferAttribute(field, ids[0]), 0.18);
      for (const i of ids) color.setXYZ(i, blurred.r, blurred.g, blurred.b);
    }
    if (cavity)
      for (let i = 0; i < pos.count; i++) {
        const ao = cavity.getX(i);
        color.setXYZ(
          i,
          color.getX(i) * ao,
          color.getY(i) * ao,
          color.getZ(i) * ao,
        );
      }
    color.needsUpdate = fibre.needsUpdate = true;
  }
  return { mesh, paint };
}
