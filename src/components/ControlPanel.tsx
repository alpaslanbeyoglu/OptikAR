import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  CALIBRATION_SCENES,
  CLINICAL_PRESETS,
  COATINGS,
  formatDiopter,
  getDesignInfo,
  getIndexInfo,
  LENS_DESIGNS,
  LENS_INDICES,
  TINT_COLORS,
} from '../data/opticalCatalog';
import type {
  ClinicalPreset,
  ControlTab,
  LensConfig,
  SourceMode,
} from '../types/optical';

interface ControlPanelProps {
  activeTab: ControlTab;
  onSelectTab: (tab: ControlTab) => void;
  config: LensConfig;
  onUpdateConfig: (patch: Partial<LensConfig>) => void;
  onResetRx: () => void;
  onApplyPreset: (preset: ClinicalPreset) => void;
  activePresetId: string | null;
  sourceMode: SourceMode;
  onSelectSource: (mode: SourceMode) => void;
}

const TABS: { id: ControlTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'design', label: 'Odak', icon: Eye },
  { id: 'rx', label: 'Diyoptri', icon: Sliders },
  { id: 'coating', label: 'Kaplama', icon: Shield },
  { id: 'tint', label: 'Renk', icon: Palette },
];

function getFilterCategory(density: number): string {
  if (density < 18) return 'Kat. 0 (Şeffaf)';
  if (density < 45) return 'Kat. 1 (Hafif)';
  if (density < 72) return 'Kat. 2 (Orta Güneş)';
  return 'Kat. 3 (Yoğun Güneş)';
}

export const ControlPanel: React.FC<ControlPanelProps> = ({
  activeTab,
  onSelectTab,
  config,
  onUpdateConfig,
  onResetRx,
  onApplyPreset,
  activePresetId,
  sourceMode,
  onSelectSource,
}) => {
  const designInfo = getDesignInfo(config.design);
  const indexInfo = getIndexInfo(config.index);

  const [uvAnimating, setUvAnimating] = useState(false);
  const uvAnimRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (uvAnimRef.current) cancelAnimationFrame(uvAnimRef.current);
    };
  }, []);

  // Smooth real-time Transitions photochromic UV darkening/clearing demo
  const handleToggleUvDemo = () => {
    if (uvAnimRef.current) {
      cancelAnimationFrame(uvAnimRef.current);
      uvAnimRef.current = null;
    }

    const startUv = config.uvLevel;
    const targetUv = startUv > 50 ? 0 : 100;
    const startTime = performance.now();
    const duration = 1800;

    onUpdateConfig({ photochromic: true });
    setUvAnimating(true);

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      // Smooth cubic ease-in-out
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const val = Math.round(startUv + (targetUv - startUv) * eased);
      onUpdateConfig({ photochromic: true, uvLevel: val });
      if (t < 1) {
        uvAnimRef.current = requestAnimationFrame(tick);
      } else {
        setUvAnimating(false);
        uvAnimRef.current = null;
      }
    };

    uvAnimRef.current = requestAnimationFrame(tick);
  };

  const stepValue = (
    field: 'sph' | 'cyl' | 'add',
    delta: number,
    min: number,
    max: number
  ) => {
    const next = Math.round((config[field] + delta) * 4) / 4;
    const clamped = Math.max(min, Math.min(max, next));
    onUpdateConfig({ [field]: clamped });
  };

  return (
    <div className="flex flex-col h-full bg-[#0D1118] text-slate-100">
      {/* 4-Tab Segmented Clinical Navigation */}
      <div className="px-4 pt-3 pb-2 border-b border-white/8 shrink-0">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#080A0F] border border-white/6">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`min-h-[40px] rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#171E2C] text-sky-300 border border-sky-400/25'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Tab Content */}
      <div className="flex-1 overflow-y-auto optical-scroll px-4 py-4 space-y-5">
        {/* TAB 1: ODAK & CAM TASARIMI */}
        {activeTab === 'design' && (
          <>
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-300">Cam Tasarımı ve Odak Modu</h2>
                <span className="text-[11px] text-slate-500">7 optik profil</span>
              </div>

              <div className="space-y-1.5">
                {LENS_DESIGNS.map((item) => {
                  const selected = config.design === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateConfig({ design: item.id })}
                      className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors ${
                        selected
                          ? 'bg-sky-500/12 border-sky-400/45 text-white'
                          : 'bg-[#111622] border-white/7 text-slate-200 hover:border-white/15 hover:bg-[#151C2A]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{item.name}</span>
                        <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
                          {item.usesAdd ? `ADD +${config.add.toFixed(2)}` : 'Tek Odak'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400 leading-relaxed">{item.summary}</p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Quick Clinical A/B Comparison Presets */}
            <section className="pt-4 border-t border-white/8 space-y-2.5">
              <div>
                <h2 className="text-xs font-semibold text-slate-300">Hızlı Klinik Karşılaştırmalar</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Danışan sunumu için tek dokunuşla A/B cam karşılaştırması
                </p>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {CLINICAL_PRESETS.map((preset) => {
                  const isActive = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-sky-500/12 border-sky-400/40'
                          : 'bg-[#101520] border-white/7 hover:border-white/15'
                      }`}
                    >
                      <div className="text-xs font-semibold text-slate-100">{preset.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{preset.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Mobile Scene Selector (for narrow screens where top scene bar hides) */}
            <section className="sm:hidden pt-4 border-t border-white/8 space-y-2">
              <h2 className="text-xs font-semibold text-slate-300">Kalibrasyon Test Sahnesi</h2>
              <div className="grid grid-cols-3 gap-1.5">
                {CALIBRATION_SCENES.map((scene) => (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => onSelectSource(scene.id)}
                    className={`min-h-[42px] px-2 rounded-xl text-xs font-medium border transition-colors ${
                      sourceMode === scene.id
                        ? 'bg-sky-500/15 border-sky-400/40 text-sky-200'
                        : 'bg-[#111622] border-white/8 text-slate-300'
                    }`}
                  >
                    {scene.shortName}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {/* TAB 2: DİYOPTRİ & REÇETE */}
        {activeTab === 'rx' && (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xs font-semibold text-slate-300">Reçete Değerleri</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">0.25 D klinik adımlarla hassas ayar</p>
              </div>
              <button
                type="button"
                onClick={onResetRx}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-[#131926] border border-white/8 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Plano (0.00)</span>
              </button>
            </div>

            {/* SPH Control */}
            <div className="p-3.5 rounded-xl bg-[#111622] border border-white/7 space-y-2.5">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-xs font-medium text-slate-300">Sferik (SPH)</span>
                  <span className="ml-2 text-[11px] text-slate-500">
                    {config.sph < 0 ? 'Miyopi' : config.sph > 0 ? 'Hipermetropi' : 'Plano'}
                  </span>
                </div>
                <div className="font-mono-num text-xl font-semibold text-white">
                  {formatDiopter(config.sph)}
                  <span className="text-xs text-slate-400 ml-1">D</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepValue('sph', -0.25, -10, 8)}
                  aria-label="Sferik azalt"
                  className="w-11 h-11 rounded-lg bg-[#0A0D14] border border-white/10 hover:border-white/25 text-slate-200 flex items-center justify-center shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={-10}
                  max={8}
                  step={0.25}
                  value={config.sph}
                  onChange={(e) => onUpdateConfig({ sph: parseFloat(e.target.value) })}
                  className="optical-slider flex-1"
                />
                <button
                  type="button"
                  onClick={() => stepValue('sph', 0.25, -10, 8)}
                  aria-label="Sferik artır"
                  className="w-11 h-11 rounded-lg bg-[#0A0D14] border border-white/10 hover:border-white/25 text-slate-200 flex items-center justify-center shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* CYL & AXIS Control */}
            <div className="p-3.5 rounded-xl bg-[#111622] border border-white/7 space-y-3.5">
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-slate-300">Silindirik (CYL · Astigmat)</span>
                  <div className="font-mono-num text-xl font-semibold text-white">
                    {formatDiopter(config.cyl)}
                    <span className="text-xs text-slate-400 ml-1">D</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stepValue('cyl', -0.25, -4, 0)}
                    aria-label="Silindirik azalt"
                    className="w-11 h-11 rounded-lg bg-[#0A0D14] border border-white/10 hover:border-white/25 text-slate-200 flex items-center justify-center shrink-0"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="range"
                    min={-4}
                    max={0}
                    step={0.25}
                    value={config.cyl}
                    onChange={(e) => onUpdateConfig({ cyl: parseFloat(e.target.value) })}
                    className="optical-slider flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => stepValue('cyl', 0.25, -4, 0)}
                    aria-label="Silindirik artır"
                    className="w-11 h-11 rounded-lg bg-[#0A0D14] border border-white/10 hover:border-white/25 text-slate-200 flex items-center justify-center shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-white/6 space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-slate-300">Aks (AXIS)</span>
                  <div className="font-mono-num text-base font-semibold text-slate-100">
                    {config.axis}°
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={180}
                  step={5}
                  value={config.axis}
                  onChange={(e) => onUpdateConfig({ axis: parseInt(e.target.value, 10) })}
                  className="optical-slider"
                />
              </div>
            </div>

            {/* ADD (Addition) Control */}
            <div
              className={`p-3.5 rounded-xl border space-y-2.5 transition-opacity ${
                designInfo.usesAdd
                  ? 'bg-[#111622] border-sky-400/25'
                  : 'bg-[#0F131D] border-white/6 opacity-65'
              }`}
            >
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-xs font-medium text-slate-300">Adisyon (ADD · Yakın)</span>
                  {!designInfo.usesAdd && (
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Progresif, Bifokal veya Ofis modunda etkinleşir
                    </p>
                  )}
                </div>
                <div className="font-mono-num text-xl font-semibold text-sky-300">
                  +{config.add.toFixed(2)}
                  <span className="text-xs text-slate-400 ml-1">D</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepValue('add', -0.25, 0.75, 3.5)}
                  aria-label="Adisyon azalt"
                  className="w-11 h-11 rounded-lg bg-[#0A0D14] border border-white/10 hover:border-white/25 text-slate-200 flex items-center justify-center shrink-0"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={0.75}
                  max={3.5}
                  step={0.25}
                  value={config.add}
                  onChange={(e) => onUpdateConfig({ add: parseFloat(e.target.value) })}
                  className="optical-slider flex-1"
                />
                <button
                  type="button"
                  onClick={() => stepValue('add', 0.25, 0.75, 3.5)}
                  aria-label="Adisyon artır"
                  className="w-11 h-11 rounded-lg bg-[#0A0D14] border border-white/10 hover:border-white/25 text-slate-200 flex items-center justify-center shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Refractive Index Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-300">Kırılma İndisi (İnceltme)</h3>
                <span className="text-[11px] font-mono-num text-slate-400">
                  Abbe {indexInfo.abbe} · {indexInfo.thinness}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {LENS_INDICES.map((idx) => {
                  const selected = config.index === idx.value;
                  return (
                    <button
                      key={idx.value}
                      type="button"
                      onClick={() => onUpdateConfig({ index: idx.value })}
                      className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center transition-colors ${
                        selected
                          ? 'bg-sky-500/15 border-sky-400/45 text-white'
                          : 'bg-[#111622] border-white/7 text-slate-300 hover:border-white/15'
                      }`}
                    >
                      <span className="font-mono-num text-sm font-semibold">{idx.label}</span>
                      <span className="text-[10px] text-slate-400">{idx.thinness}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {indexInfo.material} — Yüksek indis kenar kalınlığını ve güç halkalarını azaltır; düşük Abbe değeri yüksek numaralarda kenarda renk dağılmasını artırır.
              </p>
            </div>
          </>
        )}

        {/* TAB 3: KAPLAMALAR (AR, BLUE CONTROL, GECE SÜRÜŞ, POLARİZE) */}
        {activeTab === 'coating' && (
          <>
            <section className="space-y-2">
              <div>
                <h2 className="text-xs font-semibold text-slate-300">Yüzey Kaplamaları ve Filtreler</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Işık geçirgenliği, yüzey reflesi ve hayalet yansıma simülasyonu
                </p>
              </div>

              <div className="space-y-1.5">
                {COATINGS.map((coat) => {
                  const selected = config.coating === coat.id;
                  return (
                    <button
                      key={coat.id}
                      type="button"
                      onClick={() => onUpdateConfig({ coating: coat.id })}
                      className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors ${
                        selected
                          ? 'bg-sky-500/12 border-sky-400/45'
                          : 'bg-[#111622] border-white/7 hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {/* Mini glass coating sheen preview */}
                          <span
                            className="w-6 h-6 rounded-full border border-white/20 shrink-0"
                            style={{
                              background: `radial-gradient(circle at 32% 30%, ${coat.reflexColor}cc, #0b101a 72%)`,
                            }}
                          />
                          <span className="text-sm font-medium text-white truncate">{coat.name}</span>
                        </div>
                        <span className="font-mono-num text-xs text-slate-300 shrink-0">
                          {coat.transmission}
                        </span>
                      </div>
                      <div className="mt-1.5 pl-8.5 space-y-0.5">
                        <div className="text-[11px] text-slate-400">{coat.reflexLabel}</div>
                        <p className="text-xs text-slate-400 leading-relaxed">{coat.summary}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Polarized Glare Cut Toggle */}
            <section className="pt-4 border-t border-white/8">
              <button
                type="button"
                onClick={() => onUpdateConfig({ polarized: !config.polarized })}
                className={`w-full text-left px-3.5 py-3.5 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                  config.polarized
                    ? 'bg-sky-500/12 border-sky-400/45'
                    : 'bg-[#111622] border-white/7 hover:border-white/15'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="text-sm font-medium text-white">Polarize Parlama Filtresi</div>
                  <p className="text-xs text-slate-400 leading-snug">
                    Su, ıslak asfalt ve araç camlarından gelen yatay parlamaları seçici olarak keser.
                  </p>
                </div>
                <div
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    config.polarized ? 'bg-sky-400' : 'bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-[#080A0F] transition-transform ${
                      config.polarized ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </div>
              </button>
            </section>
          </>
        )}

        {/* TAB 4: CAM RENKLERİ, DEGRADE & FOTOKROMİK */}
        {activeTab === 'tint' && (
          <>
            <section className="space-y-2.5">
              <div>
                <h2 className="text-xs font-semibold text-slate-300">Cam Rengi (Spektral Boyama)</h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Gerçek Beer-Lambert optik soğurma eğrileri ile cam renklendirme
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {TINT_COLORS.map((tint) => {
                  const selected = config.tint === tint.id;
                  return (
                    <button
                      key={tint.id}
                      type="button"
                      onClick={() => {
                        if (tint.id === 'clear') {
                          onUpdateConfig({ tint: 'clear', tintDensity: 0 });
                        } else {
                          onUpdateConfig({
                            tint: tint.id,
                            tintDensity: config.tintDensity < 15 ? 65 : config.tintDensity,
                          });
                        }
                      }}
                      className={`p-3 rounded-xl border flex flex-col items-center gap-2 transition-colors ${
                        selected
                          ? 'bg-sky-500/12 border-sky-400/45 text-white'
                          : 'bg-[#111622] border-white/7 text-slate-300 hover:border-white/15'
                      }`}
                    >
                      <span
                        className="w-8 h-8 rounded-full border border-white/25 shadow-inner"
                        style={{
                          background:
                            tint.id === 'clear'
                              ? 'linear-gradient(135deg, rgba(255,255,255,0.22), rgba(255,255,255,0.03))'
                              : tint.swatchColor,
                        }}
                      />
                      <span className="text-xs font-medium whitespace-nowrap">{tint.name}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Tint Density Slider */}
            <section className="p-3.5 rounded-xl bg-[#111622] border border-white/7 space-y-2.5">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-xs font-medium text-slate-300">Renk Yoğunluğu</span>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {getFilterCategory(config.tintDensity)}
                  </div>
                </div>
                <span className="font-mono-num text-lg font-semibold text-white">
                  %{config.tint === 'clear' ? 0 : config.tintDensity}
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={85}
                step={5}
                value={config.tint === 'clear' ? 0 : config.tintDensity}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  onUpdateConfig({
                    tint: val > 0 && config.tint === 'clear' ? 'grey' : config.tint,
                    tintDensity: val,
                  });
                }}
                className="optical-slider"
              />

              {/* Gradient Toggle */}
              <div className="pt-2.5 border-t border-white/6 flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-slate-200">Degrade (Üstten Alta Geçiş)</div>
                  <div className="text-[11px] text-slate-500">Üst koyu, alt okuma bölgesi açık</div>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateConfig({ gradientTint: !config.gradientTint })}
                  aria-label="Degrade geçiş"
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    config.gradientTint ? 'bg-sky-400' : 'bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-[#080A0F] transition-transform ${
                      config.gradientTint ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </section>

            {/* Photochromic / Transitions UV Reactive Control */}
            <section className="p-3.5 rounded-xl bg-[#111622] border border-white/7 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold text-white">Fotokromik (Transitions)</div>
                    <div className="text-[11px] text-slate-500">UV ışığına göre otomatik koyulaşma</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateConfig({
                      photochromic: !config.photochromic,
                      uvLevel: !config.photochromic && config.uvLevel === 0 ? 75 : config.uvLevel,
                    })
                  }
                  aria-label="Fotokromik cam"
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    config.photochromic ? 'bg-sky-400' : 'bg-slate-700'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-[#080A0F] transition-transform ${
                      config.photochromic ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {config.photochromic && (
                <div className="pt-2.5 border-t border-white/6 space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-slate-300">UV Güneş Şiddeti</span>
                    <span className="font-mono-num text-sm font-semibold text-amber-300">
                      %{config.uvLevel}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={config.uvLevel}
                    onChange={(e) => onUpdateConfig({ uvLevel: parseInt(e.target.value, 10) })}
                    className="optical-slider"
                  />
                  <button
                    type="button"
                    onClick={handleToggleUvDemo}
                    disabled={uvAnimating}
                    className="w-full min-h-[42px] rounded-xl bg-[#192234] hover:bg-[#1F2B42] border border-white/10 text-xs font-medium text-sky-300 flex items-center justify-center gap-2 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {uvAnimating
                        ? 'UV Geçişi Simüle Ediliyor...'
                        : config.uvLevel > 50
                          ? 'İç Mekana Geç (Açılma Testi)'
                          : 'Güneşe Çık (Koyulaşma Testi)'}
                    </span>
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
