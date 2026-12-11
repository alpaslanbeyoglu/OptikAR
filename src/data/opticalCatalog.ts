import clinicSceneImg from '../assets/images/scene_clinic_reading_1796750906325.jpg';
import nightSceneImg from '../assets/images/scene_night_driving_1796750906619.jpg';
import sunnySceneImg from '../assets/images/scene_sunny_glare_1796750906422.jpg';
import type {
  CalibrationScene,
  ClinicalPreset,
  CoatingInfo,
  IndexInfo,
  LensConfig,
  LensDesignInfo,
  TintInfo,
} from '../types/optical';

export const DEFAULT_LENS_CONFIG: LensConfig = {
  design: 'progressive_freeform',
  sph: -2.25,
  cyl: -0.5,
  axis: 90,
  add: 2.0,
  index: 1.67,
  coating: 'ar_green',
  tint: 'clear',
  tintDensity: 0,
  gradientTint: false,
  photochromic: false,
  uvLevel: 0,
  polarized: false,
};

export const LENS_DESIGNS: LensDesignInfo[] = [
  {
    id: 'sv_spherical',
    name: 'Tek Odaklı Sferik',
    shortName: 'Sferik',
    summary: 'Klasik küresel eğrilik; yüksek numaralarda kenar distorsiyonu ve büyütme/küçültme belirgindir.',
    usesAdd: false,
    shaderId: 0,
  },
  {
    id: 'sv_aspheric',
    name: 'Tek Odaklı Asferik',
    shortName: 'Asferik',
    summary: 'Düzleştirilmiş optik profil ile kenar bozulmalarını azaltır, daha geniş ve doğal görüş sunar.',
    usesAdd: false,
    shaderId: 1,
  },
  {
    id: 'sv_biaspheric',
    name: 'Çift Asferik / Freeform',
    shortName: 'Çift Asferik',
    summary: 'İç ve dış yüzey optimizasyonu ile kenardan kenara netlik ve minimum periferik sapma.',
    usesAdd: false,
    shaderId: 2,
  },
  {
    id: 'bifocal_d',
    name: 'Bifokal (D-28 Segment)',
    shortName: 'Bifokal',
    summary: 'Alt bölgede belirgin D-tipi yakın okuma penceresi, segment sınırında görüntü sıçraması.',
    usesAdd: true,
    shaderId: 3,
  },
  {
    id: 'progressive_std',
    name: 'Progresif Standart',
    shortName: 'Progresif Std.',
    summary: 'Uzak-orta-yakın kesintisiz geçiş; dar koridor sebebiyle yan bölgelerde yumuşak yüzme alanı.',
    usesAdd: true,
    shaderId: 4,
  },
  {
    id: 'progressive_freeform',
    name: 'Progresif Dijital Freeform',
    shortName: 'Progresif Freeform',
    summary: 'Genişletilmiş dijital koridor; yan astigmatizma alanlarını %45 azaltarak hızlı adaptasyon sağlar.',
    usesAdd: true,
    shaderId: 5,
  },
  {
    id: 'office_degressive',
    name: 'Ofis / Orta-Yakın',
    shortName: 'Ofis',
    summary: 'Bilgisayar ve masa başı odaklı çok geniş ara ve yakın görüş kanalı.',
    usesAdd: true,
    shaderId: 6,
  },
];

export const COATINGS: CoatingInfo[] = [
  {
    id: 'uncoated',
    name: 'Kaplamasız (Standart)',
    shortName: 'Kaplamasız',
    transmission: '%91.5',
    reflexLabel: 'Beyaz yoğun yansıma',
    reflexColor: '#e2e8f0',
    summary: 'Yüzeyde %8 ışık kaybı, parlak ışıklarda çift hayalet yansıma ve kontrast düşüşü.',
    shaderId: 0,
  },
  {
    id: 'ar_green',
    name: 'Yeşil AR (Antirefle)',
    shortName: 'Yeşil AR',
    transmission: '%98.5',
    reflexLabel: 'Zümrüt yeşil refle',
    reflexColor: '#22c55e',
    summary: 'Yansımaları büyük ölçüde keser, cam yüzeyinde klasik ince zümrüt yeşili kalıntı refle bırakır.',
    shaderId: 1,
  },
  {
    id: 'ar_super',
    name: 'Süper AR Premium',
    shortName: 'Süper AR',
    transmission: '%99.5',
    reflexLabel: 'Buz mavisi mikro refle',
    reflexColor: '#38bdf8',
    summary: 'Maksimum ışık geçirgenliği, gece far halelerinde üstün netlik ve neredeyse görünmez refle.',
    shaderId: 2,
  },
  {
    id: 'blue_control',
    name: 'Blue Control (415nm)',
    shortName: 'Blue Control',
    transmission: '%97.8',
    reflexLabel: 'Kobalt mavi refle',
    reflexColor: '#6366f1',
    summary: 'Ekranlardan gelen yüksek enerjili mavi ışığı süzer, sıcak konforlu ton ve mavi-mor yüzey reflesi verir.',
    shaderId: 3,
  },
  {
    id: 'night_drive',
    name: 'Gece Sürüş (Drive AR)',
    shortName: 'Gece Sürüş',
    transmission: '%98.2',
    reflexLabel: 'Kehribar-mor refle',
    reflexColor: '#f59e0b',
    summary: 'Karşıdan gelen LED far parlamasını yumuşatır, ıslak zemin ve gece yol kontrastını artırır.',
    shaderId: 4,
  },
];

export const TINT_COLORS: TintInfo[] = [
  {
    id: 'clear',
    name: 'Şeffaf',
    swatchColor: '#e2e8f0',
    summary: 'Renksiz optik cam',
    absorptionRgb: [0.02, 0.02, 0.02],
  },
  {
    id: 'grey',
    name: 'Füme Gri',
    swatchColor: '#475569',
    summary: 'Doğal renk dengesi',
    absorptionRgb: [1.55, 1.52, 1.48],
  },
  {
    id: 'brown',
    name: 'Kahverengi',
    swatchColor: '#784421',
    summary: 'Derinlik ve sıcak kontrast',
    absorptionRgb: [1.1, 1.58, 2.25],
  },
  {
    id: 'g15_green',
    name: 'G-15 Yeşil',
    swatchColor: '#2f4f3e',
    summary: 'Klasik dengeli güneş tonu',
    absorptionRgb: [1.62, 1.26, 1.72],
  },
  {
    id: 'yellow',
    name: 'Sarı Kontrast',
    swatchColor: '#eab308',
    summary: 'Bulutlu hava ve gece kontrastı',
    absorptionRgb: [0.16, 0.34, 2.45],
  },
  {
    id: 'copper',
    name: 'Bakır Gül',
    swatchColor: '#a34a46',
    summary: 'Sürüş ve spor derinlik tonu',
    absorptionRgb: [1.05, 1.72, 1.85],
  },
];

export const LENS_INDICES: IndexInfo[] = [
  { value: 1.5, label: '1.50', material: 'CR-39 Standart', abbe: 58, thinness: 'Standart' },
  { value: 1.6, label: '1.60', material: 'MR-8 İnceltilmiş', abbe: 41, thinness: '%25 İnce' },
  { value: 1.67, label: '1.67', material: 'Yüksek İndis', abbe: 32, thinness: '%40 İnce' },
  { value: 1.74, label: '1.74', material: 'Ultra İnce', abbe: 33, thinness: '%50 İnce' },
];

export const CALIBRATION_SCENES: CalibrationScene[] = [
  {
    id: 'clinic',
    name: 'Klinik & Ekran',
    shortName: 'Klinik',
    imageUrl: clinicSceneImg,
    description: 'Yakın okuma kartı, parlak ekran ve uzak Snellen eşeli',
  },
  {
    id: 'night',
    name: 'Gece Sürüşü',
    shortName: 'Gece',
    imageUrl: nightSceneImg,
    description: 'LED araç farları, ıslak zemin ve parlama testi',
  },
  {
    id: 'sunny',
    name: 'Güneş & Parlama',
    shortName: 'Güneş',
    imageUrl: sunnySceneImg,
    description: 'Su yüzeyi ve araç camında yatay güneş yansıması',
  },
];

export const CLINICAL_PRESETS: ClinicalPreset[] = [
  {
    id: 'spherical_vs_aspheric',
    title: 'Sferik ↔ Asferik (-5.50 D)',
    subtitle: 'Kenar distorsiyonu ve görüntü küçültme farkı',
    recommendedScene: 'clinic',
    recommendedViewport: 'split',
    activeConfig: {
      design: 'sv_aspheric',
      sph: -5.5,
      cyl: 0,
      axis: 90,
      add: 1.5,
      index: 1.67,
      coating: 'ar_super',
      tint: 'clear',
      tintDensity: 0,
      gradientTint: false,
      photochromic: false,
      uvLevel: 0,
      polarized: false,
    },
    compare: {
      mode: 'custom',
      label: 'Sferik 1.50 (-5.50 D)',
      config: {
        design: 'sv_spherical',
        sph: -5.5,
        cyl: 0,
        axis: 90,
        add: 1.5,
        index: 1.5,
        coating: 'ar_green',
        tint: 'clear',
        tintDensity: 0,
        gradientTint: false,
        photochromic: false,
        uvLevel: 0,
        polarized: false,
      },
    },
  },
  {
    id: 'prog_std_vs_freeform',
    title: 'Progresif Standart ↔ Freeform',
    subtitle: 'Geniş koridor ve yan yüzme alanı karşılaştırması',
    recommendedScene: 'clinic',
    recommendedViewport: 'split',
    activeConfig: {
      design: 'progressive_freeform',
      sph: -1.5,
      cyl: -0.5,
      axis: 180,
      add: 2.5,
      index: 1.67,
      coating: 'ar_super',
      tint: 'clear',
      tintDensity: 0,
      gradientTint: false,
      photochromic: false,
      uvLevel: 0,
      polarized: false,
    },
    compare: {
      mode: 'custom',
      label: 'Progresif Standart',
      config: {
        design: 'progressive_std',
        sph: -1.5,
        cyl: -0.5,
        axis: 180,
        add: 2.5,
        index: 1.6,
        coating: 'ar_green',
        tint: 'clear',
        tintDensity: 0,
        gradientTint: false,
        photochromic: false,
        uvLevel: 0,
        polarized: false,
      },
    },
  },
  {
    id: 'uncoated_vs_night_ar',
    title: 'Kaplamasız ↔ Gece Sürüş AR',
    subtitle: 'LED far haleleri ve iç yansıma engelleme',
    recommendedScene: 'night',
    recommendedViewport: 'split',
    activeConfig: {
      design: 'sv_aspheric',
      sph: -1.25,
      cyl: -0.75,
      axis: 85,
      add: 1.5,
      index: 1.6,
      coating: 'night_drive',
      tint: 'clear',
      tintDensity: 0,
      gradientTint: false,
      photochromic: false,
      uvLevel: 0,
      polarized: false,
    },
    compare: {
      mode: 'custom',
      label: 'Kaplamasız CR-39',
      config: {
        design: 'sv_spherical',
        sph: -1.25,
        cyl: -0.75,
        axis: 85,
        add: 1.5,
        index: 1.5,
        coating: 'uncoated',
        tint: 'clear',
        tintDensity: 0,
        gradientTint: false,
        photochromic: false,
        uvLevel: 0,
        polarized: false,
      },
    },
  },
  {
    id: 'blue_control_screen',
    title: 'Blue Control (415nm) Ekran',
    subtitle: 'Mavi ışık süzme ve kobalt yüzey reflesi',
    recommendedScene: 'clinic',
    recommendedViewport: 'ar_lens',
    activeConfig: {
      design: 'office_degressive',
      sph: 0.5,
      cyl: 0,
      axis: 90,
      add: 1.75,
      index: 1.6,
      coating: 'blue_control',
      tint: 'clear',
      tintDensity: 0,
      gradientTint: false,
      photochromic: false,
      uvLevel: 0,
      polarized: false,
    },
    compare: {
      mode: 'naked',
      label: 'Çıplak Göz',
    },
  },
  {
    id: 'bifocal_d28',
    title: 'Bifokal D-28 Okuma Segmenti',
    subtitle: 'Alt pencere adisyon büyütmesi ve segment çizgisi',
    recommendedScene: 'clinic',
    recommendedViewport: 'ar_lens',
    activeConfig: {
      design: 'bifocal_d',
      sph: 1.0,
      cyl: 0,
      axis: 90,
      add: 2.5,
      index: 1.5,
      coating: 'ar_green',
      tint: 'clear',
      tintDensity: 0,
      gradientTint: false,
      photochromic: false,
      uvLevel: 0,
      polarized: false,
    },
    compare: {
      mode: 'naked',
      label: 'Çıplak Göz',
    },
  },
  {
    id: 'polarized_sun',
    title: 'Polarize + G-15 Güneş',
    subtitle: 'Su ve cam yüzeylerde yatay parlama kesme',
    recommendedScene: 'sunny',
    recommendedViewport: 'split',
    activeConfig: {
      design: 'sv_aspheric',
      sph: -0.75,
      cyl: 0,
      axis: 90,
      add: 1.5,
      index: 1.6,
      coating: 'ar_super',
      tint: 'g15_green',
      tintDensity: 75,
      gradientTint: false,
      photochromic: false,
      uvLevel: 0,
      polarized: true,
    },
    compare: {
      mode: 'naked',
      label: 'Çıplak Göz',
    },
  },
];

export function formatDiopter(val: number): string {
  const rounded = Math.round(val * 4) / 4;
  if (Math.abs(rounded) < 0.001) return '0.00';
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(2)}`;
}

export function getDesignInfo(designId: LensConfig['design']): LensDesignInfo {
  return LENS_DESIGNS.find((d) => d.id === designId) ?? LENS_DESIGNS[0];
}

export function getCoatingInfo(coatingId: LensConfig['coating']): CoatingInfo {
  return COATINGS.find((c) => c.id === coatingId) ?? COATINGS[1];
}

export function getTintInfo(tintId: LensConfig['tint']): TintInfo {
  return TINT_COLORS.find((t) => t.id === tintId) ?? TINT_COLORS[0];
}

export function getIndexInfo(indexVal: LensConfig['index']): IndexInfo {
  return LENS_INDICES.find((i) => i.value === indexVal) ?? LENS_INDICES[0];
}
