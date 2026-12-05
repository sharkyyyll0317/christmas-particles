export function sampleTitle() {
  const width = 690;
  const height = 255;
  const canvas = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Unable to sample the particle title');

  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.font = 'italic 111px Georgia, "Times New Roman", serif';
  context.fillText('Merry', width / 2, 104);
  context.font = '113px Georgia, "Times New Roman", serif';
  context.fillText('Christmas', width / 2, 218, width - 30);

  const { data } = context.getImageData(0, 0, width, height);
  const samples = [];
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  for (let y = 1; y < height; y += 3) {
    for (let x = 1; x < width; x += 3) {
      const sampleX = x + (y % 7 === 0 ? 1 : 0);
      const alpha = data[(y * width + sampleX) * 4 + 3];
      if (alpha < 72) continue;
      samples.push([sampleX, y, alpha]);
      minX = Math.min(minX, sampleX);
      maxX = Math.max(maxX, sampleX);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }

  const span = Math.max(1, maxX - minX);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const cloud = { positions: [], colors: [], sizes: [], strengths: [], phases: [], title: true };
  const palette = [0xf3bd71, 0xffd996, 0xffe7ba, 0xfff2d4, 0xfff8ea];
  for (const [x, y, alpha] of samples) {
    const variation = ((Math.imul(x, 374761393) ^ Math.imul(y, 668265263)) >>> 0) % 997 / 997;
    const warmth = (maxY - y) / Math.max(1, maxY - minY);
    const tint = Math.min(4, Math.floor((warmth * 0.78 + variation * 0.22) * 5));
    cloud.positions.push((x - centerX) / span, (centerY - y) / span, (variation - 0.5) * 0.028);
    cloud.colors.push(palette[tint]);
    cloud.sizes.push(0.015 + variation * 0.015);
    cloud.strengths.push(0.84 + alpha / 255 * 0.53 + variation ** 3 * 0.54);
    cloud.phases.push(-1);
  }
  return cloud;
}
