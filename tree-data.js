const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const FLOOR = -2.35;
const layers = [
  { base: -1.68, radius: 1.70, height: 1.47, count: 3400 },
  { base: -1.11, radius: 1.48, height: 1.40, count: 3000 },
  { base: -0.53, radius: 1.25, height: 1.33, count: 2750 },
  { base: 0.03, radius: 0.99, height: 1.27, count: 2350 },
  { base: 0.59, radius: 0.77, height: 1.20, count: 1900 },
  { base: 1.13, radius: 0.56, height: 1.14, count: 1500 },
  { base: 1.62, radius: 0.39, height: 1.09, count: 1100 }
];

function seededRandom() {
  let state = 51471;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function cloud() {
  return { positions: [], colors: [], sizes: [], strengths: [], phases: [] };
}

function point(target, x, y, z, color, size, strength = 1, phase = -1) {
  target.positions.push(x, y, z);
  target.colors.push(color);
  target.sizes.push(size);
  target.strengths.push(strength);
  target.phases.push(phase);
}

function branchRadius(layer, height) {
  return layer.radius * (1 - height) ** 0.82;
}

function sampleCrown(target, random) {
  const palette = [0x17684c, 0x227c57, 0x318c60, 0x419e71, 0x68bc99];
  layers.forEach((layer, tier) => {
    for (let index = 0; index < layer.count; index++) {
      // Prefer the wide part of each skirt, then tuck some needles beneath it.
      const height = 1 - Math.sqrt(1 - random());
      const angle = index * GOLDEN_ANGLE + tier * 0.71;
      const branch = Math.cos(angle * (11 + tier % 3) + height * 4);
      const skirt = (1 - height) ** 2;
      const radius = branchRadius(layer, height) *
        (0.93 + branch * 0.075 * skirt + 0.11 * random());
      const y = layer.base + height * layer.height + branch * 0.095 * skirt;
      const color = palette[Math.floor(random() ** 1.7 * palette.length)];
      const shade = 0.62 + 0.38 * random() + 0.21 * Math.max(0, branch) * skirt;
      point(target, Math.cos(angle) * radius, y, Math.sin(angle) * radius,
        color, 0.016 + random() * 0.026, shade);
    }

    for (let index = 0; index < 180; index++) {
      const angle = index / 180 * TAU + tier * 0.34;
      const branch = Math.cos(angle * (11 + tier % 3));
      const radius = layer.radius * (0.96 + branch * 0.067 - random() * 0.11);
      const y = layer.base + branch * 0.09 + random() * 0.085;
      point(target, Math.cos(angle) * radius, y, Math.sin(angle) * radius,
        index % 7 === 0 ? 0x71bdb2 : 0x378962, 0.019 + random() * 0.022, 0.79);
    }
  });
}

function sampleTrunk(target, random) {
  for (let index = 0; index < 900; index++) {
    const height = random();
    const angle = index * GOLDEN_ANGLE;
    const furrow = Math.sin(angle * 13 + height * 2);
    const radius = 0.235 - height * 0.05 + furrow * 0.013;
    point(target, radius * Math.cos(angle), FLOOR + 0.02 + height * 0.91,
      radius * Math.sin(angle), index % 8 === 0 ? 0xc98e55 : 0x925538,
      0.022 + random() * 0.019, 0.78 + furrow * 0.19);
  }
}

function polygonContains(x, y, outline) {
  let inside = false;
  for (let index = 0, previous = outline.length - 1; index < outline.length; previous = index++) {
    const [ax, ay] = outline[index];
    const [bx, by] = outline[previous];
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) {
      inside = !inside;
    }
  }
  return inside;
}

function sampleSilhouette(outline, faceCount, edgeCount, random, emit) {
  const minX = Math.min(...outline.map(([x]) => x));
  const maxX = Math.max(...outline.map(([x]) => x));
  const minY = Math.min(...outline.map(([, y]) => y));
  const maxY = Math.max(...outline.map(([, y]) => y));

  for (let index = 0; index < faceCount;) {
    const x = minX + (maxX - minX) * random();
    const y = minY + (maxY - minY) * random();
    if (!polygonContains(x, y, outline)) continue;
    emit(x, y, false, index++);
  }

  outline.forEach(([x, y], index) => {
    const [nextX, nextY] = outline[(index + 1) % outline.length];
    const steps = Math.ceil(Math.hypot(nextX - x, nextY - y) * edgeCount);
    for (let step = 0; step < steps; step++) {
      const mix = step / steps;
      emit(x + (nextX - x) * mix, y + (nextY - y) * mix, true, step);
    }
  });
}

function sampleStar(target, glow, random) {
  const centerY = 2.96;
  const outline = Array.from({ length: 10 }, (_, index) => {
    const angle = index * Math.PI / 5;
    const radius = index % 2 ? 0.204 : 0.44;
    return [Math.sin(angle) * radius, Math.cos(angle) * radius];
  });

  sampleSilhouette(outline, 1050, 88, random, (x, y, edge, index) => {
    const thickness = 0.035 + 0.09 * (1 - Math.hypot(x, y) / 0.44);
    const z = edge ? (random() * 2 - 1) * thickness : (index % 3 ? 1 : -1) * thickness;
    const warm = x < y * 0.38;
    point(target, x, centerY + y, 0.06 + z,
      edge ? 0xffdf86 : warm ? 0xffc65e : 0xffa642,
      edge ? 0.024 : 0.017 + random() * 0.017, edge ? 1.55 : 1.15 + random() * 0.38);
  });
  point(glow, 0, centerY, 0.22, 0xffb738, 1.06, 0.42);
}

function crownRadiusAt(y) {
  return layers.reduce((outside, layer) => {
    const height = (y - layer.base) / layer.height;
    return height >= 0 && height < 1 ? Math.max(outside, branchRadius(layer, height)) : outside;
  }, 0);
}

function sampleLights(target, glow, random) {
  const colors = [0xffaf39, 0xff294e, 0x29ed85, 0x3b9eff];
  for (let index = 0; index < 72; index++) {
    const progress = index / 71;
    const y = -1.54 + progress * 4.04;
    const angle = -0.4 + progress * TAU * 4.25;
    const radius = crownRadiusAt(y + 0.08) + 0.16;
    const x = radius * Math.cos(angle);
    const z = radius * Math.sin(angle);
    const color = colors[index % colors.length];
    const phase = progress * TAU * 2;

    for (let dot = 0; dot < 31; dot++) {
      const azimuth = dot * GOLDEN_ANGLE;
      const vertical = random() * 2 - 1;
      const spread = 0.045 * Math.cbrt(random());
      const planar = spread * Math.sqrt(1 - vertical * vertical);
      point(target, x + Math.cos(azimuth) * planar, y + vertical * spread,
        z + Math.sin(azimuth) * planar, color,
        0.019 + random() * 0.018, 1.05 + 0.58 * random(), phase);
    }
    point(glow, x, y, z, color, 0.25, 0.38, phase);
  }
}

function sampleBow(target, x, y, z, size, color, random, onTop = false) {
  for (const side of [-1, 1]) {
    for (let index = 0; index < 100; index++) {
      const angle = index / 100 * TAU;
      const horizontal = side * size * (0.47 - 0.46 * Math.cos(angle));
      const vertical = size * (0.17 - 0.23 * Math.sin(angle));
      const spread = (random() - 0.5) * size * 0.25;
      point(target, x + horizontal, y + vertical + spread,
        z + (onTop ? size * 0.30 * Math.sin(angle) : 0) + spread,
        color, 0.017 + random() * 0.017, 1.04 + random() * 0.28);
    }
  }
  for (let index = 0; index < 42; index++) {
    const angle = index * GOLDEN_ANGLE;
    const radius = Math.sqrt(random()) * size * 0.16;
    point(target, x + radius * Math.cos(angle), y + radius * Math.sin(angle),
      z + size * 0.08, color, 0.026, 1.35);
  }
}

function sampleBell(target, x, y, z, scale, random) {
  // Lathe from the flared rim to the small crown, with separate rim and clapper.
  const profile = [
    [-0.153, 0.237], [-0.119, 0.224], [-0.065, 0.178],
    [0.032, 0.155], [0.105, 0.142], [0.165, 0.108], [0.204, 0.055]
  ];
  for (let index = 0; index < 650; index++) {
    const section = Math.min(profile.length - 2, Math.floor(random() * (profile.length - 1)));
    const [y1, r1] = profile[section];
    const [y2, r2] = profile[section + 1];
    const mix = random();
    const angle = index * GOLDEN_ANGLE;
    const radius = r1 + (r2 - r1) * mix;
    const shine = Math.max(0, Math.cos(angle - 0.92));
    point(target, x + Math.cos(angle) * radius * scale, y + (y1 + (y2 - y1) * mix) * scale,
      z + Math.sin(angle) * radius * scale, shine > 0.73 ? 0xffdf7a : 0xd39130,
      0.017 + random() * 0.022, 0.75 + shine * 0.60);
  }

  for (let index = 0; index < 254; index++) {
    const angle = index * GOLDEN_ANGLE;
    const band = index < 150;
    const radius = band ? 0.229 + random() * 0.018 : Math.sqrt(random()) * 0.223;
    point(target, x + Math.cos(angle) * radius * scale,
      y + (-0.157 + (band ? random() * 0.030 : -0.008)) * scale,
      z + Math.sin(angle) * radius * scale,
      band ? 0xffd66c : 0x7c481d, band ? 0.023 : 0.019, band ? 1.25 : 0.72);
  }

  for (let index = 0; index < 155; index++) {
    const angle = index * GOLDEN_ANGLE;
    const vertical = random() * 2 - 1;
    const radius = 0.075 * Math.sqrt(1 - vertical * vertical);
    const front = Math.sin(angle) > 0.15;
    point(target, x + radius * Math.cos(angle) * scale,
      y + (-0.262 + vertical * 0.075) * scale,
      z + (radius * Math.sin(angle) + 0.075) * scale, front ? 0xffebad : 0xd78a35,
      0.024, (front ? 1.31 : 0.85) + 0.28 * random());
  }
  sampleBow(target, x, y + 0.205 * scale, z + 0.045, scale * 0.132, 0xe95150, random);
}

function sampleStocking(target, x, y, z, direction, scale, random) {
  const body = [
    [-0.126, 0.235], [0.13, 0.235], [0.123, -0.043], [0.145, -0.114],
    [0.256, -0.138], [0.306, -0.185], [0.308, -0.226], [0.270, -0.268],
    [0.157, -0.292], [-0.032, -0.281], [-0.115, -0.23], [-0.152, -0.154],
    [-0.148, -0.041]
  ];
  const cuff = [
    [-0.149, 0.232], [-0.163, 0.28], [-0.136, 0.333], [-0.068, 0.344],
    [0.026, 0.331], [0.104, 0.347], [0.155, 0.315], [0.164, 0.26],
    [0.138, 0.218], [0.081, 0.204], [0.014, 0.215], [-0.061, 0.202], [-0.118, 0.217]
  ];
  const emit = (px, py, depth, color, size, strength) => {
    const rotatedX = px * 0.97 + py * 0.16;
    const rotatedY = py * 0.97 - px * 0.16;
    point(target, x + direction * rotatedX * scale, y + rotatedY * scale,
      z + depth * scale, color, size * scale, strength);
  };

  sampleSilhouette(body, 720, 92, random, (px, py, edge, index) => {
    const depth = edge ? (random() - 0.5) * 0.14 : (index % 4 ? 1 : -1) * (0.042 + random() * 0.055);
    const seam = px > 0.192 || px < -0.105 && py < -0.11;
    emit(px, py, depth, edge ? 0xfa6b69 : seam ? 0xa72844 : 0xe53d58,
      0.017 + random() * 0.018, (edge ? 1.08 : 0.82) + random() * 0.33);
  });
  sampleSilhouette(cuff, 350, 75, random, (px, py, edge, index) => {
    const depth = (index % 4 ? 1 : -1) * (0.075 + random() * 0.055);
    emit(px, py, depth, edge || index % 6 ? 0xfff0dc : 0xc6e5ec,
      0.019 + random() * 0.017, 1.08 + random() * 0.32);
  });
}

function sampleGift(target, x, z, size, rotation, color, ribbon, random, lid = target) {
  const height = size * 0.78;
  const depth = size * 0.87;
  const halfWidth = size / 2;
  const halfDepth = depth / 2;
  const base = FLOOR + 0.067;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const emit = (px, py, pz, tint, dotSize, strength, part = target) => {
    point(part, x + px * cos + pz * sin, base + py, z - px * sin + pz * cos,
      tint, dotSize, strength);
  };

  if (lid !== target) {
    lid.hinge = {
      pivot: [x - halfDepth * sin, base + height, z - halfDepth * cos],
      forward: [sin, cos]
    };
    for (let index = 0; index < 360; index++) {
      const angle = index * GOLDEN_ANGLE;
      const t = Math.sqrt((index + 0.5) / 360);
      emit(Math.cos(angle) * t * halfWidth, 0.042, Math.sin(angle) * t * halfDepth,
        0x551e38, 0.026, 1.0);
    }
  }

  for (let side = 0; side < 5; side++) {
    for (let index = 0; index < 586; index++) {
      let u = random() * 2 - 1;
      let v = random() * 2 - 1;
      const isTop = side === 4;
      // Add a second sampling pass along the narrow bands.
      if (index >= 450) {
        if (isTop && index % 2 === 0) v *= 0.168;
        else u *= 0.168;
      }
      const isFrontBack = side < 2;
      const px = isTop || isFrontBack ? u * halfWidth : (side === 2 ? 1 : -1) * halfWidth;
      const py = isTop ? height : (v + 1) * height / 2;
      const pz = isTop ? v * halfDepth : isFrontBack ? (side === 0 ? 1 : -1) * halfDepth : u * halfDepth;
      const isRibbon = Math.abs(u) < 0.17 || (isTop && Math.abs(v) < 0.17);
      const shade = isTop ? 1.28 : side === 0 || side === 3 ? 1.02 : 0.67;
      emit(px, py, pz, isRibbon ? ribbon : color,
        0.018 + random() * 0.019, shade * (isRibbon ? 1.27 : 0.75 + random() * 0.26), isTop ? lid : target);
    }
  }

  for (const signX of [-1, 1]) {
    for (const signZ of [-1, 1]) {
      for (let index = 0; index < 34; index++) {
        const t = index / 33;
        emit(signX * halfWidth, t * height, signZ * halfDepth, color, 0.023, 1.45);
        emit(signX * halfWidth, height, signZ * halfDepth * t,
          t < 0.17 ? ribbon : color, 0.023, 1.45, lid);
        emit(signX * halfWidth * t, height, signZ * halfDepth,
          t < 0.17 ? ribbon : color, 0.023, 1.45, lid);
      }
    }
  }
  sampleBow(lid, x, base + height + 0.024, z, size * 0.34, ribbon, random, true);
}

function sampleGround(target, random) {
  for (let index = 0; index < 4100; index++) {
    const angle = index * GOLDEN_ANGLE;
    const radius = Math.sqrt(random());
    const drift = 1 + 0.046 * Math.cos(angle * 5) + 0.027 * Math.sin(angle * 11);
    const y = FLOOR + 0.14 * (1 - radius * radius) + (random() - 0.5) * 0.045;
    const color = radius < 0.73 && index % 4 ? 0x91c5d9 : 0x567b9e;
    point(target, Math.cos(angle) * radius * 2.29 * drift, y,
      Math.sin(angle) * radius * 1.57 * drift + 0.23, color,
      0.016 + random() * 0.027, (1 - radius * 0.54) * (0.64 + random() * 0.62));
  }
}

function sampleSnow(target, random) {
  for (let index = 0; index < 430; index++) {
    const foreground = index % 8 === 0;
    point(target, (random() - 0.5) * 13, FLOOR + random() * 7.3,
      foreground ? 2.15 + random() * 1.15 : -3.7 + random() * 4.7,
      index % 9 === 0 ? 0xffdeab : 0xc0defb,
      foreground ? 0.030 + random() * 0.037 : 0.014 + random() * 0.040,
      0.26 + random() * 0.54, random() * TAU);
  }
}

export function sampleTree() {
  const random = seededRandom();
  const crown = cloud();
  const trunk = cloud();
  const star = cloud();
  const lights = cloud();
  const bells = {};
  const stockings = cloud();
  const gifts = cloud();
  const giftLid = cloud();
  const hotSpots = [];
  const ground = cloud();
  const glow = cloud();
  const snow = cloud();

  sampleCrown(crown, random);
  sampleTrunk(trunk, random);
  sampleStar(star, glow, random);
  sampleLights(lights, glow, random);

  function mount(angle, height, tilt, scale, clearance) {
    const yaw = angle * Math.PI / 180;
    const roll = tilt * Math.PI / 180;
    const radial = Math.max(...[-0.24, -0.12, 0, 0.12].map(offset => crownRadiusAt(height + offset * scale))) + clearance;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const tiltSin = Math.sin(roll);
    const tiltCos = Math.cos(roll);
    function transform(x, y, z) {
      const horizontal = x * tiltCos - y * tiltSin;
      return [horizontal * cos + (radial + z) * sin,
        height + x * tiltSin + y * tiltCos,
        -horizontal * sin + (radial + z) * cos];
    }
    return { transform, tangent: [cos, -sin] };
  }

  function movePoints(target, from, transform) {
    for (let index = from; index < target.positions.length; index += 3) {
      const [x, y, z] = transform(target.positions[index], target.positions[index + 1], target.positions[index + 2]);
      target.positions[index] = x;
      target.positions[index + 1] = y;
      target.positions[index + 2] = z;
    }
  }

  const bellMounts = [
    [-58, 0.95, 0.91, -8], [25, 1.36, 0.82, 7], [43, 0.18, 0.92, -6],
    [-12, -0.73, 0.88, 9], [-132, 0.53, 0.91, 7], [154, -0.59, 0.81, -11]
  ];
  bellMounts.forEach(([angle, y, scale, tilt], index) => {
    const target = cloud();
    const { transform, tangent } = mount(angle, y, tilt, scale, 0.19);
    sampleBell(target, 0, 0, 0, scale, random);
    movePoints(target, 0, transform);
    target.bellPivot = transform(0, 0.21 * scale, 0);
    target.bellTangent = tangent;
    bells[`bell${index}`] = target;
    hotSpots.push({ action: 'bell', index, position: transform(0, -0.055 * scale, 0.06), radius: 0.32 * scale });
  });

  const stockingMounts = [
    [-36, 0.10, 0.94, 9, -1], [17, 0.68, 0.84, -8, 1], [60, -0.76, 0.91, 10, 1],
    [-65, -1.32, 1.00, -7, -1], [126, 0.17, 0.93, 7, 1], [-149, -1.18, 0.92, -9, -1]
  ];
  stockingMounts.forEach(([angle, y, scale, tilt, direction], index) => {
    const { transform } = mount(angle, y, tilt, scale, 0.18);
    const from = stockings.positions.length;
    sampleStocking(stockings, 0, 0, 0, direction, scale, random);
    movePoints(stockings, from, transform);
    hotSpots.push({
      action: 'stocking', index,
      position: transform(direction * 0.055 * scale, 0.025 * scale, 0.065),
      radius: 0.34 * scale,
      mouth: transform(direction * 0.052 * scale, 0.33 * scale, 0.10 * scale)
    });
  });

  function addGift(x, z, size, rotation, color, ribbon, lid) {
    sampleGift(gifts, x, z, size, rotation, color, ribbon, random, lid);
    hotSpots.push({ action: 'gift', position: [x, FLOOR + 0.067 + size * 0.44, z], radius: size * 0.63 });
  }

  addGift(-1.16, 1.02, 0.84, -0.29, 0xe93850, 0xffcc6c, giftLid);
  addGift(0.86, 1.43, 0.72, 0.31, 0x2fa178, 0xff6670);
  addGift(1.48, 0.73, 0.48, -0.19, 0x518aba, 0xffdb9a);
  sampleGround(ground, random);
  sampleSnow(snow, random);

  const clouds = { crown, trunk, star, lights, ...bells, stockings, gifts, giftLid, ground, glow, snow };
  return { clouds, hotSpots };
}
