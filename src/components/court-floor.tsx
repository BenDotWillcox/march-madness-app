"use client";

import { useEffect, useRef } from "react";
import "./court-floor.css";

const mapleUrl = "/images/court-maple.webp";
const tile = 17;
const radius = 76;
const patchSize = 2 * (radius + 2 * tile);
const motionQuery = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";
const excludedSurface = "a, button, input, select, textarea, label, img, svg, h1, h2, h3, p, [role=dialog], [role=button], [data-court-panel]";

function paintCourt(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const portrait = height > width;
  const margin = Math.min(width, height) * 0.045;
  const scale = Math.min((Math.max(width, height) - 2 * margin) / 94, (Math.min(width, height) - 2 * margin) / 50);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  if (portrait) ctx.rotate(Math.PI / 2);
  ctx.scale(scale, scale);
  ctx.translate(-47, -25);

  const lines = new Path2D();
  lines.rect(0, 0, 94, 50);
  lines.moveTo(47, 0);
  lines.lineTo(47, 50);
  lines.moveTo(53, 25);
  lines.arc(47, 25, 6, 0, 2 * Math.PI);

  const end = new Path2D();
  end.rect(0, 19, 19, 12);
  end.moveTo(19, 19);
  end.arc(19, 25, 6, -Math.PI / 2, Math.PI / 2);
  const threePointRadius = 22.15;
  const corner = 3.33;
  const arcAngle = Math.asin((25 - corner) / threePointRadius);
  end.moveTo(0, corner);
  end.lineTo(5.25 + threePointRadius * Math.cos(arcAngle), corner);
  end.arc(5.25, 25, threePointRadius, -arcAngle, arcAngle);
  end.lineTo(0, 50 - corner);
  end.moveTo(4, 22);
  end.lineTo(4, 28);
  end.moveTo(6, 25);
  end.arc(5.25, 25, 0.75, 0, Math.PI * 2);
  end.moveTo(5.25, 21);
  end.arc(5.25, 25, 4, -Math.PI / 2, Math.PI / 2);
  lines.addPath(end);
  lines.addPath(end, new DOMMatrix([-1, 0, 0, 1, 94, 0]));

  ctx.fillStyle = "rgba(134, 99, 59, 0.055)";
  ctx.fillRect(0, 19, 19, 12);
  ctx.fillRect(75, 19, 19, 12);
  ctx.strokeStyle = "rgba(132, 99, 64, 0.22)";
  ctx.lineWidth = 0.23;
  ctx.stroke(lines);
  ctx.strokeStyle = "rgba(255, 252, 236, 0.85)";
  ctx.lineWidth = 0.16;
  ctx.stroke(lines);
  ctx.restore();
}

function paintRelief(
  ctx: CanvasRenderingContext2D,
  floor: HTMLCanvasElement,
  x: number,
  y: number,
  amount: number,
  dpr: number,
) {
  const left = Math.floor(x) - patchSize / 2;
  const top = Math.floor(y) - patchSize / 2;
  const patch = ctx.canvas;
  patch.style.transform = `translate(${left}px, ${top}px)`;
  ctx.resetTransform();
  ctx.clearRect(0, 0, patch.width, patch.height);
  ctx.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
  const firstRow = Math.max(0, Math.floor((y - radius) / tile));
  const lastRow = Math.ceil((y + radius) / tile);
  const firstColumn = Math.max(0, Math.floor((x - radius) / tile));
  const lastColumn = Math.ceil((x + radius) / tile);

  // Paint back to front so a higher tile can occlude the row behind it.
  for (let row = firstRow; row <= lastRow; row++) {
    for (let column = lastColumn; column >= firstColumn; column--) {
      const bx = column * tile;
      const by = row * tile;
      const distance = Math.hypot(bx + tile / 2 - x, by + tile / 2 - y);
      if (distance >= radius) continue;
      const falloff = (1 + Math.cos(Math.PI * distance / radius)) / 2;
      const lift = 15 * falloff * amount;
      if (lift < 0.32) continue;
      const w = Math.min(tile, floor.width / dpr - bx);
      const h = Math.min(tile, floor.height / dpr - by);
      if (w <= 0 || h <= 0) continue;
      const tx = bx + lift * 0.28;
      const ty = by - lift;

      ctx.fillStyle = `rgba(62, 40, 19, ${0.16 * falloff * amount})`;
      ctx.fillRect(bx - lift * 0.14, by + lift * 0.25, w, h);
      ctx.fillStyle = "#ad8c68";
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, ty);
      ctx.lineTo(tx, ty + h);
      ctx.lineTo(bx, by + h);
      ctx.fill();
      ctx.fillStyle = "#c9a986";
      ctx.beginPath();
      ctx.moveTo(bx, by + h);
      ctx.lineTo(tx, ty + h);
      ctx.lineTo(tx + w, ty + h);
      ctx.lineTo(bx + w, by + h);
      ctx.fill();

      // Sample the actual maple and painted lines beneath this square.
      ctx.drawImage(floor, bx * dpr, by * dpr, w * dpr, h * dpr, tx, ty, w, h);
      ctx.fillStyle = `rgba(255, 249, 228, ${0.09 * falloff * amount})`;
      ctx.fillRect(tx, ty, w, h);
      // A faint bevel makes the square edges readable even on unpainted wood.
      ctx.fillStyle = `rgba(255, 253, 238, ${0.54 * falloff * amount})`;
      ctx.fillRect(tx, ty, w, 1);
      ctx.fillRect(tx, ty, 1, h);
      ctx.fillStyle = `rgba(81, 51, 23, ${0.31 * falloff * amount})`;
      ctx.fillRect(tx, ty + h - 1, w, 1);
      ctx.fillRect(tx + w - 1, ty, 1, h);
    }
  }
}

function isFloor(target: EventTarget | null) {
  if (!(target instanceof Element) || target.closest(excludedSurface)) return false;
  return target.matches("html, body") || Boolean(target.closest("[data-court-surface]"));
}

export function CourtFloor() {
  const baseRef = useRef<HTMLCanvasElement>(null);
  const reliefRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const floor = baseRef.current;
    const relief = reliefRef.current;
    if (!floor || !relief) return;
    const base = floor.getContext("2d");
    const effect = relief.getContext("2d");
    if (!base || !effect) return;

    const motion = window.matchMedia(motionQuery);
    const wood = new Image();
    let dpr = 1;
    let frame = 0;
    let previousTime = 0;
    let amount = 0;
    let active = false;
    let cursor: { x: number; y: number } | null = null;
    let x = 0;
    let y = 0;

    function reset() {
      cancelAnimationFrame(frame);
      frame = previousTime = amount = 0;
      active = false;
      cursor = null;
      relief!.style.visibility = "hidden";
    }

    function drawFloor() {
      reset();
      const width = floor!.clientWidth;
      const height = floor!.clientHeight;
      if (!width || !height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      floor!.width = Math.round(width * dpr);
      floor!.height = Math.round(height * dpr);
      relief!.width = relief!.height = Math.ceil(patchSize * dpr);
      relief!.style.width = relief!.style.height = `${patchSize}px`;
      base!.setTransform(dpr, 0, 0, dpr, 0, 0);
      base!.clearRect(0, 0, width, height);
      if (wood.complete && wood.naturalWidth) {
        base!.fillStyle = base!.createPattern(wood, "repeat") ?? "#e5d0b2";
        base!.fillRect(0, 0, width, height);
      }
      paintCourt(base!, width, height);
    }

    function animate(time: number) {
      frame = 0;
      const elapsed = previousTime ? Math.min(time - previousTime, 64) : 16;
      previousTime = time;
      const dest = Number(active);
      amount += (dest - amount) * (1 - Math.exp(-elapsed / (active ? 55 : 85)));
      if (active && cursor) {
        const follow = 1 - Math.exp(-elapsed / 32);
        x += (cursor.x - x) * follow;
        y += (cursor.y - y) * follow;
      }
      if (!active && amount < 0.01) {
        relief!.style.visibility = "hidden";
        amount = previousTime = 0;
        return;
      }
      relief!.style.visibility = "visible";
      paintRelief(effect!, floor!, x, y, amount, dpr);
      if (Math.abs(dest - amount) > 0.005 || (active && cursor && Math.hypot(x - cursor.x, y - cursor.y) > 0.1)) {
        frame = requestAnimationFrame(animate);
      } else {
        previousTime = 0;
      }
    }

    function setActive(value: boolean) {
      if (value && !active && !amount && cursor) ({ x, y } = cursor);
      active = value;
      if (!frame && (active || amount)) frame = requestAnimationFrame(animate);
    }

    function move(event: PointerEvent) {
      if (!motion.matches || event.pointerType === "touch" || !wood.complete || !wood.naturalWidth) return;
      cursor = { x: event.clientX, y: event.clientY };
      setActive(isFloor(event.target));
    }

    function leave(event: PointerEvent) {
      if (!event.relatedTarget) reset();
    }

    function scroll() {
      if (cursor) setActive(isFloor(document.elementFromPoint(cursor.x, cursor.y)));
    }

    wood.onload = drawFloor;
    wood.src = mapleUrl;
    drawFloor();
    const resize = new ResizeObserver(drawFloor);
    resize.observe(floor);
    motion.addEventListener("change", reset);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerout", leave);
    window.addEventListener("blur", reset);
    document.addEventListener("scroll", scroll, { capture: true, passive: true });
    document.addEventListener("visibilitychange", reset);
    return () => {
      reset();
      wood.onload = null;
      resize.disconnect();
      motion.removeEventListener("change", reset);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerout", leave);
      window.removeEventListener("blur", reset);
      document.removeEventListener("scroll", scroll, true);
      document.removeEventListener("visibilitychange", reset);
    };
  }, []);

  return (
    <div className="court-floor" aria-hidden="true">
      <canvas ref={baseRef} className="court-floor-base" />
      <canvas ref={reliefRef} className="court-floor-relief" />
    </div>
  );
}
