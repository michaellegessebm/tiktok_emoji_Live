import { useEffect, useRef, useState } from "react";

type Point = { x: number; y: number };
type Stroke = { points: Point[]; color: string; width: number; erase: boolean };

type Props = {
  enabled: boolean;
  erase: boolean;
  color: string;
  width: number;
  clearKey: number;
};

function drawStrokes(canvas: HTMLCanvasElement, strokes: Stroke[]) {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(rect.width * ratio));
  canvas.height = Math.max(1, Math.round(rect.height * ratio));
  const context = canvas.getContext("2d");
  if (!context) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, rect.width, rect.height);
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    context.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
    context.strokeStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    context.moveTo(stroke.points[0].x * rect.width, stroke.points[0].y * rect.height);
    for (const point of stroke.points.slice(1)) context.lineTo(point.x * rect.width, point.y * rect.height);
    if (stroke.points.length === 1) context.lineTo(stroke.points[0].x * rect.width + 0.1, stroke.points[0].y * rect.height + 0.1);
    context.stroke();
  }
  context.globalCompositeOperation = "source-over";
}

export function StageDrawingCanvas({ enabled, erase, color, width, clearKey }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const activeRef = useRef<Stroke | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => drawStrokes(canvas, strokesRef.current);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [revision]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) drawStrokes(canvas, strokesRef.current);
  }, [revision]);

  useEffect(() => {
    if (clearKey === 0) return;
    strokesRef.current = [];
    activeRef.current = null;
    setRevision((value) => value + 1);
  }, [clearKey]);

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!enabled) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const stroke: Stroke = { points: [pointFromEvent(event)], color, width, erase };
    activeRef.current = stroke;
    strokesRef.current = [...strokesRef.current, stroke];
    setRevision((value) => value + 1);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeRef.current;
    if (!enabled || !stroke || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    stroke.points.push(point);
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const context = canvas.getContext("2d");
    if (!context) return;
    context.globalCompositeOperation = stroke.erase ? "destination-out" : "source-over";
    context.strokeStyle = stroke.color;
    context.lineWidth = stroke.width;
    context.lineCap = "round";
    context.lineJoin = "round";
    const previous = stroke.points[stroke.points.length - 2];
    context.beginPath();
    context.moveTo(previous.x * rect.width, previous.y * rect.height);
    context.lineTo(point.x * rect.width, point.y * rect.height);
    context.stroke();
    context.globalCompositeOperation = "source-over";
  };

  const finishStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    activeRef.current = null;
  };

  return (
    <canvas
      ref={canvasRef}
      aria-label={enabled ? erase ? "Erase drawings on Stage" : "Draw on Stage" : "Stage drawing"}
      className={`absolute inset-0 z-10 h-full w-full ${enabled ? "touch-none cursor-crosshair" : "pointer-events-none"}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      onClick={(event) => event.stopPropagation()}
      data-testid="stage-drawing-canvas"
    />
  );
}
