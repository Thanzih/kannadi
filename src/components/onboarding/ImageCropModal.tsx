import { useState, useRef, useEffect, useCallback, useId } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { ZoomIn, ZoomOut, RotateCcw, Check, X, Crop } from "lucide-react";

interface ImageCropModalProps {
  imageSrc: string | null;
  isOpen: boolean;
  onClose: () => void;
  onCropComplete: (croppedBlob: Blob, previewUrl: string) => void;
}

interface Point {
  x: number;
  y: number;
}

const MAX_ZOOM_MULTIPLIER = 4;

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

function getDistance(a: Point, b: Point) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function getMidpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function ImageCropModal({
  imageSrc,
  isOpen,
  onClose,
  onCropComplete,
}: ImageCropModalProps) {
  const titleId = useId();
  const prefersReducedMotion = useReducedMotion();

  const [zoom, setZoom] = useState<number>(1);
  const [minZoom, setMinZoom] = useState<number>(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [isInteracting, setIsInteracting] = useState<boolean>(false);
  const [naturalDimensions, setNaturalDimensions] = useState<{
    width: number;
    height: number;
  }>({
    width: 0,
    height: 0,
  });
  const [cropSize, setCropSize] = useState<number>(280);

  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Refs for synchronous gesture tracking without stale closures
  const zoomRef = useRef<number>(1);
  const minZoomRef = useRef<number>(1);
  const panRef = useRef<Point>({ x: 0, y: 0 });
  const naturalRef = useRef<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const cropSizeRef = useRef<number>(280);

  const activePointersRef = useRef<Map<number, Point>>(new Map());
  const dragStartRef = useRef<{ pointer: Point; pan: Point; moved: boolean }>({
    pointer: { x: 0, y: 0 },
    pan: { x: 0, y: 0 },
    moved: false,
  });
  const pinchStartRef = useRef<{
    distance: number;
    zoom: number;
    pan: Point;
    midpoint: Point;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; point: Point } | null>(null);

  const maxZoom = minZoom * MAX_ZOOM_MULTIPLIER;
  const zoomMultiplier = minZoom > 0 ? zoom / minZoom : 1;

  const clampPan = useCallback((nextPan: Point, targetZoom: number): Point => {
    const { width: nw, height: nh } = naturalRef.current;
    const box = cropSizeRef.current;
    if (!nw || !nh) return { x: 0, y: 0 };

    const maxX = Math.max(0, (nw * targetZoom - box) / 2);
    const maxY = Math.max(0, (nh * targetZoom - box) / 2);

    return {
      x: clamp(nextPan.x, -maxX, maxX),
      y: clamp(nextPan.y, -maxY, maxY),
    };
  }, []);

  const commitTransform = useCallback(
    (nextZoom: number, nextPan: Point) => {
      const boundedZoom = clamp(
        nextZoom,
        minZoomRef.current,
        minZoomRef.current * MAX_ZOOM_MULTIPLIER,
      );
      const boundedPan = clampPan(nextPan, boundedZoom);

      zoomRef.current = boundedZoom;
      panRef.current = boundedPan;
      setZoom(boundedZoom);
      setPan(boundedPan);
    },
    [clampPan],
  );

  const zoomAtPoint = useCallback(
    (nextZoom: number, focalPoint: Point = { x: 0, y: 0 }) => {
      const oldZoom = zoomRef.current;
      const boundedZoom = clamp(
        nextZoom,
        minZoomRef.current,
        minZoomRef.current * MAX_ZOOM_MULTIPLIER,
      );
      if (oldZoom <= 0) return;

      const ratio = boundedZoom / oldZoom;
      const nextPan = {
        x: focalPoint.x - (focalPoint.x - panRef.current.x) * ratio,
        y: focalPoint.y - (focalPoint.y - panRef.current.y) * ratio,
      };
      commitTransform(boundedZoom, nextPan);
    },
    [commitTransform],
  );

  const resetView = useCallback(() => {
    commitTransform(minZoomRef.current, { x: 0, y: 0 });
  }, [commitTransform]);

  // Compute responsive 1:1 square crop box size and load image
  useEffect(() => {
    if (!isOpen || !imageSrc) return;

    let cancelled = false;
    const img = new Image();
    img.src = imageSrc;
    img.onload = () => {
      if (cancelled) return;
      const nw = img.naturalWidth || 600;
      const nh = img.naturalHeight || 600;
      naturalRef.current = { width: nw, height: nh };
      setNaturalDimensions({ width: nw, height: nh });

      const boxSize = Math.max(
        200,
        Math.min(window.innerWidth - 64, window.innerHeight - 280, 320),
      );
      cropSizeRef.current = boxSize;
      setCropSize(boxSize);

      const initialScale = Math.max(boxSize / nw, boxSize / nh);
      minZoomRef.current = initialScale;
      zoomRef.current = initialScale;
      panRef.current = { x: 0, y: 0 };

      setMinZoom(initialScale);
      setZoom(initialScale);
      setPan({ x: 0, y: 0 });
    };

    return () => {
      cancelled = true;
    };
  }, [isOpen, imageSrc]);

  // Recalculate crop box if viewport resizes while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const handleResize = () => {
      const { width: nw, height: nh } = naturalRef.current;
      if (!nw || !nh) return;
      const boxSize = Math.max(
        200,
        Math.min(window.innerWidth - 64, window.innerHeight - 280, 320),
      );
      const prevMin = minZoomRef.current;
      const newMin = Math.max(boxSize / nw, boxSize / nh);
      const scaleRatio = prevMin > 0 ? newMin / prevMin : 1;

      cropSizeRef.current = boxSize;
      minZoomRef.current = newMin;
      setCropSize(boxSize);
      setMinZoom(newMin);

      commitTransform(zoomRef.current * scaleRatio, {
        x: panRef.current.x * scaleRatio,
        y: panRef.current.y * scaleRatio,
      });
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isOpen, commitTransform]);

  // Native non-passive wheel listener for smooth focal-point zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!isOpen || !el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const focalPoint = {
        x: e.clientX - rect.left - rect.width / 2,
        y: e.clientY - rect.top - rect.height / 2,
      };
      // Smooth exponential zoom for both mouse wheels and trackpads
      const sensitivity = e.ctrlKey ? 0.01 : 0.0025;
      const factor = Math.exp(-e.deltaY * sensitivity);
      zoomAtPoint(zoomRef.current * factor, focalPoint);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [isOpen, zoomAtPoint]);

  // Escape key to close modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const getLocalPoint = (clientX: number, clientY: number): Point => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: clientX - rect.left - rect.width / 2,
      y: clientY - rect.top - rect.height / 2,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const point = { x: e.clientX, y: e.clientY };
    activePointersRef.current.set(e.pointerId, point);
    setIsInteracting(true);

    const pointers = Array.from(activePointersRef.current.values());
    if (pointers.length === 1) {
      pinchStartRef.current = null;
      dragStartRef.current = {
        pointer: point,
        pan: { ...panRef.current },
        moved: false,
      };
    } else if (pointers.length === 2) {
      const midScreen = getMidpoint(pointers[0], pointers[1]);
      pinchStartRef.current = {
        distance: Math.max(1, getDistance(pointers[0], pointers[1])),
        zoom: zoomRef.current,
        pan: { ...panRef.current },
        midpoint: getLocalPoint(midScreen.x, midScreen.y),
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    const point = { x: e.clientX, y: e.clientY };
    activePointersRef.current.set(e.pointerId, point);

    const pointers = Array.from(activePointersRef.current.values());

    if (pointers.length === 2 && pinchStartRef.current) {
      const dist = Math.max(1, getDistance(pointers[0], pointers[1]));
      const midScreen = getMidpoint(pointers[0], pointers[1]);
      const midLocal = getLocalPoint(midScreen.x, midScreen.y);

      const {
        distance: startDist,
        zoom: startZoom,
        pan: startPan,
        midpoint: startMid,
      } = pinchStartRef.current;

      const nextZoom = clamp(
        startZoom * (dist / startDist),
        minZoomRef.current,
        minZoomRef.current * MAX_ZOOM_MULTIPLIER,
      );
      const ratio = nextZoom / startZoom;

      const nextPan = {
        x: midLocal.x - (startMid.x - startPan.x) * ratio,
        y: midLocal.y - (startMid.y - startPan.y) * ratio,
      };

      commitTransform(nextZoom, nextPan);
      return;
    }

    if (pointers.length === 1) {
      const dx = point.x - dragStartRef.current.pointer.x;
      const dy = point.y - dragStartRef.current.pointer.y;
      if (Math.hypot(dx, dy) > 4) {
        dragStartRef.current.moved = true;
      }

      commitTransform(zoomRef.current, {
        x: dragStartRef.current.pan.x + dx,
        y: dragStartRef.current.pan.y + dy,
      });
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    const endPoint = activePointersRef.current.get(e.pointerId)!;
    activePointersRef.current.delete(e.pointerId);

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture was already released
    }

    const remaining = Array.from(activePointersRef.current.values());
    if (remaining.length === 1) {
      // Seamless handoff from 2-finger pinch to 1-finger pan
      pinchStartRef.current = null;
      dragStartRef.current = {
        pointer: remaining[0],
        pan: { ...panRef.current },
        moved: true,
      };
      return;
    }

    pinchStartRef.current = null;
    setIsInteracting(false);

    // Double-tap / double-click zoom toggle when user didn't drag
    if (remaining.length === 0 && !dragStartRef.current.moved) {
      const now = Date.now();
      const prevTap = lastTapRef.current;
      if (
        prevTap &&
        now - prevTap.time < 300 &&
        getDistance(prevTap.point, endPoint) < 28
      ) {
        lastTapRef.current = null;
        if (zoomRef.current > minZoomRef.current * 1.15) {
          resetView();
        } else {
          const focal = getLocalPoint(endPoint.x, endPoint.y);
          zoomAtPoint(minZoomRef.current * 2, focal);
        }
      } else {
        lastTapRef.current = { time: now, point: endPoint };
      }
    }
  };

  const handleViewportKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 24 : 10;
    switch (e.key) {
      case "ArrowLeft":
        e.preventDefault();
        commitTransform(zoomRef.current, {
          x: panRef.current.x - step,
          y: panRef.current.y,
        });
        break;
      case "ArrowRight":
        e.preventDefault();
        commitTransform(zoomRef.current, {
          x: panRef.current.x + step,
          y: panRef.current.y,
        });
        break;
      case "ArrowUp":
        e.preventDefault();
        commitTransform(zoomRef.current, {
          x: panRef.current.x,
          y: panRef.current.y - step,
        });
        break;
      case "ArrowDown":
        e.preventDefault();
        commitTransform(zoomRef.current, {
          x: panRef.current.x,
          y: panRef.current.y + step,
        });
        break;
      case "+":
      case "=":
        e.preventDefault();
        zoomAtPoint(zoomRef.current * 1.15);
        break;
      case "-":
      case "_":
        e.preventDefault();
        zoomAtPoint(zoomRef.current / 1.15);
        break;
      case "0":
        e.preventDefault();
        resetView();
        break;
    }
  };

  const handleApplyCrop = useCallback(() => {
    if (!imageSrc || !naturalRef.current.width) return;

    const canvas = document.createElement("canvas");
    const outputSize = 1000;
    canvas.width = outputSize;
    canvas.height = outputSize;

    const ctx = canvas.getContext("2d");
    const img = imgRef.current;
    if (!ctx || !img) return;

    const currentZoom = zoomRef.current;
    const currentPan = panRef.current;
    const box = cropSizeRef.current;
    const { width: nw, height: nh } = naturalRef.current;

    const displayedWidth = nw * currentZoom;
    const displayedHeight = nh * currentZoom;

    const displayedCropLeft = (displayedWidth - box) / 2 - currentPan.x;
    const displayedCropTop = (displayedHeight - box) / 2 - currentPan.y;

    const srcX = clamp(displayedCropLeft / currentZoom, 0, nw);
    const srcY = clamp(displayedCropTop / currentZoom, 0, nh);
    const srcW = Math.min(nw - srcX, box / currentZoom);
    const srcH = Math.min(nh - srcY, box / currentZoom);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outputSize, outputSize);

    canvas.toBlob(
      (blob) => {
        if (blob) {
          const previewUrl = URL.createObjectURL(blob);
          onCropComplete(blob, previewUrl);
          onClose();
        }
      },
      "image/jpeg",
      0.92,
    );
  }, [imageSrc, onCropComplete, onClose]);

  if (!isOpen || !imageSrc) return null;

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto overscroll-contain"
      >
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.18 }}
          className="relative w-full max-w-md my-auto bg-white border border-slate-200 rounded-[28px] p-5 sm:p-6 shadow-2xl flex flex-col space-y-4 select-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-brand-50 border border-brand-200 text-brand flex items-center justify-center">
                <Crop className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h3
                  id={titleId}
                  className="font-bold text-slate-900 text-sm sm:text-base"
                >
                  Adjust Photo Crop
                </h3>
                <p className="text-[11px] text-slate-400">
                  Drag to pan &bull; Pinch, scroll, or double-tap to zoom
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close crop dialog"
              className="p-2 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Interactive Crop Viewport */}
          <div
            ref={containerRef}
            tabIndex={0}
            aria-label="Image crop area. Drag to pan, pinch or scroll to zoom, double-tap to toggle zoom, or use arrow keys to nudge."
            onKeyDown={handleViewportKeyDown}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            className="relative w-full h-[340px] sm:h-[380px] bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing touch-none focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2"
          >
            {/* The Image (no CSS transform transition so panning/pinching is 1:1 responsive) */}
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Crop preview"
              draggable={false}
              style={{
                width: naturalDimensions.width * zoom,
                height: naturalDimensions.height * zoom,
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0)`,
                maxWidth: "none",
                willChange: "transform",
              }}
              className="pointer-events-none select-none"
            />

            {/* Dark Mask Overlay with 1:1 Square Cutout */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div
                style={{
                  width: cropSize,
                  height: cropSize,
                  boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.65)",
                }}
                className="relative border-2 border-white/90 rounded-2xl overflow-hidden shadow-2xl"
              >
                {/* Rule-of-thirds 3x3 grid (brighter while interacting) */}
                <div
                  className={`absolute inset-0 grid grid-cols-3 grid-rows-3 transition-opacity duration-150 ${
                    isInteracting ? "opacity-55" : "opacity-25"
                  }`}
                >
                  <div className="border-r border-b border-white" />
                  <div className="border-r border-b border-white" />
                  <div className="border-b border-white" />
                  <div className="border-r border-b border-white" />
                  <div className="border-r border-b border-white" />
                  <div className="border-b border-white" />
                  <div className="border-r border-white" />
                  <div className="border-r border-white" />
                  <div />
                </div>

                {/* Zoom Badge */}
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/60 text-white font-mono text-[10px] font-bold backdrop-blur-xs">
                  {zoomMultiplier.toFixed(1)}x
                </div>
              </div>
            </div>
          </div>

          {/* Zoom Slider Controls */}
          <div className="space-y-1.5 px-1">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span className="flex items-center space-x-1.5">
                <span className="text-[11px] font-semibold text-slate-600">
                  Zoom
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  {zoomMultiplier.toFixed(1)}x
                </span>
              </span>
              <button
                type="button"
                onClick={resetView}
                className="text-[11px] text-brand hover:underline flex items-center space-x-1 cursor-pointer font-bold focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2 rounded"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            <div className="flex items-center space-x-3">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => zoomAtPoint(zoomRef.current / 1.15)}
                disabled={zoom <= minZoom + 0.0001}
                className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>

              <input
                type="range"
                aria-label="Zoom level"
                min={minZoom}
                max={maxZoom}
                step={(maxZoom - minZoom) / 100 || 0.01}
                value={zoom}
                onChange={(e) => zoomAtPoint(Number(e.target.value))}
                className="flex-1 accent-brand h-1.5 bg-slate-200 rounded-lg cursor-pointer"
              />

              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => zoomAtPoint(zoomRef.current * 1.15)}
                disabled={zoom >= maxZoom - 0.0001}
                className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer focus-visible:outline-2 focus-visible:outline-slate-400 focus-visible:outline-offset-2"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleApplyCrop}
              className="min-h-11 py-2.5 px-4 rounded-xl bg-linear-to-r from-brand-start via-brand-mid to-brand-end hover:opacity-95 text-white font-bold text-xs transition shadow-md shadow-brand-500/20 flex items-center justify-center space-x-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Apply Crop</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
