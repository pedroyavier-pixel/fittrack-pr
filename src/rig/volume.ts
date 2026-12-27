import {
  BufferAttribute,
  Vector3,
  Vector4,
  Matrix4,
  MeshDepthMaterial,
  Quaternion,
  RGBADepthPacking,
  type Material,
  type SkinnedMesh,
} from "three";

// Hybrid dual-quaternion skinning. A linear matrix blend pulls the deltoid
// through the shoulder during elevation. Blend rigid transforms for each
// joint instead, keeping the calibrated finger and foot contact surfaces.
export function volumeSkin(mesh: SkinnedMesh) {
  // A small change of silhouette during flexion. Compute the response
  // envelopes once in the original A pose. Use spatial coordinates so
  // vertices shared across two muscle regions receive the same offset.
  const { position } = mesh.geometry.attributes;
  const shapes = new BufferAttribute(new Float32Array(position.count * 2), 2);
  function bump(a: number, b: number, c: number) {
    return Math.exp(-a * a - b * b - c * c);
  }
  for (let i = 0; i < position.count; i++) {
    const u = Math.abs(position.getX(i)),
      y = position.getY(i),
      z = position.getZ(i);
    const h = 0.677 * (u - 0.21) - 0.736 * (y - 1.46);
    const r = 0.736 * (u - 0.21) + 0.677 * (y - 1.46);
    const flex =
      0.0085 *
        bump((h - 0.2) / 0.087, (r + 0.008) / 0.049, (z - 0.055) / 0.042) -
      0.0028 * bump((h - 0.186) / 0.105, r / 0.057, (z + 0.055) / 0.048);
    const quad =
      0.0043 *
      bump((u - 0.122) / 0.069, (y - 0.606) / 0.088, (z - 0.087) / 0.045);
    shapes.setXY(i, flex, quad);
  }
  mesh.geometry.setAttribute("fitShape", shapes);
  const contraction = new Vector4();
  const segment = (name: string) =>
    mesh.skeleton.bones.find((b) => b.name === name)!.matrixWorld;
  const a = new Vector3(),
    b = new Vector3(),
    pivot = new Vector3();
  function bend(proximal: string, mid: string, distal: string) {
    const x = segment(proximal),
      y = segment(mid),
      z = segment(distal);
    return () => {
      pivot.setFromMatrixPosition(y);
      a.setFromMatrixPosition(x).sub(pivot).normalize();
      b.setFromMatrixPosition(z).sub(pivot).normalize();
      return Math.min(1, (1 + a.dot(b)) * 0.59);
    };
  }
  const left = bend("upper_armL", "forearmL", "handL"),
    right = bend("upper_armR", "forearmR", "handR");
  const leftLeg = bend("thighL", "shinL", "footL"),
    rightLeg = bend("thighR", "shinR", "footR");
  const count = mesh.skeleton.bones.length;
  const real = new Float32Array(count * 4);
  const dual = new Float32Array(count * 4);
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  mesh.customDepthMaterial = depth;
  function modify(material: Material) {
    const shaderHook = material.onBeforeCompile.bind(material);
    material.onBeforeCompile = (shader, renderer) => {
      shaderHook(shader, renderer);
      shader.uniforms.ftFlex = { value: contraction };
      shader.uniforms.ftReal = { value: real };
      shader.uniforms.ftDual = { value: dual };
      shader.vertexShader =
        `
        attribute vec2 fitShape;
        uniform vec4 ftFlex;
        uniform vec4 ftReal[${count}];
        uniform vec4 ftDual[${count}];
        vec3 fitRotate(vec4 a,vec3 b){return b+2.*cross(a.xyz,cross(a.xyz,b)+a.w*b);}
      ` +
        shader.vertexShader
          .replace(
            "#include <skinbase_vertex>",
            `
          #include <skinbase_vertex>
          ivec4 ids=ivec4(skinIndex);
          vec4 qa=ftReal[ids.x],qb=ftReal[ids.y],qc=ftReal[ids.z],qd=ftReal[ids.w];
          vec4 dominant=skinWeight.y>skinWeight.x?qb:qa;
          if(skinWeight.z>max(skinWeight.x,skinWeight.y))dominant=qc;
          if(skinWeight.w>max(max(skinWeight.x,skinWeight.y),skinWeight.z))dominant=qd;
          vec4 proximity=vec4(dot(dominant,qa),dot(dominant,qb),dot(dominant,qc),dot(dominant,qd));
          vec4 w=skinWeight*sign(proximity);
          vec4 qr=qa*w.x+qb*w.y+qc*w.z+qd*w.w;
          vec4 qt=ftDual[ids.x]*w.x+ftDual[ids.y]*w.y+ftDual[ids.z]*w.z+ftDual[ids.w]*w.w;
          float invLen=inversesqrt(max(.00001,dot(qr,qr)));
          qr*=invLen; qt*=invLen;
          // Fall back continuously near the half-turn singularity.
          float stable=1.-smoothstep(.0,.36,dot(skinWeight,vec4(1.)-smoothstep(vec4(.02),vec4(.32),abs(proximity))));
          float ftBlend=stable*(1.-smoothstep(.59,.65,abs(position.x)))*
           mix(.35,.24,smoothstep(1.02,1.29,position.y))*smoothstep(.10,.25,position.y);
        `,
          )
          .replace(
            "#include <skinnormal_vertex>",
            `
          vec3 qn=mat3(bindMatrixInverse)*fitRotate(qr,mat3(bindMatrix)*objectNormal);
          #include <skinnormal_vertex>
          objectNormal=mix(objectNormal,qn,ftBlend);
        `,
          )
          .replace(
            "#include <skinning_vertex>",
            `
          transformed+=normal*dot(fitShape,position.x>0.?ftFlex.xz:ftFlex.yw);
          vec3 dqPos=fitRotate(qr,(bindMatrix*vec4(transformed,1.)).xyz)+2.*(qr.w*qt.xyz-qt.w*qr.xyz+cross(qr.xyz,qt.xyz));
          #include <skinning_vertex>
          transformed=mix(transformed,(bindMatrixInverse*vec4(dqPos,1.)).xyz,ftBlend);
        `,
          );
    };
    material.customProgramCacheKey = () => "fittrack-dq-" + count;
  }
  modify(mesh.material as Material);
  modify(depth);
  const m = new Matrix4(),
    q = new Quaternion(),
    d = new Quaternion();
  return () => {
    contraction.set(left(), right(), 1 - leftLeg(), 1 - rightLeg());
    const palette = mesh.skeleton.boneMatrices;
    for (let i = 0; i < count; i++) {
      m.fromArray(palette, i * 16);
      q.setFromRotationMatrix(m)
        .normalize()
        .toArray(real, i * 4);
      d.set(0.5 * m.elements[12], 0.5 * m.elements[13], 0.5 * m.elements[14], 0)
        .multiply(q)
        .toArray(dual, i * 4);
    }
  };
}
