import type { DrawData, DrawSegment, FillCommand, Point } from '@skribbl/shared';

/** Screen/client coords -> fixed logical canvas space via bounding-rect ratio. */
export function toLogical(canvas: HTMLCanvasElement, clientX: number, clientY: number): Point {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * canvas.width,
    y: ((clientY - rect.top) / rect.height) * canvas.height,
  };
}

export function clear(ctx: CanvasRenderingContext2D): void {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

// All segments in a batch share one stroke's style (flushed per-stroke), so read it from the first.
export function renderSegments(ctx: CanvasRenderingContext2D, segments: DrawSegment[]): void {
  const first = segments[0];
  if (!first) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = first.color;
  ctx.lineWidth = first.width;
  ctx.globalCompositeOperation = first.tool === 'eraser' ? 'destination-out' : 'source-over';

  const points: Point[] = [first.from, ...segments.map((s) => s.to)];
  ctx.beginPath();
  const p0 = points[0]!;
  ctx.moveTo(p0.x, p0.y);
  for (let i = 1; i < points.length - 1; i++) {
    const cur = points[i]!;
    const next = points[i + 1]!;
    // Curve through the midpoint, using the sample point as the control point.
    ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + next.x) / 2, (cur.y + next.y) / 2);
  }
  const last = points[points.length - 1]!;
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

function hexToRgba(hex: string): [number, number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0, 255];
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

export function floodFill(ctx: CanvasRenderingContext2D, fill: FillCommand): void {
  const { width, height } = ctx.canvas;
  const sx = Math.floor(fill.x);
  const sy = Math.floor(fill.y);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return;

  const image = ctx.getImageData(0, 0, width, height);
  const data = image.data;
  const at = (px: number, py: number): number => (py * width + px) * 4;

  const start = at(sx, sy);
  const target: [number, number, number, number] = [
    data[start]!,
    data[start + 1]!,
    data[start + 2]!,
    data[start + 3]!,
  ];
  const next = hexToRgba(fill.color);
  // Tolerance absorbs anti-aliased edges so fills don't leave 1px halos.
  const TOL = 32;
  const matches = (i: number): boolean =>
    Math.abs(data[i]! - target[0]) <= TOL &&
    Math.abs(data[i + 1]! - target[1]) <= TOL &&
    Math.abs(data[i + 2]! - target[2]) <= TOL &&
    Math.abs(data[i + 3]! - target[3]) <= TOL;

  if (matches(start) && target[0] === next[0] && target[1] === next[1] && target[2] === next[2] && target[3] === next[3]) {
    return; // already the fill color
  }

  const stack: Array<[number, number]> = [[sx, sy]];
  while (stack.length) {
    const cell = stack.pop();
    if (!cell) break;
    const [px, py] = cell;
    if (px < 0 || py < 0 || px >= width || py >= height) continue;
    const i = at(px, py);
    if (!matches(i)) continue;
    data[i] = next[0];
    data[i + 1] = next[1];
    data[i + 2] = next[2];
    data[i + 3] = next[3];
    stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
  ctx.putImageData(image, 0, 0);
}

export function applyDrawData(ctx: CanvasRenderingContext2D, cmd: DrawData): void {
  if ('clear' in cmd) clear(ctx);
  else if ('fill' in cmd) floodFill(ctx, cmd.fill);
  else renderSegments(ctx, cmd.segments);
}
