const vertexShader = /* glsl */ `
  attribute vec3 aColor;
  attribute vec3 aTarget;
  attribute float aSize;
  attribute float aStrength;
  attribute float aPhase;
  uniform float uPixelScale;
  uniform float uTime;
  uniform float uMotion;
  uniform float uMorph;
  uniform vec2 uPointer;
  uniform float uPush;
  uniform vec2 uLayout;
  uniform vec2 uGalaxyScale;
  uniform vec3 uTitle;
  uniform vec3 uPivot;
  uniform vec2 uHinge;
  uniform float uBell;
  uniform vec2 uBellTangent;
  uniform float uLid;
  uniform float uBurst;
  varying vec3 vColor;
  varying float vStrength;

  vec2 rotate(vec2 point, float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return vec2(c * point.x - s * point.y, s * point.x + c * point.y);
  }

  float lightPulse() {
    float crest = 0.5 + 0.5 * cos(aPhase - uTime * 3.9);
    return 0.63 + 1.09 * pow(crest, 3.3);
  }

  void main() {
    vec3 center = position;
    float strength = aStrength;
    float size = aSize;
    vec3 color = aColor;

    #ifdef DUST
      float age = max(0.0, uBurst - aPhase);
      float life = 0.75 + aSize * 19.0;
      center += aTarget * age;
      center.y -= 0.91 * age * age;
      center.x += 0.075 * sin(age * 9.0 + aPhase * 27.0) * age;
      strength *= step(aPhase, uBurst) * (1.0 - smoothstep(life * 0.34, life, age));
      strength *= (1.0 - uMorph) * (0.79 + 0.21 * sin(age * 19.0 + aPhase * 51.0));
    #else
      #ifdef SNOW
        float speed = 0.18 + aPhase * 0.047;
        center.y = mod(center.y + 2.35 - uTime * speed, 7.3) - 2.35;
        center.x += sin(uTime * 0.34 + aPhase * 3.0) * 0.19;
      #else
        if (aPhase >= 0.0) strength *= lightPulse();
      #endif
      #ifdef BELL
        vec3 local = center - uPivot;
        float ripple = 1.0 + 0.18 * sin(local.y * 12.0 + uTime * 9.0);
        float side = dot(local.xz, uBellTangent);
        vec2 swing = rotate(vec2(side, local.y), uBell * ripple);
        center.xz += uBellTangent * (swing.x - side);
        center.y = uPivot.y + swing.y;
        strength *= 1.0 + abs(uBell) * 0.8;
      #endif
      #ifdef LID
        vec3 local = center - uPivot;
        float forward = dot(local.xz, uHinge);
        vec2 lifted = rotate(vec2(forward, local.y), uLid);
        center.xz += uHinge * (lifted.x - forward);
        center.y = uPivot.y + lifted.y;
      #endif

      float seed = fract(dot(aTarget, vec3(62.71, 53.31, 34.51)));
      float radius = length(aTarget.xy);
      vec3 armColor = mix(vec3(0.31, 0.12, 0.71), vec3(0.15, 0.57, 1.0), seed);
      vec3 starColor = mix(vec3(1.0, 0.62, 0.27), armColor, smoothstep(0.1, 1.12, radius));
      color = mix(color, starColor, uMorph);
      strength = mix(strength, (0.42 + seed * seed * 1.33) *
        (0.86 + 0.14 * sin(uTime * 2.3 + seed * 70.0)), uMorph);
      #ifdef TITLE
        strength *= mix(1.0 + seed * 0.15, 1.0, uMorph);
      #endif
      size = mix(size, 0.010 + seed * seed * 0.021, uMorph);
    #endif

    #ifdef TITLE
      vec4 view = modelViewMatrix * vec4(0.0, 0.40, 0.0, 1.0);
      view.xyz += vec3(uTitle.xy + center.xy * uTitle.z, 0.56 + center.z);
    #else
      vec4 view = modelViewMatrix * vec4(center, 1.0);
    #endif
    view.xy += uLayout;
    #ifndef DUST
      vec3 star = aTarget;
      star.xy = rotate(star.xy, uTime * (0.104 + 0.079 / (1.0 + length(star.xy))));
      star.yz = rotate(star.yz, 0.39);
      star.y += 0.40;
      vec4 starView = modelViewMatrix * vec4(star, 1.0);
      starView.xy *= uGalaxyScale;
      view = mix(view, starView, uMorph);
    #endif
    #if !defined(SNOW) && !defined(DUST)
      vec2 away = view.xy - uPointer;
      float distanceToPointer = length(away);
      float falloff = 1.0 - smoothstep(0.0, 0.76, distanceToPointer);
      vec2 direction = away / max(distanceToPointer, 0.11);
      float wave = 1.0 + 0.22 * sin(distanceToPointer * 15.0 - uMotion * 11.0);
      view.xy += direction * (uPush * falloff * wave * 0.52);
    #endif
    gl_Position = projectionMatrix * view;
    gl_PointSize = max(1.0, size * uPixelScale);
    vColor = color;
    vStrength = strength;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vStrength;

  void main() {
    vec2 offset = gl_PointCoord * 2.0 - 1.0;
    float radiusSquared = dot(offset, offset);
    #ifdef SOFT
      float alpha = exp(-4.5 * radiusSquared) * (1.0 - smoothstep(0.56, 1.0, radiusSquared));
      gl_FragColor = vec4(vColor, alpha * vStrength);
    #else
      if (radiusSquared > 0.94) discard;
      gl_FragColor = vec4(vColor * vStrength, 1.0);
    #endif
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createParticleScene(THREE, { clouds, hotSpots }) {
  const scene = new THREE.Scene();
  const uniforms = {
    uTime: { value: 0 },
    uMotion: { value: 0 },
    uPixelScale: { value: 1 },
    uMorph: { value: 1 },
    uLayout: { value: new THREE.Vector2() },
    uGalaxyScale: { value: new THREE.Vector2(1, 1) },
    uTitle: { value: new THREE.Vector3() },
    uPointer: { value: new THREE.Vector2() },
    uPush: { value: 0 },
    uLid: { value: 0 }
  };
  const palette = new Map();
  const bells = [];
  const dust = [];
  let seed = 3289;

  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function createPoints(name, data, targets, defines, localUniforms = {}) {
    const colors = new Float32Array(data.colors.length * 3);
    data.colors.forEach((hex, index) => {
      if (!palette.has(hex)) palette.set(hex, new THREE.Color(hex));
      palette.get(hex).toArray(colors, index * 3);
    });
    const geometry = new THREE.BufferGeometry();
    for (const [attribute, values, size] of [
      ['position', data.positions, 3],
      ['aTarget', targets, 3],
      ['aColor', colors, 3],
      ['aSize', data.sizes, 1],
      ['aStrength', data.strengths, 1],
      ['aPhase', data.phases, 1]
    ]) {
      geometry.setAttribute(attribute, new THREE.Float32BufferAttribute(values, size));
    }
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { ...uniforms, ...localUniforms },
      defines,
      transparent: Boolean(defines.SOFT),
      blending: defines.SOFT ? THREE.AdditiveBlending : THREE.NoBlending,
      depthWrite: !defines.SOFT
    });
    const points = new THREE.Points(geometry, material);
    points.name = name;
    points.frustumCulled = false;
    scene.add(points);
    return points;
  }

  for (const [name, data] of Object.entries(clouds)) {
    const targets = new Float32Array(data.positions.length);
    for (let index = 0; index < data.sizes.length; index++) {
      const radius = 2.32 * random() ** 0.83;
      const arm = Math.floor(random() * 3) * Math.PI * 2 / 3;
      const spread = (random() + random() - 1) * (0.34 + 0.29 / (radius + 0.3));
      const angle = radius * 2.65 + arm + spread;
      targets[index * 3] = radius * Math.cos(angle);
      targets[index * 3 + 1] = radius * Math.sin(angle);
      targets[index * 3 + 2] = (random() + random() - 1) * (0.17 + 0.36 / (radius + 0.6));
    }

    const defines = {};
    const localUniforms = {};
    if (name === 'glow' || name === 'snow') defines.SOFT = 1;
    if (name === 'snow') defines.SNOW = 1;
    if (data.title) defines.TITLE = 1;
    if (data.bellPivot) {
      defines.BELL = 1;
      localUniforms.uPivot = { value: new THREE.Vector3(...data.bellPivot) };
      localUniforms.uBell = { value: 0 };
      localUniforms.uBellTangent = { value: new THREE.Vector2(...data.bellTangent) };
      bells.push(localUniforms.uBell);
    }
    if (data.hinge) {
      defines.LID = 1;
      localUniforms.uPivot = { value: new THREE.Vector3(...data.hinge.pivot) };
      localUniforms.uHinge = { value: new THREE.Vector2(...data.hinge.forward) };
    }
    createPoints(name, data, targets, defines, localUniforms);
  }

  for (const spot of hotSpots.filter(({ action }) => action === 'stocking')) {
    const data = { positions: [], colors: [], sizes: [], strengths: [], phases: [] };
    const velocities = [];
    for (let index = 0; index < 120; index++) {
      const angle = random() * Math.PI * 2;
      const speed = 0.19 + random() * 0.81;
      data.positions.push(spot.mouth[0] + Math.cos(angle) * 0.10 * random(),
        spot.mouth[1] + random() * 0.04, spot.mouth[2] + Math.sin(angle) * 0.08 * random());
      velocities.push(Math.cos(angle) * speed, 0.89 + random() * 1.22, Math.sin(angle) * speed);
      data.colors.push(index % 3 ? 0xffc657 : 0xffedac);
      data.sizes.push(0.025 + random() * 0.045);
      data.strengths.push(0.77 + random() * 0.62);
      data.phases.push(random() * 0.25);
    }
    const age = { value: 0 };
    const points = createPoints('stardust', data, velocities, { SOFT: 1, DUST: 1 }, { uBurst: age });
    points.visible = false;
    dust.push({ age, points });
  }

  return { scene, uniforms, bells, dust };
}
