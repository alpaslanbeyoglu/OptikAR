import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Crosshair,
  Download,
  Layers,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  SplitSquareHorizontal,
  Circle,
  X,
} from 'lucide-react';
import {
  CALIBRATION_SCENES,
  formatDiopter,
  getCoatingInfo,
  getDesignInfo,
  getTintInfo,
} from '../data/opticalCatalog';
import { OpticalWebGLRenderer } from '../optical/lensShader';
import type {
  CompareReference,
  LensConfig,
  SourceMode,
  ViewportMode,
} from '../types/optical';

interface OpticalViewportProps {
  sourceMode: SourceMode;
  onSelectSource: (mode: SourceMode) => void;
  viewportMode: ViewportMode;
  onSelectViewportMode: (mode: ViewportMode) => void;
  activeConfig: LensConfig;
  compare: CompareReference;
  onResetCompare: () => void;
  videoElement: HTMLVideoElement | null;
  cameraActive: boolean;
  cameraLoading: boolean;
  cameraError: string | null;
  facingMode: 'environment' | 'user';
  onToggleCamera: () => void;
  onFlipCamera: () => void;
  showMap: boolean;
  onToggleMap: () => void;
}

export const OpticalViewport: React.FC<OpticalViewportProps> = ({
  sourceMode,
  onSelectSource,
  viewportMode,
  onSelectViewportMode,
  activeConfig,
  compare,
  onResetCompare,
  videoElement,
  cameraActive,
  cameraLoading,
  cameraError,
  facingMode,
  onToggleCamera,
  onFlipCamera,
  showMap,
  onToggleMap,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<OpticalWebGLRenderer | null>(null);
  const loadedImagesRef = useRef<Record<string, HTMLImageElement>>({});
  const uploadedSceneRef = useRef<string | null>(null);
  const mediaDimsRef = useRef<{ width: number; height: number }>({ width: 1280, height: 720 });

  const [lensCenter, setLensCenter] = useState<[number, number]>([0.5, 0.52]);
  const [lensRadius, setLensRadius] = useState<number>(0.36);
  const [splitX, setSplitX] = useState<number>(0.5);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [snapshotFlash, setSnapshotFlash] = useState(false);

  const tiltTargetRef = useRef<[number, number]>([0, 0]);
  const tiltCurrentRef = useRef<[number, number]>([0, 0]);
  const draggingRef = useRef<'none' | 'lens' | 'split'>('none');
  const dragOffsetRef = useRef<[number, number]>([0, 0]);

  // Keep latest render props in a ref so the 60fps RAF loop never tears down
  const stateRef = useRef({
    sourceMode,
    viewportMode,
    lensCenter,
    lensRadius,
    splitX,
    showMap,
    facingMode,
    activeConfig,
    compare,
    videoElement,
    cameraActive,
  });

  stateRef.current = {
    sourceMode,
    viewportMode,
    lensCenter,
    lensRadius,
    splitX,
    showMap,
    facingMode,
    activeConfig,
    compare,
    videoElement,
    cameraActive,
  };

  // Preload calibration scene images once
  useEffect(() => {
    CALIBRATION_SCENES.forEach((scene) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = scene.imageUrl;
      img.onload = () => {
        loadedImagesRef.current[scene.id] = img;
        if (stateRef.current.sourceMode === scene.id) {
          uploadedSceneRef.current = null;
        }
      };
    });
  }, []);

  // Device orientation gyroscope listener for authentic handheld glass reflex
  useEffect(() => {
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      const gx = Math.max(-1, Math.min(1, e.gamma / 35));
      const gy = Math.max(-1, Math.min(1, (e.beta - 45) / 35));
      tiltTargetRef.current = [gx, gy];
    };

    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, []);

  // Initialize WebGL renderer and 60fps optical render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let renderer: OpticalWebGLRenderer;
    try {
      renderer = new OpticalWebGLRenderer(canvas);
      rendererRef.current = renderer;
      setWebglError(null);
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'WebGL başlatılamadı.');
      return;
    }

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    syncCanvasSize();
    const resizeObserver = new ResizeObserver(syncCanvasSize);
    resizeObserver.observe(container);

    let rafId = 0;

    const frame = () => {
      const s = stateRef.current;

      // Smoothly interpolate tilt for realistic glass specular gliding
      tiltCurrentRef.current[0] += (tiltTargetRef.current[0] - tiltCurrentRef.current[0]) * 0.1;
      tiltCurrentRef.current[1] += (tiltTargetRef.current[1] - tiltCurrentRef.current[1]) * 0.1;

      // Upload video frame or scene image
      if (s.sourceMode === 'camera' && s.cameraActive && s.videoElement) {
        if (s.videoElement.readyState >= 2 && s.videoElement.videoWidth > 0) {
          mediaDimsRef.current = renderer.uploadMedia(s.videoElement);
          uploadedSceneRef.current = 'camera';
        }
      } else {
        const sceneKey = s.sourceMode === 'camera' ? 'clinic' : s.sourceMode;
        const img = loadedImagesRef.current[sceneKey];
        if (img && img.complete && img.naturalWidth > 0 && uploadedSceneRef.current !== sceneKey) {
          mediaDimsRef.current = renderer.uploadMedia(img);
          uploadedSceneRef.current = sceneKey;
        }
      }

      renderer.render(
        canvas.width,
        canvas.height,
        mediaDimsRef.current.width,
        mediaDimsRef.current.height,
        {
          viewportMode: s.viewportMode,
          lensCenter: s.lensCenter,
          lensRadius: s.lensRadius,
          splitX: s.splitX,
          tilt: tiltCurrentRef.current,
          showMap: s.showMap,
          mirrorX: s.sourceMode === 'camera' && s.cameraActive && s.facingMode === 'user',
          activeConfig: s.activeConfig,
          compare: s.compare,
        }
      );

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Pointer interaction for dragging AR lens or split curtain + subtle reflection parallax
  const getNormCoords = useCallback((clientX: number, clientY: number): [number, number] => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return [0.5, 0.5];
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    // WebGL vUv.y is 0 at bottom, 1 at top
    const ny = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    return [nx, ny];
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const [nx, ny] = getNormCoords(e.clientX, e.clientY);

    if (viewportMode === 'split') {
      draggingRef.current = 'split';
      setSplitX(Math.max(0.06, Math.min(0.94, nx)));
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (viewportMode === 'ar_lens') {
      draggingRef.current = 'lens';
      dragOffsetRef.current = [nx - lensCenter[0], ny - lensCenter[1]];
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const [nx, ny] = getNormCoords(e.clientX, e.clientY);
    // Drive smooth specular reflex shift from pointer position on desktop
    tiltTargetRef.current = [(nx - 0.5) * 1.15, (ny - 0.5) * 1.15];

    if (draggingRef.current === 'split') {
      setSplitX(Math.max(0.06, Math.min(0.94, nx)));
    } else if (draggingRef.current === 'lens') {
      const nextX = Math.max(0.14, Math.min(0.86, nx - dragOffsetRef.current[0]));
      const nextY = Math.max(0.16, Math.min(0.84, ny - dragOffsetRef.current[1]));
      setLensCenter([nextX, nextY]);
    }
  };

  const handlePointerUp = () => {
    draggingRef.current = 'none';
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (viewportMode !== 'ar_lens') return;
    const delta = e.deltaY > 0 ? -0.025 : 0.025;
    setLensRadius((prev) => Math.max(0.22, Math.min(0.47, prev + delta)));
  };

  const handleSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `optikar-${activeConfig.design}-${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
      setSnapshotFlash(true);
      window.setTimeout(() => setSnapshotFlash(false), 220);
    } catch {
      // Ignore snapshot security errors if any
    }
  };

  const designInfo = getDesignInfo(activeConfig.design);
  const coatingInfo = getCoatingInfo(activeConfig.coating);
  const tintInfo = getTintInfo(activeConfig.tint);

  const isOffCenter =
    Math.abs(lensCenter[0] - 0.5) > 0.04 || Math.abs(lensCenter[1] - 0.52) > 0.04;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      className={`relative w-full h-full overflow-hidden bg-[#06080C] select-none touch-none ${
        viewportMode === 'split'
          ? 'cursor-ew-resize'
          : viewportMode === 'ar_lens'
            ? 'cursor-grab active:cursor-grabbing'
            : 'cursor-crosshair'
      }`}
    >
      {/* Full-Bleed Real-Time Optical WebGL Canvas */}
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Snapshot subtle shutter flash */}
      {snapshotFlash && (
        <div className="pointer-events-none absolute inset-0 bg-white/35 transition-opacity duration-200" />
      )}

      {/* WebGL Error State */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#080A0F]/95 p-6 text-center">
          <div className="max-w-sm space-y-2">
            <p className="text-sm font-semibold text-slate-100">Optik Motor Başlatılamadı</p>
            <p className="text-xs text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {/* Split-Screen Interactive Optical Divider & Labels */}
      {viewportMode === 'split' && (
        <>
          <div
            className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-white/80 shadow-[0_0_12px_rgba(0,0,0,0.7)]"
            style={{ left: `${splitX * 100}%` }}
          >
            <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#0C1018]/90 border border-white/30 backdrop-blur-md flex items-center justify-center shadow-lg">
              <SplitSquareHorizontal className="w-4 h-4 text-sky-400" />
            </div>
          </div>

          {/* Left Reference Label */}
          <div className="absolute top-16 left-4 z-10 flex items-center gap-2 bg-black/65 backdrop-blur-md border border-white/10 rounded-lg px-2.5 py-1.5">
            <span className="text-xs font-medium text-slate-200 whitespace-nowrap">
              {compare.label}
            </span>
            {compare.mode === 'custom' && (
              <button
                type="button"
                onClick={onResetCompare}
                title="Çıplak göz referansına dön"
                className="text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Right Active Lens Label */}
          <div className="pointer-events-none absolute top-16 right-4 z-10 bg-black/65 backdrop-blur-md border border-sky-400/30 rounded-lg px-2.5 py-1.5">
            <span className="text-xs font-medium text-sky-300 whitespace-nowrap">
              {designInfo.shortName} · {coatingInfo.shortName}
            </span>
          </div>
        </>
      )}

      {/* Top Scrim & Compact Optical Stage Toolbar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/75 via-black/30 to-transparent z-10" />

      <div className="absolute inset-x-3 top-3 z-20 flex items-center justify-between gap-2 flex-wrap">
        {/* Left: Viewport Mode Segmented Switcher */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B0F17]/80 backdrop-blur-md border border-white/10">
          <button
            type="button"
            onClick={() => onSelectViewportMode('ar_lens')}
            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              viewportMode === 'ar_lens'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                : 'text-slate-300 hover:text-white border border-transparent'
            }`}
          >
            <Circle className="w-3.5 h-3.5" />
            <span>AR Mercek</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectViewportMode('split')}
            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              viewportMode === 'split'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                : 'text-slate-300 hover:text-white border border-transparent'
            }`}
          >
            <SplitSquareHorizontal className="w-3.5 h-3.5" />
            <span>Karşılaştır</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectViewportMode('full')}
            className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              viewportMode === 'full'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                : 'text-slate-300 hover:text-white border border-transparent'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Tam Ekran</span>
          </button>
        </div>

        {/* Right: Quick Optical Utility Actions */}
        <div className="flex items-center gap-1.5">
          {/* Scene Switcher (visible on sm+ or compact on mobile) */}
          <div className="hidden sm:flex items-center gap-1 p-1 rounded-xl bg-[#0B0F17]/80 backdrop-blur-md border border-white/10">
            {CALIBRATION_SCENES.map((scene) => (
              <button
                key={scene.id}
                type="button"
                onClick={() => onSelectSource(scene.id)}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sourceMode === scene.id
                    ? 'bg-white/12 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {scene.shortName}
              </button>
            ))}
          </div>

          {/* Optical Power / Astigmatism Contour Map Toggle */}
          <button
            type="button"
            onClick={onToggleMap}
            title="Optik güç ve astigmatizma haritası"
            className={`min-h-[42px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 backdrop-blur-md border transition-colors whitespace-nowrap shrink-0 ${
              showMap
                ? 'bg-sky-500/25 border-sky-400/40 text-sky-200'
                : 'bg-[#0B0F17]/80 border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Optik Harita</span>
          </button>

          {/* Flip Camera when live */}
          {sourceMode === 'camera' && cameraActive && (
            <button
              type="button"
              onClick={onFlipCamera}
              title="Ön / Arka Kamera Değiştir"
              className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0B0F17]/80 backdrop-blur-md border border-white/10 text-slate-200 hover:text-white flex items-center justify-center transition-colors shrink-0"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          )}

          {/* Snapshot Download */}
          <button
            type="button"
            onClick={handleSnapshot}
            title="Görüntüyü kaydet"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0B0F17]/80 backdrop-blur-md border border-white/10 text-slate-200 hover:text-white flex items-center justify-center transition-colors shrink-0"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Camera Error Notice (Non-blocking, graceful fallback) */}
      {cameraError && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 max-w-md w-[calc(100%-24px)] bg-[#141824]/95 border border-amber-500/35 rounded-xl px-4 py-3 shadow-xl backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CameraOff className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="text-xs text-slate-200 leading-snug">{cameraError}</p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSource('clinic')}
            className="text-xs font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0"
          >
            Test Sahnesi
          </button>
        </div>
      )}

      {/* AR Lens Floating Size & Recenter Controls (bottom-right of canvas) */}
      {viewportMode === 'ar_lens' && (
        <div className="absolute right-3 bottom-14 lg:bottom-4 z-20 flex items-center gap-1.5">
          {isOffCenter && (
            <button
              type="button"
              onClick={() => setLensCenter([0.5, 0.52])}
              title="Merceği ortala"
              className="min-h-[38px] px-2.5 rounded-xl bg-[#0B0F17]/80 backdrop-blur-md border border-white/10 text-xs font-medium text-slate-200 hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <Crosshair className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Ortala</span>
            </button>
          )}
          <div className="flex items-center gap-0.5 p-1 rounded-xl bg-[#0B0F17]/80 backdrop-blur-md border border-white/10">
            <button
              type="button"
              onClick={() => setLensRadius((r) => Math.max(0.22, r - 0.04))}
              title="Merceği küçült"
              className="w-8 h-8 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLensRadius((r) => Math.min(0.47, r + 0.04))}
              title="Merceği büyüt"
              className="w-8 h-8 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Scrim & Unboxed Clinical Optical Prescription Readout */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/80 via-black/40 to-transparent z-10" />

      <div className="absolute left-3 right-3 bottom-3 z-20 flex items-end justify-between gap-4 pointer-events-none">
        <div className="space-y-1 max-w-[78%]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-200 font-mono-num">
            <span className="font-sans font-semibold text-white">{designInfo.shortName}</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span>SPH {formatDiopter(activeConfig.sph)}</span>
            {Math.abs(activeConfig.cyl) > 0.01 && (
              <>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span>
                  CYL {formatDiopter(activeConfig.cyl)} × {activeConfig.axis}°
                </span>
              </>
            )}
            {designInfo.usesAdd && (
              <>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-sky-300">ADD +{activeConfig.add.toFixed(2)}</span>
              </>
            )}
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span>n {activeConfig.index.toFixed(2)}</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300">
            <span>{coatingInfo.name}</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span>Işık {coatingInfo.transmission}</span>
            {activeConfig.tint !== 'clear' && activeConfig.tintDensity > 0 && (
              <>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span>
                  {tintInfo.name} %{activeConfig.tintDensity}
                  {activeConfig.gradientTint ? ' Degrade' : ''}
                </span>
              </>
            )}
            {activeConfig.photochromic && (
              <>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span>Fotokromik UV %{activeConfig.uvLevel}</span>
              </>
            )}
            {activeConfig.polarized && (
              <>
                <span className="text-slate-500" aria-hidden="true">·</span>
                <span className="text-sky-300">Polarize</span>
              </>
            )}
          </div>
        </div>

        {/* Mobile Quick Camera Trigger on Canvas if Camera not active */}
        {!cameraActive && (
          <button
            type="button"
            onClick={onToggleCamera}
            disabled={cameraLoading}
            className="pointer-events-auto sm:hidden min-h-[42px] px-3.5 rounded-xl bg-sky-500 text-slate-950 font-semibold text-xs flex items-center gap-1.5 shadow-lg active:scale-[0.98] transition-transform whitespace-nowrap shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>{cameraLoading ? 'Açılıyor...' : 'Kamera'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
