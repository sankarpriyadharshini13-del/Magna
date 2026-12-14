"use client";

import { useEffect, useRef } from "react";

export type ScrollSequenceVariant = "shop" | "distributors" | "export";

type NodeKind =
  | "pouch"
  | "bottle"
  | "bowl"
  | "mortar"
  | "leaf"
  | "truck"
  | "crate"
  | "hub"
  | "ship"
  | "plane"
  | "container"
  | "compass";

interface SequenceNode {
  kind: NodeKind;
  bx: number;
  by: number;
  dx: number;
  dy: number;
  depth: number;
  size: number;
  rot0: number;
  drot: number;
  phase: number;
}

const SHOP_NODES: SequenceNode[] = [
  { kind: "pouch", bx: 0.07, by: 0.2, dx: 0.08, dy: -0.32, depth: 0.95, size: 128, rot0: -0.14, drot: 0.36, phase: 0.2 },
  { kind: "bottle", bx: 0.91, by: 0.24, dx: -0.09, dy: -0.36, depth: 0.92, size: 132, rot0: 0.14, drot: -0.3, phase: 1.0 },
  { kind: "mortar", bx: 0.14, by: 0.62, dx: 0.1, dy: -0.48, depth: 0.85, size: 118, rot0: -0.08, drot: 0.25, phase: 1.8 },
  { kind: "bowl", bx: 0.86, by: 0.68, dx: -0.09, dy: -0.44, depth: 0.88, size: 122, rot0: 0.1, drot: -0.28, phase: 2.7 },
  { kind: "leaf", bx: 0.32, by: 0.42, dx: 0.08, dy: -0.38, depth: 0.65, size: 82, rot0: -0.4, drot: 1.1, phase: 3.4 },
  { kind: "pouch", bx: 0.78, by: 1.06, dx: -0.11, dy: -0.58, depth: 0.82, size: 118, rot0: 0.16, drot: -0.38, phase: 4.1 },
  { kind: "leaf", bx: 0.12, by: 1.05, dx: 0.11, dy: -0.62, depth: 0.7, size: 86, rot0: 0.35, drot: -1.1, phase: 4.9 },
  { kind: "bottle", bx: 0.22, by: 1.36, dx: 0.09, dy: -0.58, depth: 0.85, size: 122, rot0: -0.12, drot: 0.3, phase: 5.5 },
  { kind: "bowl", bx: 0.88, by: 1.38, dx: -0.07, dy: -0.54, depth: 0.8, size: 112, rot0: -0.08, drot: 0.26, phase: 6.1 },
];

const DISTRIBUTOR_NODES: SequenceNode[] = [
  { kind: "truck", bx: 0.09, by: 0.22, dx: 0.14, dy: -0.3, depth: 0.95, size: 136, rot0: -0.05, drot: 0.14, phase: 0.3 },
  { kind: "crate", bx: 0.9, by: 0.24, dx: -0.09, dy: -0.34, depth: 0.9, size: 124, rot0: 0.12, drot: -0.28, phase: 1.2 },
  { kind: "pouch", bx: 0.12, by: 0.68, dx: 0.09, dy: -0.46, depth: 0.84, size: 118, rot0: -0.1, drot: 0.28, phase: 2.1 },
  { kind: "hub", bx: 0.85, by: 0.72, dx: -0.08, dy: -0.44, depth: 0.88, size: 116, rot0: 0, drot: 0.65, phase: 2.9 },
  { kind: "bottle", bx: 0.28, by: 1.08, dx: 0.09, dy: -0.56, depth: 0.78, size: 114, rot0: 0.1, drot: -0.26, phase: 3.8 },
  { kind: "truck", bx: 0.86, by: 1.18, dx: -0.14, dy: -0.54, depth: 0.92, size: 132, rot0: 0.04, drot: -0.12, phase: 4.6 },
  { kind: "crate", bx: 0.14, by: 1.36, dx: 0.08, dy: -0.56, depth: 0.82, size: 118, rot0: -0.12, drot: 0.3, phase: 5.4 },
];

const EXPORT_NODES: SequenceNode[] = [
  { kind: "ship", bx: 0.1, by: 0.22, dx: 0.14, dy: -0.28, depth: 0.95, size: 142, rot0: -0.04, drot: 0.1, phase: 0.2 },
  { kind: "plane", bx: 0.88, by: 0.22, dx: -0.15, dy: -0.34, depth: 0.92, size: 120, rot0: -0.22, drot: -0.18, phase: 1.1 },
  { kind: "container", bx: 0.14, by: 0.66, dx: 0.09, dy: -0.46, depth: 0.88, size: 134, rot0: -0.08, drot: 0.24, phase: 2.0 },
  { kind: "compass", bx: 0.86, by: 0.7, dx: -0.08, dy: -0.44, depth: 0.84, size: 118, rot0: 0, drot: 0.95, phase: 2.9 },
  { kind: "container", bx: 0.78, by: 1.08, dx: -0.1, dy: -0.58, depth: 0.85, size: 128, rot0: 0.1, drot: -0.26, phase: 3.7 },
  { kind: "ship", bx: 0.16, by: 1.24, dx: 0.12, dy: -0.54, depth: 0.9, size: 136, rot0: 0.04, drot: -0.1, phase: 4.5 },
  { kind: "plane", bx: 0.84, by: 1.38, dx: -0.12, dy: -0.56, depth: 0.82, size: 114, rot0: -0.2, drot: -0.15, phase: 5.2 },
];

function drawPouch(ctx: CanvasRenderingContext2D, s: number) {
  const w = s * 0.72;
  const h = s;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, s * 0.1);
  ctx.fillStyle = "rgba(212, 168, 110, 0.56)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "rgba(27, 61, 42, 0.45)";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-w / 2 + 5, -h / 2 + s * 0.16);
  ctx.lineTo(w / 2 - 5, -h / 2 + s * 0.16);
  ctx.strokeStyle = "rgba(27, 61, 42, 0.36)";
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(-w * 0.35, -h * 0.18, w * 0.7, h * 0.48, s * 0.05);
  ctx.fillStyle = "rgba(251, 247, 239, 0.85)";
  ctx.fill();
  ctx.strokeStyle = "rgba(60, 116, 76, 0.45)";
  ctx.stroke();

  // Organic leaf emblem inside label
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.08);
  ctx.quadraticCurveTo(s * 0.1, 0, 0, h * 0.12);
  ctx.quadraticCurveTo(-s * 0.1, 0, 0, -h * 0.08);
  ctx.fillStyle = "rgba(60, 116, 76, 0.58)";
  ctx.fill();
}

function drawBottle(ctx: CanvasRenderingContext2D, s: number) {
  const w = s * 0.52;
  const h = s;
  ctx.beginPath();
  ctx.roundRect(-w * 0.24, -h / 2, w * 0.48, h * 0.15, 4);
  ctx.fillStyle = "rgba(27, 61, 42, 0.62)";
  ctx.fill();

  ctx.beginPath();
  ctx.roundRect(-w / 2, -h * 0.24, w, h * 0.74, s * 0.12);
  ctx.fillStyle = "rgba(217, 164, 65, 0.48)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "rgba(27, 61, 42, 0.45)";
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(-w * 0.38, -h * 0.05, w * 0.76, h * 0.36, 4);
  ctx.fillStyle = "rgba(251, 247, 239, 0.86)";
  ctx.fill();
  ctx.strokeStyle = "rgba(200, 96, 43, 0.48)";
  ctx.stroke();
}

function drawBowl(ctx: CanvasRenderingContext2D, s: number) {
  const r = s * 0.44;
  ctx.beginPath();
  ctx.arc(0, -r * 0.08, r * 0.74, Math.PI, 0);
  ctx.fillStyle = "rgba(200, 96, 43, 0.5)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = "rgba(150, 98, 56, 0.54)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "rgba(27, 61, 42, 0.48)";
  ctx.stroke();
}

function drawMortar(ctx: CanvasRenderingContext2D, s: number) {
  const r = s * 0.38;
  // Pestle
  ctx.save();
  ctx.rotate(0.45);
  ctx.beginPath();
  ctx.roundRect(-s * 0.08, -s * 0.48, s * 0.16, s * 0.54, s * 0.08);
  ctx.fillStyle = "rgba(120, 128, 118, 0.55)";
  ctx.fill();
  ctx.strokeStyle = "rgba(27, 61, 42, 0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Stone bowl
  ctx.beginPath();
  ctx.arc(0, s * 0.04, r, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = "rgba(88, 98, 88, 0.46)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "rgba(27, 61, 42, 0.5)";
  ctx.stroke();
}

function drawLeaf(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.5);
  ctx.quadraticCurveTo(s * 0.42, -s * 0.08, 0, s * 0.5);
  ctx.quadraticCurveTo(-s * 0.42, -s * 0.08, 0, -s * 0.5);
  ctx.fillStyle = "rgba(60, 116, 76, 0.44)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(27, 61, 42, 0.5)";
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -s * 0.4);
  ctx.lineTo(0, s * 0.44);
  ctx.strokeStyle = "rgba(251, 247, 239, 0.72)";
  ctx.stroke();
}

function drawTruck(ctx: CanvasRenderingContext2D, s: number) {
  const w = s * 0.92;
  const h = s * 0.52;
  // Cargo box
  ctx.beginPath();
  ctx.roundRect(-w * 0.48, -h * 0.48, w * 0.62, h * 0.78, 6);
  ctx.fillStyle = "rgba(27, 61, 42, 0.38)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "rgba(27, 61, 42, 0.55)";
  ctx.stroke();

  // Cab
  ctx.beginPath();
  ctx.roundRect(w * 0.14, -h * 0.24, w * 0.34, h * 0.54, 6);
  ctx.fillStyle = "rgba(200, 96, 43, 0.48)";
  ctx.fill();
  ctx.stroke();

  // Wheels
  for (const wx of [-w * 0.28, w * 0.28]) {
    ctx.beginPath();
    ctx.arc(wx, h * 0.34, s * 0.1, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(27, 61, 42, 0.65)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(wx, h * 0.34, s * 0.04, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(251, 247, 239, 0.85)";
    ctx.fill();
  }
}

function drawCrate(ctx: CanvasRenderingContext2D, s: number) {
  const w = s * 0.86;
  const h = s * 0.72;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, s * 0.07);
  ctx.fillStyle = "rgba(217, 164, 65, 0.46)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "rgba(27, 61, 42, 0.48)";
  ctx.stroke();

  ctx.beginPath();
  ctx.rect(-w * 0.14, -h / 2, w * 0.28, h * 0.34);
  ctx.fillStyle = "rgba(200, 96, 43, 0.44)";
  ctx.fill();
}

function drawHub(ctx: CanvasRenderingContext2D, s: number) {
  const r = s * 0.36;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(200, 96, 43, 0.42)";
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r, Math.sin(a) * r, s * 0.07, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(27, 61, 42, 0.55)";
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(200, 96, 43, 0.58)";
  ctx.fill();
}

function drawContainer(ctx: CanvasRenderingContext2D, s: number) {
  const w = s;
  const h = s * 0.56;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, s * 0.05);
  ctx.fillStyle = "rgba(27, 61, 42, 0.34)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "rgba(27, 61, 42, 0.54)";
  ctx.stroke();

  for (let i = -3; i <= 3; i++) {
    const x = (i * w) / 9;
    ctx.beginPath();
    ctx.moveTo(x, -h * 0.36);
    ctx.lineTo(x, h * 0.36);
    ctx.strokeStyle = "rgba(217, 164, 65, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawShip(ctx: CanvasRenderingContext2D, s: number) {
  const w = s * 0.96;
  const h = s * 0.56;
  // Containers on deck
  ctx.beginPath();
  ctx.rect(-w * 0.28, -h * 0.42, w * 0.22, h * 0.28);
  ctx.fillStyle = "rgba(200, 96, 43, 0.5)";
  ctx.fill();
  ctx.beginPath();
  ctx.rect(-w * 0.04, -h * 0.48, w * 0.22, h * 0.34);
  ctx.fillStyle = "rgba(217, 164, 65, 0.54)";
  ctx.fill();

  // Hull
  ctx.beginPath();
  ctx.moveTo(-w * 0.46, -h * 0.12);
  ctx.lineTo(w * 0.48, -h * 0.12);
  ctx.lineTo(w * 0.34, h * 0.32);
  ctx.lineTo(-w * 0.36, h * 0.32);
  ctx.closePath();
  ctx.fillStyle = "rgba(27, 61, 42, 0.48)";
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = "rgba(27, 61, 42, 0.62)";
  ctx.stroke();
}

function drawPlane(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(s * 0.46, 0);
  ctx.lineTo(-s * 0.1, -s * 0.1);
  ctx.lineTo(-s * 0.3, -s * 0.42);
  ctx.lineTo(-s * 0.4, -s * 0.42);
  ctx.lineTo(-s * 0.26, -s * 0.08);
  ctx.lineTo(-s * 0.44, -s * 0.06);
  ctx.lineTo(-s * 0.48, -s * 0.18);
  ctx.lineTo(-s * 0.52, -s * 0.18);
  ctx.lineTo(-s * 0.48, s * 0.06);
  ctx.lineTo(-s * 0.26, s * 0.08);
  ctx.lineTo(-s * 0.4, s * 0.42);
  ctx.lineTo(-s * 0.3, s * 0.42);
  ctx.lineTo(-s * 0.1, s * 0.1);
  ctx.closePath();
  ctx.fillStyle = "rgba(27, 61, 42, 0.42)";
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = "rgba(200, 96, 43, 0.55)";
  ctx.stroke();
}

function drawCompass(ctx: CanvasRenderingContext2D, s: number) {
  const r = s * 0.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(27, 61, 42, 0.4)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -r * 0.78);
  ctx.lineTo(r * 0.2, 0);
  ctx.lineTo(0, r * 0.78);
  ctx.lineTo(-r * 0.2, 0);
  ctx.closePath();
  ctx.fillStyle = "rgba(200, 96, 43, 0.48)";
  ctx.fill();
}

function drawGlobeBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, progress: number) {
  const cx = w * 0.5;
  const cy = h * 0.52;
  const r = Math.min(w, h) * 0.38;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(progress * 0.48 - 0.18);

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(27, 61, 42, 0.2)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const phase = progress * Math.PI * 1.8;
  for (let i = 0; i < 4; i++) {
    const rx = Math.abs(Math.cos(phase + (i * Math.PI) / 4)) * r;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(6, rx), r, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(60, 116, 76, 0.18)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  for (const frac of [-0.55, -0.25, 0.25, 0.55]) {
    const yy = r * frac;
    const rw = Math.sqrt(Math.max(0, r * r - yy * yy));
    ctx.beginPath();
    ctx.moveTo(-rw, yy);
    ctx.lineTo(rw, yy);
    ctx.strokeStyle = "rgba(27, 61, 42, 0.16)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Shipping trade route arc traced by scroll progress
  const endAngle = -Math.PI * 0.85 + Math.PI * 1.45 * Math.max(0.18, progress);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.12, -Math.PI * 0.85, endAngle);
  ctx.strokeStyle = "rgba(200, 96, 43, 0.42)";
  ctx.lineWidth = 2.8;
  ctx.setLineDash([8, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Moving route beacon dot
  ctx.beginPath();
  ctx.arc(Math.cos(endAngle) * r * 1.12, Math.sin(endAngle) * r * 1.12, 6, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(200, 96, 43, 0.72)";
  ctx.fill();
  ctx.restore();
}

function drawRouteBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, progress: number, variant: ScrollSequenceVariant) {
  if (variant === "export") {
    drawGlobeBackdrop(ctx, w, h, progress);
    return;
  }

  ctx.save();
  const shiftY = (progress - 0.5) * h * 0.26;
  ctx.beginPath();
  ctx.moveTo(-w * 0.05, h * 0.74 - shiftY);
  ctx.bezierCurveTo(w * 0.28, h * 0.34 - shiftY * 0.5, w * 0.68, h * 0.88 + shiftY * 0.4, w * 1.05, h * 0.36 + shiftY);
  ctx.strokeStyle = variant === "distributors" ? "rgba(200, 96, 43, 0.3)" : "rgba(60, 116, 76, 0.24)";
  ctx.lineWidth = 2.8;
  if (variant === "distributors") ctx.setLineDash([10, 8]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(-w * 0.05, h * 0.28 + shiftY * 0.6);
  ctx.bezierCurveTo(w * 0.35, h * 0.64 + shiftY * 0.3, w * 0.72, h * 0.16 - shiftY * 0.5, w * 1.05, h * 0.64 - shiftY * 0.6);
  ctx.strokeStyle = "rgba(217, 164, 65, 0.28)";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();
}

/**
 * Full-viewport fixed scroll-sequence canvas animation.
 * Smoothly scrubs themed packaging, kitchen, distribution, and export sequences in sync with scroll
 * at 60fps with zero asset download lag.
 */
export default function ScrollSequenceBg({ variant }: { variant: ScrollSequenceVariant }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const nodes = variant === "export" ? EXPORT_NODES : variant === "distributors" ? DISTRIBUTOR_NODES : SHOP_NODES;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let targetProgress = 0;
    let currentProgress = 0;
    let rafId = 0;
    let running = false;

    const readProgress = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      return Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      render(currentProgress);
    };

    const render = (progress: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const scaleFactor = width < 640 ? 0.62 : width < 1024 ? 0.82 : 1;
      drawRouteBackdrop(ctx, width, height, progress, variant);

      for (const node of nodes) {
        const rawY = node.by + node.dy * progress * (0.9 + node.depth * 0.45);
        const y = ((rawY % 1.45) + 1.45) % 1.45 - 0.22;
        const x = node.bx + node.dx * progress + Math.sin(progress * Math.PI * 2 + node.phase) * 0.03 * node.depth;

        const px = x * width;
        const py = y * height;
        const rot = node.rot0 + node.drot * progress;
        const tiltScaleX = 0.86 + 0.14 * Math.cos(progress * Math.PI * 2 + node.phase);
        const s = node.size * scaleFactor * (0.85 + node.depth * 0.2);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.scale(tiltScaleX, 1);

        if (node.kind === "pouch") drawPouch(ctx, s);
        else if (node.kind === "bottle") drawBottle(ctx, s);
        else if (node.kind === "bowl") drawBowl(ctx, s);
        else if (node.kind === "mortar") drawMortar(ctx, s);
        else if (node.kind === "leaf") drawLeaf(ctx, s);
        else if (node.kind === "truck") drawTruck(ctx, s);
        else if (node.kind === "crate") drawCrate(ctx, s);
        else if (node.kind === "hub") drawHub(ctx, s);
        else if (node.kind === "container") drawContainer(ctx, s);
        else if (node.kind === "ship") drawShip(ctx, s);
        else if (node.kind === "plane") drawPlane(ctx, s);
        else drawCompass(ctx, s);

        ctx.restore();
      }
    };

    const tick = () => {
      const diff = targetProgress - currentProgress;
      currentProgress += diff * 0.12;
      render(currentProgress);
      if (Math.abs(diff) > 0.0005) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentProgress = targetProgress;
        render(currentProgress);
        running = false;
      }
    };

    const onScroll = () => {
      targetProgress = readProgress();
      if (reducedMotion) {
        render(targetProgress);
        return;
      }
      if (!running) {
        running = true;
        rafId = requestAnimationFrame(tick);
      }
    };

    targetProgress = readProgress();
    currentProgress = targetProgress;
    resize();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", resize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0"
    />
  );
}
