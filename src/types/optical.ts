export type LensDesign =
  | 'sv_spherical'
  | 'sv_aspheric'
  | 'sv_biaspheric'
  | 'bifocal_d'
  | 'progressive_std'
  | 'progressive_freeform'
  | 'office_degressive';

export type CoatingType =
  | 'uncoated'
  | 'ar_green'
  | 'ar_super'
  | 'blue_control'
  | 'night_drive';

export type TintColor =
  | 'clear'
  | 'grey'
  | 'brown'
  | 'g15_green'
  | 'yellow'
  | 'copper';

export type LensIndex = 1.5 | 1.6 | 1.67 | 1.74;

export type ViewportMode = 'ar_lens' | 'split' | 'full';

export type SourceMode = 'camera' | 'clinic' | 'night' | 'sunny';

export type ControlTab = 'design' | 'rx' | 'coating' | 'tint';

export interface LensConfig {
  design: LensDesign;
  sph: number; // -10.00 to +8.00 D (0.25 step)
  cyl: number; // -4.00 to 0.00 D (0.25 step)
  axis: number; // 0 to 180 deg
  add: number; // 0.75 to 3.50 D (0.25 step)
  index: LensIndex;
  coating: CoatingType;
  tint: TintColor;
  tintDensity: number; // 0 to 85 (%)
  gradientTint: boolean;
  photochromic: boolean;
  uvLevel: number; // 0 to 100 (%)
  polarized: boolean;
}

export interface CompareReference {
  mode: 'naked' | 'custom';
  label: string;
  config?: LensConfig;
}

export interface LensDesignInfo {
  id: LensDesign;
  name: string;
  shortName: string;
  summary: string;
  usesAdd: boolean;
  shaderId: number;
}

export interface CoatingInfo {
  id: CoatingType;
  name: string;
  shortName: string;
  transmission: string;
  reflexLabel: string;
  reflexColor: string;
  summary: string;
  shaderId: number;
}

export interface TintInfo {
  id: TintColor;
  name: string;
  swatchColor: string;
  summary: string;
  absorptionRgb: [number, number, number];
}

export interface IndexInfo {
  value: LensIndex;
  label: string;
  material: string;
  abbe: number;
  thinness: string;
}

export interface CalibrationScene {
  id: Exclude<SourceMode, 'camera'>;
  name: string;
  shortName: string;
  imageUrl: string;
  description: string;
}

export interface ClinicalPreset {
  id: string;
  title: string;
  subtitle: string;
  recommendedScene: Exclude<SourceMode, 'camera'>;
  recommendedViewport: ViewportMode;
  activeConfig: LensConfig;
  compare: CompareReference;
}
