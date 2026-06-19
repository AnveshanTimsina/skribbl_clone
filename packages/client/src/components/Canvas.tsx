import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DRAW_FLUSH_MS,
  DRAW_FLUSH_POINTS,
  type DrawSegment,
  type DrawTool,
  type FillCommand,
  type Point,
} from '@skribbl/shared';
import { socket } from '../socket';
import { drawBus } from '../store/drawBus';
import { applyDrawData, clear, floodFill, renderSegments, toLogical } from '../canvas/render';
import { BRUSH_SIZES, Toolbar, type ToolMode } from './Toolbar';

type LocalCommand = { segments: DrawSegment[] } | { fill: FillCommand };

export function Canvas({ isDrawer }: { isDrawer: boolean }): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);

  const drawing = useRef(false);
  const last = useRef<Point | null>(null);
  const pending = useRef<DrawSegment[]>([]);
  const currentStroke = useRef<DrawSegment[]>([]);
  const flushTimer = useRef<number | null>(null);
  const commands = useRef<LocalCommand[]>([]);

  const [color, setColor] = useState('#111827');
  const [width, setWidth] = useState(BRUSH_SIZES[1]!);
  const [tool, setTool] = useState<ToolMode>('pen');

  // Replay the buffered log on mount, then render live frames. The drawer's bus
  // stays empty — they render their own strokes locally and are not echoed back.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    if (!ctx) return;
    ctxRef.current = ctx;
    clear(ctx);
    for (const cmd of drawBus.getLog()) applyDrawData(ctx, cmd);
    return drawBus.subscribe((cmd) => {
      if ('clear' in cmd) commands.current = [];
      applyDrawData(ctx, cmd);
    });
  }, []);

  function flush(): void {
    if (flushTimer.current != null) {
      clearTimeout(flushTimer.current);
      flushTimer.current = null;
    }
    if (pending.current.length === 0) return;
    const batch = pending.current;
    pending.current = [];
    socket.emit('draw', batch);
  }

  function scheduleFlush(): void {
    if (flushTimer.current == null) {
      flushTimer.current = window.setTimeout(() => {
        flushTimer.current = null;
        flush();
      }, DRAW_FLUSH_MS);
    }
  }

  function onPointerDown(e: PointerEvent<HTMLCanvasElement>): void {
    if (!isDrawer) return;
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx) return;
    const pt = toLogical(canvas, e.clientX, e.clientY);

    if (tool === 'fill') {
      const fill: FillCommand = { fill: true, x: pt.x, y: pt.y, color };
      floodFill(ctx, fill);
      socket.emit('draw', fill);
      commands.current.push({ fill });
      return;
    }

    drawing.current = true;
    last.current = pt;
    currentStroke.current = [];
    canvas.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent<HTMLCanvasElement>): void {
    if (!isDrawer || !drawing.current) return;
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx || !last.current) return;

    const pt = toLogical(canvas, e.clientX, e.clientY);
    const seg: DrawSegment = {
      from: last.current,
      to: pt,
      color,
      width,
      tool: (tool === 'eraser' ? 'eraser' : 'pen') as DrawTool,
    };
    last.current = pt;
    pending.current.push(seg);
    currentStroke.current.push(seg);
    renderSegments(ctx, [seg]); // zero-latency local render

    if (pending.current.length >= DRAW_FLUSH_POINTS) flush();
    else scheduleFlush();
  }

  function endStroke(): void {
    if (!isDrawer || !drawing.current) return;
    drawing.current = false;
    last.current = null;
    flush();
    if (currentStroke.current.length) {
      commands.current.push({ segments: currentStroke.current });
      currentStroke.current = [];
    }
  }

  function onClear(): void {
    const ctx = ctxRef.current;
    if (!ctx) return;
    clear(ctx);
    commands.current = [];
    socket.emit('clearCanvas', {});
  }

  // Drop the last command, then re-emit the rebuilt list so receivers match.
  function onUndo(): void {
    const ctx = ctxRef.current;
    if (!ctx) return;
    commands.current.pop();
    clear(ctx);
    for (const c of commands.current) {
      if ('segments' in c) renderSegments(ctx, c.segments);
      else floodFill(ctx, c.fill);
    }
    socket.emit('clearCanvas', {});
    for (const c of commands.current) {
      if ('segments' in c) socket.emit('draw', c.segments);
      else socket.emit('draw', c.fill);
    }
  }

  return (
    <div>
      {isDrawer && (
        <Toolbar
          color={color}
          setColor={setColor}
          width={width}
          setWidth={setWidth}
          tool={tool}
          setTool={setTool}
          onClear={onClear}
          onUndo={onUndo}
        />
      )}
      <div style={styles.frame}>
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          style={{ ...styles.canvas, cursor: isDrawer ? 'crosshair' : 'default' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endStroke}
          onPointerLeave={endStroke}
          onPointerCancel={endStroke}
        />
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  frame: { width: '100%', maxWidth: 800, margin: '0 auto', aspectRatio: '4 / 3' },
  canvas: {
    width: '100%',
    height: '100%',
    display: 'block',
    background: 'white',
    borderRadius: 10,
    border: '1px solid #e5e7eb',
    touchAction: 'none', // single Pointer Events path; prevents touch scrolling
  },
};
