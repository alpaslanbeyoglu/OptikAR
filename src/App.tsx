import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Eye,
  Palette,
  Shield,
  Sliders,
} from 'lucide-react';
import { ControlPanel } from './components/ControlPanel';
import { OpticalViewport } from './components/OpticalViewport';
import { DEFAULT_LENS_CONFIG } from './data/opticalCatalog';
import type {
  ClinicalPreset,
  CompareReference,
  ControlTab,
  LensConfig,
  SourceMode,
  ViewportMode,
} from './types/optical';

const MOBILE_TABS: {
  id: ControlTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'design', label: 'Odak', icon: Eye },
  { id: 'rx', label: 'Diyoptri', icon: Sliders },
  { id: 'coating', label: 'Kaplama', icon: Shield },
  { id: 'tint', label: 'Renk', icon: Palette },
];

export default function App() {
  const [sourceMode, setSourceMode] = useState<SourceMode>('clinic');
  const [viewportMode, setViewportMode] = useState<ViewportMode>('ar_lens');
  const [activeTab, setActiveTab] = useState<ControlTab>('design');
  const [config, setConfig] = useState<LensConfig>(DEFAULT_LENS_CONFIG);
  const [compare, setCompare] = useState<CompareReference>({
    mode: 'naked',
    label: 'Çıplak Göz',
  });
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [showMap, setShowMap] = useState<boolean>(false);

  // Mobile collapsible bottom sheet state
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);

  // Live Camera state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [cameraLoading, setCameraLoading] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (requestedFacing: 'environment' | 'user' = facingMode) => {
      setCameraError(null);
      setCameraLoading(true);

      // Gently request iOS gyroscope permission if available (for natural glass reflex tilt)
      try {
        const doe = DeviceOrientationEvent as unknown as {
          requestPermission?: () => Promise<'granted' | 'denied'>;
        };
        if (typeof doe?.requestPermission === 'function') {
          await doe.requestPermission().catch(() => undefined);
        }
      } catch {
        // Non-iOS browsers do not require explicit permission
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraLoading(false);
        setCameraError('Bu tarayıcı canlı kamera erişimini desteklemiyor.');
        return;
      }

      stopCamera();

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch {
          // Fallback for desktop webcams that reject facingMode ideal constraint
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setFacingMode(requestedFacing);
        setCameraActive(true);
        setSourceMode('camera');
      } catch (err) {
        const message =
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Kamera izni reddedildi. Tarayıcı ayarlarından kamera erişimine izin verin veya test sahnelerini kullanın.'
            : 'Kameraya erişilemedi. Cihazda kamera bağlı olmayabilir; kalibrasyon test sahnelerini kullanabilirsiniz.';
        setCameraError(message);
        setCameraActive(false);
      } finally {
        setCameraLoading(false);
      }
    },
    [facingMode, stopCamera]
  );

  // Stop camera tracks cleanly on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleToggleCamera = () => {
    if (cameraActive && sourceMode === 'camera') {
      stopCamera();
      setSourceMode('clinic');
    } else {
      void startCamera(facingMode);
    }
  };

  const handleFlipCamera = () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    void startCamera(nextFacing);
  };

  const handleSelectSource = (mode: SourceMode) => {
    setCameraError(null);
    if (mode === 'camera') {
      if (!cameraActive) {
        void startCamera(facingMode);
      } else {
        setSourceMode('camera');
      }
    } else {
      setSourceMode(mode);
    }
  };

  const handleUpdateConfig = useCallback((patch: Partial<LensConfig>) => {
    setActivePresetId(null);
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetRx = () => {
    setActivePresetId(null);
    setConfig((prev) => ({
      ...prev,
      sph: 0,
      cyl: 0,
      axis: 90,
      add: 1.5,
    }));
  };

  const handleApplyPreset = (preset: ClinicalPreset) => {
    setActivePresetId(preset.id);
    setConfig(preset.activeConfig);
    setCompare(preset.compare);
    setViewportMode(preset.recommendedViewport);
    if (!cameraActive) {
      setSourceMode(preset.recommendedScene);
    }
  };

  const handleResetCompare = () => {
    setCompare({ mode: 'naked', label: 'Çıplak Göz' });
    setActivePresetId(null);
  };

  const handleMobileTabClick = (tab: ControlTab) => {
    if (mobileSheetOpen && activeTab === tab) {
      setMobileSheetOpen(false);
    } else {
      setActiveTab(tab);
      setMobileSheetOpen(true);
    }
  };

  return (
    <div className="h-[100dvh] w-full flex flex-col bg-[#080A0F] text-slate-100 overflow-hidden">
      {/* Hidden Live Video Element feeding WebGL optical texture */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="hidden"
      />

      {/* Top Navigation Bar — strict 3-zone contract */}
      <header className="h-[52px] shrink-0 px-4 lg:px-6 border-b border-white/8 bg-[#0A0D14] flex items-center justify-between gap-8 z-30">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#stage"
          onClick={(e) => {
            e.preventDefault();
            setMobileSheetOpen(false);
          }}
          className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          OptikAR
        </a>

        {/* Zone 2: 4 Concise Single-Line Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
          {MOBILE_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === item.id
                  ? 'text-white border-sky-400'
                  : 'border-transparent hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Single Primary Action CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleToggleCamera}
            disabled={cameraLoading}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
              cameraActive && sourceMode === 'camera'
                ? 'bg-[#192234] text-sky-300 border border-sky-400/40 hover:bg-[#202C42]'
                : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
            }`}
          >
            {cameraActive && sourceMode === 'camera' ? (
              <>
                <CameraOff className="w-3.5 h-3.5 shrink-0" />
                <span>Kamerayı Kapat</span>
              </>
            ) : (
              <>
                <Camera className="w-3.5 h-3.5 shrink-0" />
                <span>{cameraLoading ? 'Bağlanıyor...' : 'Canlı Kamera'}</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Responsive Workspace: Desktop Split Console / Mobile Full-Bleed AR + Bottom Sheet */}
      <main id="stage" className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Live AR Optical Viewport Stage */}
        <div className="flex-1 min-h-0 relative">
          <OpticalViewport
            sourceMode={sourceMode}
            onSelectSource={handleSelectSource}
            viewportMode={viewportMode}
            onSelectViewportMode={setViewportMode}
            activeConfig={config}
            compare={compare}
            onResetCompare={handleResetCompare}
            videoElement={videoRef.current}
            cameraActive={cameraActive}
            cameraLoading={cameraLoading}
            cameraError={cameraError}
            facingMode={facingMode}
            onToggleCamera={handleToggleCamera}
            onFlipCamera={handleFlipCamera}
            showMap={showMap}
            onToggleMap={() => setShowMap((v) => !v)}
          />
        </div>

        {/* Desktop Fixed Right Clinical Parameter Console */}
        <aside className="hidden lg:block w-[372px] shrink-0 h-full border-l border-white/8">
          <ControlPanel
            activeTab={activeTab}
            onSelectTab={setActiveTab}
            config={config}
            onUpdateConfig={handleUpdateConfig}
            onResetRx={handleResetRx}
            onApplyPreset={handleApplyPreset}
            activePresetId={activePresetId}
            sourceMode={sourceMode}
            onSelectSource={handleSelectSource}
          />
        </aside>

        {/* Mobile Collapsible Thumb-Zone Control Sheet */}
        <div className="lg:hidden shrink-0 bg-[#0D1118] border-t border-white/10 z-30">
          {/* Expandable Sheet Body */}
          {mobileSheetOpen && (
            <div className="h-[46vh] max-h-[420px] flex flex-col border-b border-white/8">
              <div className="flex items-center justify-between px-4 py-1.5 border-b border-white/6 shrink-0">
                <span className="text-xs font-medium text-slate-400">Optik Ayarlar</span>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Paneli kapat"
                  className="min-h-[34px] px-2.5 rounded-lg text-xs text-slate-300 hover:text-white flex items-center gap-1"
                >
                  <span>Gizle</span>
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                <ControlPanel
                  activeTab={activeTab}
                  onSelectTab={setActiveTab}
                  config={config}
                  onUpdateConfig={handleUpdateConfig}
                  onResetRx={handleResetRx}
                  onApplyPreset={handleApplyPreset}
                  activePresetId={activePresetId}
                  sourceMode={sourceMode}
                  onSelectSource={handleSelectSource}
                />
              </div>
            </div>
          )}

          {/* Compact Thumb-Zone Bottom Bar (<= 56px tall, respects 15% mobile sticky cap) */}
          <div className="grid grid-cols-5 h-[56px] items-center px-1.5 bg-[#0A0D14]">
            {MOBILE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = mobileSheetOpen && activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleMobileTabClick(tab.id)}
                  className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    isSelected ? 'text-sky-400 bg-sky-500/10' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] font-medium whitespace-nowrap">{tab.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileSheetOpen((v) => !v)}
              aria-label={mobileSheetOpen ? 'Ayarları gizle' : 'Ayarları aç'}
              className="min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-300 hover:text-white transition-colors"
            >
              {mobileSheetOpen ? (
                <ChevronDown className="w-4 h-4 text-sky-400" />
              ) : (
                <ChevronUp className="w-4 h-4 text-sky-400" />
              )}
              <span className="text-[10px] font-medium whitespace-nowrap">
                {mobileSheetOpen ? 'Gizle' : 'Ayarlar'}
              </span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
