import { getCoatingInfo, getDesignInfo, getIndexInfo, getTintInfo } from '../data/opticalCatalog';
import type { CompareReference, LensConfig, ViewportMode } from '../types/optical';

export const VERTEX_SHADER_SOURCE = `
attribute vec2 aPosition;
varying vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER_SOURCE = `
precision highp float;

varying vec2 vUv;

uniform sampler2D uTexture;
uniform vec2 uResolution;
uniform vec2 uMediaResolution;
uniform float uMirrorX;
uniform float uViewportMode; // 0 = ar_lens, 1 = split, 2 = full
uniform vec2 uLensCenter;    // normalized 0..1 screen coords
uniform float uLensRadius;   // fraction of min(width, height)
uniform float uSplitX;       // 0..1 split curtain position
uniform vec2 uTilt;          // -1..1 gyroscope / pointer parallax
uniform float uShowMap;      // 0 or 1 clinical optical map overlay
uniform float uTime;

// Primary lens uniforms (Right / Active)
uniform float uDesignA;
uniform float uSphA;
uniform float uCylA;
uniform float uAxisA;
uniform float uAddA;
uniform float uIndexA;
uniform float uAbbeA;
uniform float uCoatingA;
uniform vec3 uTintAbsA;
uniform float uTintDensityA;
uniform float uGradientA;
uniform float uPhotochromicA;
uniform float uUvLevelA;
uniform float uPolarizedA;

// Reference comparison lens uniforms (Left side in Split mode)
uniform float uCompareCustom; // 0 = naked eye, 1 = custom lens B
uniform float uDesignB;
uniform float uSphB;
uniform float uCylB;
uniform float uAxisB;
uniform float uAddB;
uniform float uIndexB;
uniform float uAbbeB;
uniform float uCoatingB;
uniform vec3 uTintAbsB;
uniform float uTintDensityB;
uniform float uGradientB;
uniform float uPhotochromicB;
uniform float uUvLevelB;
uniform float uPolarizedB;

struct LensSpec {
  float design;
  float sph;
  float cyl;
  float axis;
  float add;
  float index;
  float abbe;
  float coating;
  vec3 tintAbs;
  float tintDensity;
  float gradient;
  float photochromic;
  float uvLevel;
  float polarized;
};

vec2 coverUv(vec2 screenUv) {
  float screenAspect = uResolution.x / max(uResolution.y, 1.0);
  float mediaAspect = uMediaResolution.x / max(uMediaResolution.y, 1.0);
  vec2 uv = screenUv;
  if (screenAspect > mediaAspect) {
    float scale = mediaAspect / screenAspect;
    uv.y = (uv.y - 0.5) * scale + 0.5;
  } else {
    float scale = screenAspect / mediaAspect;
    uv.x = (uv.x - 0.5) * scale + 0.5;
  }
  // Flip Y because WebGL texture row 0 is bottom while video/image top is row 0
  uv.y = 1.0 - uv.y;
  if (uMirrorX > 0.5) {
    uv.x = 1.0 - uv.x;
  }
  return uv;
}

vec3 sampleMedia(vec2 uv) {
  vec2 clamped = clamp(uv, vec2(0.001), vec2(0.999));
  return texture2D(uTexture, clamped).rgb;
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

// Compute ophthalmic lens SDF for sleek panto/round rimless optical blank
float lensBlankSdf(vec2 p) {
  // Subtle ergonomic ophthalmic shape: slightly wider than tall, gentle lower contour
  vec2 q = p;
  q.x /= 1.06;
  q.y /= 0.93;
  // Tiny organic nasal/temporal taper at bottom
  q.x *= 1.0 + max(0.0, -q.y) * 0.075;
  return length(q) - 1.0;
}

// Evaluate physical optical pipeline for a lens point p (center = 0, edge ~ 1, +y = UP)
vec3 evaluateOpticalLens(vec2 screenUv, vec2 p, LensSpec lp, out float mapAstig, out float mapPowerNorm) {
  float r = length(p);
  float r2 = r * r;

  float effPower = lp.sph;
  float radialDistort = 0.0;
  float magFactor = 1.0;
  float periphBlur = 0.0;
  float sideAstig = 0.0;
  float bifocalLedge = 0.0;
  vec2 jumpOffset = vec2(0.0);

  // 0: Single Vision Spherical
  if (lp.design < 0.5) {
    effPower = lp.sph;
    magFactor = 1.0 - clamp(lp.sph * 0.028, -0.24, 0.28);
    radialDistort = lp.sph * 0.024 * r2;
    periphBlur = pow(clamp(r, 0.0, 1.25), 2.8) * (0.0022 + abs(lp.sph) * 0.00085);
    mapAstig = clamp(r2 * abs(lp.sph) * 0.08, 0.0, 1.0);
    mapPowerNorm = 0.15;
  }
  // 1: Single Vision Aspheric
  else if (lp.design < 1.5) {
    effPower = lp.sph;
    magFactor = 1.0 - clamp(lp.sph * 0.017, -0.15, 0.17);
    radialDistort = lp.sph * 0.0068 * r2;
    periphBlur = pow(clamp(r, 0.0, 1.25), 3.4) * (0.0007 + abs(lp.sph) * 0.00028);
    mapAstig = clamp(r2 * abs(lp.sph) * 0.025, 0.0, 1.0);
    mapPowerNorm = 0.12;
  }
  // 2: Bi-Aspheric / Freeform SV
  else if (lp.design < 2.5) {
    effPower = lp.sph;
    magFactor = 1.0 - clamp(lp.sph * 0.014, -0.13, 0.14);
    radialDistort = lp.sph * 0.0022 * r2;
    periphBlur = pow(clamp(r, 0.0, 1.25), 4.0) * (0.0003 + abs(lp.sph) * 0.00012);
    mapAstig = clamp(r2 * abs(lp.sph) * 0.01, 0.0, 1.0);
    mapPowerNorm = 0.1;
  }
  // 3: Bifocal D-28 Flat-Top Segment
  else if (lp.design < 3.5) {
    // D-shaped lower reading window
    vec2 segRel = (p - vec2(0.0, -0.24)) / vec2(0.50, 0.45);
    float segCircle = length(segRel) - 1.0;
    float segTop = p.y - (-0.12);
    float segSdf = max(segCircle, segTop);
    float segMask = 1.0 - smoothstep(-0.012, 0.012, segSdf);

    // Subtle physical glass ledge gleam right along the flat top & arc of D-segment
    float edgeBand = 1.0 - smoothstep(0.0, 0.016, abs(segSdf));
    float topBoost = 1.0 + 0.9 * (1.0 - smoothstep(0.0, 0.025, abs(segTop)));
    bifocalLedge = edgeBand * topBoost * smoothstep(0.06, -0.02, segCircle);

    effPower = lp.sph + lp.add * segMask;
    magFactor = 1.0 - clamp(effPower * 0.025, -0.22, 0.26);
    radialDistort = effPower * 0.015 * r2;
    // Authentic bifocal prismatic image jump at segment entry
    jumpOffset = vec2(0.0, -lp.add * 0.011 * segMask);
    periphBlur = pow(clamp(r, 0.0, 1.2), 3.0) * (0.001 + abs(lp.sph) * 0.00045);
    mapAstig = 0.0;
    mapPowerNorm = mix(0.15, 0.92, segMask);
  }
  // 4: Standard Progressive & 5: Digital Freeform Progressive
  else if (lp.design < 5.5) {
    bool isFreeform = lp.design > 4.5;
    float progT = smoothstep(0.14, -0.48, p.y); // 0 = top distance, 1 = bottom near
    effPower = lp.sph + lp.add * progT;

    // Corridor width profile (wider in Digital Freeform!)
    float waist = isFreeform ? 0.34 : 0.17;
    float nearW = isFreeform ? 0.46 : 0.25;
    float farW = isFreeform ? 0.85 : 0.68;
    float corrWidth = mix(farW, waist, smoothstep(0.28, -0.08, p.y));
    corrWidth = mix(corrWidth, nearW, smoothstep(-0.12, -0.52, p.y));

    float lateralExcess = max(0.0, abs(p.x) - corrWidth);
    float lowerZone = smoothstep(0.22, -0.24, p.y);
    float minkwitzScale = isFreeform ? 0.56 : 1.05;
    sideAstig = clamp(lateralExcess * 2.5 * lowerZone * (0.45 + lp.add * 0.42) * minkwitzScale, 0.0, 1.0);

    // Subtle corridor swim warp in peripheral astigmatism zones
    float swimStrength = sideAstig * lp.add * (isFreeform ? 0.0055 : 0.012);
    jumpOffset = vec2(sin(p.y * 5.0) * sign(p.x) * swimStrength, cos(p.x * 4.5) * swimStrength * 0.7);

    magFactor = 1.0 - clamp(effPower * 0.022, -0.20, 0.24);
    radialDistort = effPower * (isFreeform ? 0.006 : 0.013) * r2;
    periphBlur = sideAstig * (isFreeform ? 0.0065 : 0.0125) + pow(clamp(r, 0.0, 1.2), 3.4) * 0.0008;
    mapAstig = sideAstig;
    mapPowerNorm = mix(0.12, 0.95, progT);
  }
  // 6: Office / Occupational Degressive
  else {
    float nearT = smoothstep(0.32, -0.42, p.y);
    float farTopDrop = smoothstep(0.38, 0.78, p.y);
    effPower = lp.sph + lp.add * (0.42 + 0.58 * nearT);

    float corrWidth = mix(0.56, 0.64, nearT);
    float lateralExcess = max(0.0, abs(p.x) - corrWidth);
    sideAstig = clamp(lateralExcess * 1.45 * (0.35 + lp.add * 0.25), 0.0, 0.75);

    magFactor = 1.0 - clamp(effPower * 0.018, -0.16, 0.20);
    radialDistort = effPower * 0.0055 * r2;
    periphBlur = sideAstig * 0.005 + farTopDrop * (0.0045 + lp.add * 0.0018);
    mapAstig = max(sideAstig, farTopDrop * 0.55);
    mapPowerNorm = mix(0.45, 0.92, nearT);
  }

  // Compute refracted screen coordinate relative to optical center
  vec2 originScreen = (uViewportMode < 0.5) ? uLensCenter : vec2(0.5, 0.5);
  vec2 deltaScreen = screenUv - originScreen;

  // Apply spectacle magnification + spherical/aspheric distortion
  float scaleFactor = magFactor * (1.0 - radialDistort);
  vec2 refractedScreen = originScreen + deltaScreen * scaleFactor + jumpOffset;

  // Astigmatic meridional scaling from CYL + AXIS
  float axisRad = radians(lp.axis);
  vec2 axisDir = vec2(cos(axisRad), sin(axisRad));
  vec2 orthoDir = vec2(-axisDir.y, axisDir.x);

  float cylAbs = abs(lp.cyl);
  if (cylAbs > 0.01) {
    float alongOrtho = dot(refractedScreen - originScreen, orthoDir);
    refractedScreen += orthoDir * alongOrtho * (lp.cyl * 0.014);
  }

  vec2 uv = coverUv(refractedScreen);

  // Chromatic dispersion (Abbe number physics)
  float abbeFactor = 58.0 / max(lp.abbe, 25.0);
  float dispStrength = abs(effPower) * 0.00052 * clamp(r, 0.0, 1.35) * abbeFactor;
  if (lp.design > 1.5 && lp.design < 2.5) {
    dispStrength *= 0.5;
  }
  vec2 radialDir = (r > 0.001) ? (p / r) : vec2(0.0);
  vec2 dispVec = vec2(radialDir.x, -radialDir.y) * dispStrength;

  // Anisotropic blur kernel (combines CYL astigmatism + progressive/peripheral blur)
  float cylBlur = cylAbs * 0.00145;
  float totalIsoBlur = periphBlur;

  vec3 col;
  if (cylBlur + totalIsoBlur > 0.0006) {
    // 9-tap rotated elliptical optical PSF
    vec2 blurU = vec2(axisDir.x, -axisDir.y) * totalIsoBlur;
    vec2 blurV = vec2(orthoDir.x, -orthoDir.y) * (totalIsoBlur + cylBlur);

    // Progressive peripheral astigmatism blurs preferentially along diagonal oblique meridian
    if (sideAstig > 0.05) {
      vec2 diag = normalize(vec2(sign(p.x + 0.0001) * 0.75, 0.65));
      blurU += diag * (sideAstig * 0.0035);
    }

    vec3 acc = vec3(0.0);
    float wSum = 0.0;

    // Center tap with chromatic dispersion
    vec3 c0 = vec3(
      sampleMedia(uv + dispVec).r,
      sampleMedia(uv).g,
      sampleMedia(uv - dispVec).b
    );
    acc += c0 * 2.4;
    wSum += 2.4;

    // 8 surrounding elliptical taps
    vec2 o1 = blurU;
    vec2 o2 = blurV;
    vec2 o3 = (blurU + blurV) * 0.707;
    vec2 o4 = (blurU - blurV) * 0.707;

    acc += sampleMedia(uv + o1) + sampleMedia(uv - o1);
    acc += sampleMedia(uv + o2) + sampleMedia(uv - o2);
    acc += (sampleMedia(uv + o3) + sampleMedia(uv - o3)) * 0.75;
    acc += (sampleMedia(uv + o4) + sampleMedia(uv - o4)) * 0.75;
    wSum += 7.0;

    col = acc / wSum;
  } else {
    // Razor-sharp optical center with physical Abbe lateral dispersion
    col = vec3(
      sampleMedia(uv + dispVec).r,
      sampleMedia(uv).g,
      sampleMedia(uv - dispVec).b
    );
  }

  // ---- Polarized Filter (Horizontal Specular Glare Suppression) ----
  if (lp.polarized > 0.5) {
    float lum = luma(col);
    float maxC = max(col.r, max(col.g, col.b));
    float minC = min(col.r, min(col.g, col.b));
    float sat = (maxC > 0.001) ? ((maxC - minC) / maxC) : 0.0;
    // Horizontal reflected glare is bright and desaturated
    float glareMask = smoothstep(0.50, 0.94, lum) * (1.0 - smoothstep(0.04, 0.45, sat));
    // Suppress harsh specular veil and recover deep rich contrast underneath
    col = mix(col, col * 0.54, glareMask * 0.78);
    // Subtle natural saturation enhancement typical of polarized optics
    float postLum = luma(col);
    col = mix(vec3(postLum), col, 1.18);
  }

  // ---- Physical Glass Curvature Normal & Tilt Parallax ----
  float curveHeight = (lp.design > 0.5 && lp.design < 2.5) ? 0.24 : 0.38;
  // High index lenses are physically flatter
  curveHeight *= clamp(1.62 / lp.index, 0.76, 1.08);
  vec2 curvedTilt = p * curveHeight + uTilt * 0.28;
  vec3 N = normalize(vec3(-curvedTilt.x, -curvedTilt.y, 1.0));
  vec3 V = vec3(0.0, 0.0, 1.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

  // Soft studio/sky overhead reflection band moving naturally with tilt
  vec3 L1 = normalize(vec3(0.32 + uTilt.x * 0.55, 0.58 + uTilt.y * 0.45, 0.85));
  vec3 H1 = normalize(L1 + V);
  float specBroad = pow(max(dot(N, H1), 0.0), 18.0);
  float specSharp = pow(max(dot(N, H1), 0.0), 72.0);

  vec3 L2 = normalize(vec3(-0.48 + uTilt.x * 0.35, -0.32 + uTilt.y * 0.35, 0.82));
  vec3 H2 = normalize(L2 + V);
  float specSecondary = pow(max(dot(N, H2), 0.0), 26.0);

  float glassSheen = specBroad * 0.65 + specSharp * 0.55 + specSecondary * 0.25;

  // ---- Coatings & Light Transmission Physics ----
  // 0: Uncoated CR-39 (~91.5% transmission, strong white reflection & double ghosting)
  if (lp.coating < 0.5) {
    // Double internal surface ghost reflection of bright light sources (headlights/lamps)
    vec2 ghostShift1 = (p * 0.042 + uTilt * 0.025) * vec2(1.0, -1.0);
    vec2 ghostShift2 = -ghostShift1 * 1.45;
    vec3 g1 = sampleMedia(uv + ghostShift1);
    vec3 g2 = sampleMedia(uv + ghostShift2);
    float bright1 = smoothstep(0.68, 0.98, luma(g1));
    float bright2 = smoothstep(0.72, 0.99, luma(g2));
    vec3 ghostFlare = g1 * bright1 * 0.24 + g2 * bright2 * 0.14;

    // Slight veiling glare around very bright lights
    vec3 halo = (
      sampleMedia(uv + vec2(0.014, 0.008)) +
      sampleMedia(uv - vec2(0.014, 0.008)) +
      sampleMedia(uv + vec2(-0.008, 0.014)) +
      sampleMedia(uv - vec2(-0.008, 0.014))
    ) * 0.25;
    float haloMask = smoothstep(0.64, 0.96, luma(halo));

    // Reduced transmission (91.5%) + milky surface veil
    col = col * 0.92 + vec3(0.022);
    col += ghostFlare + halo * haloMask * 0.22;
    // Strong neutral white surface Fresnel reflection
    col += vec3(0.95, 0.97, 1.0) * (glassSheen * 0.22 + fresnel * 0.16);
  }
  // 1: Standard Green AR (~98.5% transmission, emerald-green thin-film reflex)
  else if (lp.coating < 1.5) {
    col = col * 0.99;
    // Subtle emerald-green interference reflex (535nm)
    vec3 greenReflex = vec3(0.14, 0.88, 0.48);
    col += greenReflex * (glassSheen * 0.115 + fresnel * 0.085);
  }
  // 2: Premium Super AR (~99.5% transmission, ultra-low aqua reflex, micro-contrast)
  else if (lp.coating < 2.5) {
    // Crystal-clear contrast preservation
    col = (col - 0.5) * 1.045 + 0.5;
    vec3 superReflex = vec3(0.28, 0.78, 0.98);
    col += superReflex * (glassSheen * 0.042 + fresnel * 0.032);
  }
  // 3: Blue Control / 415nm Blue Cut (warm comfortable screen filter + cobalt-violet surface reflex)
  else if (lp.coating < 3.5) {
    // High-energy visible blue attenuation (415-455nm)
    float blueEnergy = max(0.0, col.b - 0.18);
    col.b = col.b - blueEnergy * 0.24;
    col.g *= 0.985;
    col.r = min(1.0, col.r * 1.028);
    // Signature cobalt-blue / violet residual surface reflection
    vec3 blueReflex = vec3(0.28, 0.46, 1.0);
    col += blueReflex * (glassSheen * 0.165 + fresnel * 0.115);
  }
  // 4: Night Drive AR (LED headlight glare cut + road contrast lift + soft amber-violet reflex)
  else {
    float lum = luma(col);
    float coolHeadlight = smoothstep(0.65, 0.98, lum) * smoothstep(0.45, 0.95, col.b);
    // Tame intense blue-white LED glare spikes without darkening the road
    col.b *= mix(0.89, 0.66, coolHeadlight);
    col.g *= mix(1.01, 0.90, coolHeadlight);
    col.r *= mix(1.03, 0.95, coolHeadlight);
    // Gentle shadow legibility boost for night driving
    col = pow(max(col, vec3(0.0)), vec3(0.95));
    vec3 driveReflex = vec3(0.72, 0.56, 0.98);
    col += driveReflex * (glassSheen * 0.068 + fresnel * 0.05);
  }

  // ---- Beer-Lambert Spectral Tint, Gradient & Photochromic ----
  float photoDensity = lp.photochromic * (lp.uvLevel / 100.0) * 0.80;
  float baseDensity = lp.tintDensity / 100.0;
  float effDensity = clamp(max(baseDensity, photoDensity), 0.0, 0.88);

  if (effDensity > 0.01) {
    // If photochromic is active on a 'clear' lens, darken toward classic Transitions neutral grey-slate
    vec3 absRgb = lp.tintAbs;
    if (baseDensity < 0.02 && photoDensity > 0.01) {
      absRgb = vec3(1.52, 1.50, 1.46);
    }
    if (lp.gradient > 0.5) {
      float gradRamp = smoothstep(-0.62, 0.48, p.y);
      effDensity *= mix(0.14, 1.05, gradRamp);
    }
    vec3 transmittance = exp(-effDensity * 1.52 * absRgb);
    col *= transmittance;
  }

  // ---- Bifocal Physical Segment Edge Highlight ----
  if (bifocalLedge > 0.01) {
    col = mix(col, vec3(0.88, 0.95, 1.0), bifocalLedge * 0.34);
  }

  // ---- Optional Clinical Optical Power / Astigmatism Contour Map ----
  if (uShowMap > 0.5) {
    vec3 zoneTint = mix(vec3(0.08, 0.68, 0.95), vec3(0.16, 0.86, 0.58), mapPowerNorm);
    vec3 astigTint = vec3(0.98, 0.45, 0.25);
    float contour = 1.0 - smoothstep(0.0, 0.07, abs(fract(mapAstig * 5.0 + 0.5) - 0.5));
    float powerContour = 1.0 - smoothstep(0.0, 0.05, abs(fract(mapPowerNorm * 4.0 + 0.5) - 0.5));
    col = mix(col, zoneTint, 0.11);
    col = mix(col, astigTint, mapAstig * 0.36 + contour * mapAstig * 0.25);
    col += vec3(0.35, 0.88, 1.0) * powerContour * 0.09;
  }

  return clamp(col, 0.0, 1.0);
}

LensSpec buildSpecA() {
  LensSpec s;
  s.design = uDesignA;
  s.sph = uSphA;
  s.cyl = uCylA;
  s.axis = uAxisA;
  s.add = uAddA;
  s.index = uIndexA;
  s.abbe = uAbbeA;
  s.coating = uCoatingA;
  s.tintAbs = uTintAbsA;
  s.tintDensity = uTintDensityA;
  s.gradient = uGradientA;
  s.photochromic = uPhotochromicA;
  s.uvLevel = uUvLevelA;
  s.polarized = uPolarizedA;
  return s;
}

LensSpec buildSpecB() {
  LensSpec s;
  s.design = uDesignB;
  s.sph = uSphB;
  s.cyl = uCylB;
  s.axis = uAxisB;
  s.add = uAddB;
  s.index = uIndexB;
  s.abbe = uAbbeB;
  s.coating = uCoatingB;
  s.tintAbs = uTintAbsB;
  s.tintDensity = uTintDensityB;
  s.gradient = uGradientB;
  s.photochromic = uPhotochromicB;
  s.uvLevel = uUvLevelB;
  s.polarized = uPolarizedB;
  return s;
}

void main() {
  vec2 rawUv = coverUv(vUv);
  vec3 rawColor = sampleMedia(rawUv);

  float minDim = min(uResolution.x, uResolution.y);
  LensSpec specA = buildSpecA();

  float mapAstig = 0.0;
  float mapPower = 0.0;

  // MODE 0: Floating AR Physical Ophthalmic Lens Disk
  if (uViewportMode < 0.5) {
    vec2 pxOffset = (vUv - uLensCenter) * uResolution;
    float radiusPx = max(uLensRadius * minDim, 40.0);
    vec2 p = pxOffset / radiusPx; // +y is up in WebGL vUv!

    float sdf = lensBlankSdf(p);

    // Subtle soft ambient drop shadow cast just beneath the floating glass lens
    vec2 shadowP = p + vec2(-0.015, 0.028);
    float shadowSdf = lensBlankSdf(shadowP);
    float dropShadow = (1.0 - smoothstep(-0.02, 0.14, shadowSdf)) * step(0.0, sdf);
    vec3 backdrop = rawColor * (1.0 - dropShadow * 0.28);

    // Outside lens blank -> crisp real-world camera feed
    if (sdf > 0.012) {
      gl_FragColor = vec4(backdrop, 1.0);
      return;
    }

    vec3 lensCol = evaluateOpticalLens(vUv, p, specA, mapAstig, mapPower);

    // Physical polished bevel edge & high-minus concentric power rings!
    // Thicker visible bevel at high diopters & low 1.50 index; sleek thin rim at 1.74!
    float thicknessFactor = clamp((abs(specA.sph) * 0.0085 + 0.022) * (1.55 / specA.index), 0.018, 0.088);
    float bevelMask = smoothstep(-thicknessFactor, -0.003, sdf);

    // Internal refractive concentric edge rings visible on minus lenses
    if (specA.sph < -1.75) {
      float ringIntensity = clamp((abs(specA.sph) - 1.5) / 8.0, 0.0, 1.0) * (1.58 / specA.index);
      float rings = 0.5 + 0.5 * sin(sdf * 170.0);
      lensCol = mix(lensCol, lensCol * 0.85 + vec3(0.16, 0.19, 0.22), bevelMask * rings * ringIntensity * 0.45);
    }

    // Polished crystal glass rim glint (catches directional light around lens edge)
    vec2 edgeDir = normalize(p + vec2(0.0001));
    float rimLight = 0.42 + 0.58 * max(0.0, dot(edgeDir, normalize(vec2(0.45 + uTilt.x, 0.72 + uTilt.y))));
    float outerRimLine = 1.0 - smoothstep(0.0, 0.016, abs(sdf + 0.004));
    vec3 rimColor = vec3(0.84, 0.93, 1.0);
    if (specA.coating > 0.5 && specA.coating < 1.5) {
      rimColor = mix(rimColor, vec3(0.45, 0.96, 0.68), 0.35);
    } else if (specA.coating > 2.5 && specA.coating < 3.5) {
      rimColor = mix(rimColor, vec3(0.48, 0.62, 1.0), 0.45);
    }

    lensCol += rimColor * (bevelMask * 0.16 * rimLight + outerRimLine * 0.42 * rimLight);

    // Subtle crisp optical center crosshairs only when optical map is active
    if (uShowMap > 0.5) {
      float cx = (1.0 - smoothstep(0.0, 0.006, abs(p.x))) * step(abs(p.y), 0.055);
      float cy = (1.0 - smoothstep(0.0, 0.006, abs(p.y))) * step(abs(p.x), 0.055);
      lensCol = mix(lensCol, vec3(0.95, 0.98, 1.0), max(cx, cy) * 0.65);
    }

    // Anti-aliased outer edge transition
    float alpha = 1.0 - smoothstep(-0.008, 0.006, sdf);
    vec3 finalCol = mix(backdrop, lensCol, alpha);
    gl_FragColor = vec4(finalCol, 1.0);
    return;
  }

  // Normalized full-frame optical coordinates for Split & Full modes
  vec2 frameP = ((vUv - vec2(0.5)) * uResolution) / (minDim * 0.52);

  // MODE 1: Split-Screen A/B Comparison
  if (uViewportMode < 1.5) {
    vec3 rightCol = evaluateOpticalLens(vUv, frameP, specA, mapAstig, mapPower);
    vec3 leftCol;
    if (uCompareCustom > 0.5) {
      LensSpec specB = buildSpecB();
      float tmpA = 0.0;
      float tmpP = 0.0;
      leftCol = evaluateOpticalLens(vUv, frameP, specB, tmpA, tmpP);
    } else {
      leftCol = rawColor;
    }

    float edgeFeather = 1.5 / max(uResolution.x, 1.0);
    float side = smoothstep(uSplitX - edgeFeather, uSplitX + edgeFeather, vUv.x);
    vec3 outCol = mix(leftCol, rightCol, side);
    gl_FragColor = vec4(outCol, 1.0);
    return;
  }

  // MODE 2: Full-Frame Through-the-Lens View
  vec3 fullCol = evaluateOpticalLens(vUv, frameP, specA, mapAstig, mapPower);
  gl_FragColor = vec4(fullCol, 1.0);
}
`;

export interface OpticalRenderState {
  viewportMode: ViewportMode;
  lensCenter: [number, number];
  lensRadius: number;
  splitX: number;
  tilt: [number, number];
  showMap: boolean;
  mirrorX: boolean;
  activeConfig: LensConfig;
  compare: CompareReference;
}

export class OpticalWebGLRenderer {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private texture: WebGLTexture;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private startTime = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      throw new Error('WebGL bu tarayıcıda desteklenmiyor.');
    }

    this.gl = gl;
    this.program = this.createProgram(VERTEX_SHADER_SOURCE, FRAGMENT_SHADER_SOURCE);
    this.gl.useProgram(this.program);

    // Full-screen quad
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(this.program, 'aPosition');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    // Media texture
    const tex = gl.createTexture();
    if (!tex) throw new Error('WebGL doku oluşturulamadı.');
    this.texture = tex;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    // Initialize 1x1 dark pixel so texture is complete before first media frame
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([12, 16, 24, 255])
    );

    const uniformNames = [
      'uTexture',
      'uResolution',
      'uMediaResolution',
      'uMirrorX',
      'uViewportMode',
      'uLensCenter',
      'uLensRadius',
      'uSplitX',
      'uTilt',
      'uShowMap',
      'uTime',
      'uDesignA',
      'uSphA',
      'uCylA',
      'uAxisA',
      'uAddA',
      'uIndexA',
      'uAbbeA',
      'uCoatingA',
      'uTintAbsA',
      'uTintDensityA',
      'uGradientA',
      'uPhotochromicA',
      'uUvLevelA',
      'uPolarizedA',
      'uCompareCustom',
      'uDesignB',
      'uSphB',
      'uCylB',
      'uAxisB',
      'uAddB',
      'uIndexB',
      'uAbbeB',
      'uCoatingB',
      'uTintAbsB',
      'uTintDensityB',
      'uGradientB',
      'uPhotochromicB',
      'uUvLevelB',
      'uPolarizedB',
    ];

    for (const name of uniformNames) {
      this.uniforms[name] = gl.getUniformLocation(this.program, name);
    }
  }

  private compileShader(type: number, source: string): WebGLShader {
    const shader = this.gl.createShader(type);
    if (!shader) throw new Error('Shader oluşturulamadı.');
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      const info = this.gl.getShaderInfoLog(shader);
      this.gl.deleteShader(shader);
      throw new Error(`Shader derleme hatası: ${info ?? 'bilinmeyen hata'}`);
    }
    return shader;
  }

  private createProgram(vsSource: string, fsSource: string): WebGLProgram {
    const vs = this.compileShader(this.gl.VERTEX_SHADER, vsSource);
    const fs = this.compileShader(this.gl.FRAGMENT_SHADER, fsSource);
    const program = this.gl.createProgram();
    if (!program) throw new Error('WebGL program oluşturulamadı.');
    this.gl.attachShader(program, vs);
    this.gl.attachShader(program, fs);
    this.gl.linkProgram(program);
    if (!this.gl.getProgramParameter(program, this.gl.LINK_STATUS)) {
      const info = this.gl.getProgramInfoLog(program);
      throw new Error(`WebGL program bağlama hatası: ${info ?? 'bilinmeyen hata'}`);
    }
    return program;
  }

  public uploadMedia(source: HTMLVideoElement | HTMLImageElement): { width: number; height: number } {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    if (source instanceof HTMLVideoElement) {
      return { width: source.videoWidth || 1280, height: source.videoHeight || 720 };
    }
    return { width: source.naturalWidth || 1280, height: source.naturalHeight || 720 };
  }

  private setLensUniforms(suffix: 'A' | 'B', cfg: LensConfig): void {
    const gl = this.gl;
    const designInfo = getDesignInfo(cfg.design);
    const coatingInfo = getCoatingInfo(cfg.coating);
    const tintInfo = getTintInfo(cfg.tint);
    const indexInfo = getIndexInfo(cfg.index);

    gl.uniform1f(this.uniforms[`uDesign${suffix}`], designInfo.shaderId);
    gl.uniform1f(this.uniforms[`uSph${suffix}`], cfg.sph);
    gl.uniform1f(this.uniforms[`uCyl${suffix}`], cfg.cyl);
    gl.uniform1f(this.uniforms[`uAxis${suffix}`], cfg.axis);
    gl.uniform1f(this.uniforms[`uAdd${suffix}`], cfg.add);
    gl.uniform1f(this.uniforms[`uIndex${suffix}`], cfg.index);
    gl.uniform1f(this.uniforms[`uAbbe${suffix}`], indexInfo.abbe);
    gl.uniform1f(this.uniforms[`uCoating${suffix}`], coatingInfo.shaderId);
    gl.uniform3f(
      this.uniforms[`uTintAbs${suffix}`],
      tintInfo.absorptionRgb[0],
      tintInfo.absorptionRgb[1],
      tintInfo.absorptionRgb[2]
    );
    gl.uniform1f(
      this.uniforms[`uTintDensity${suffix}`],
      cfg.tint === 'clear' ? 0 : cfg.tintDensity
    );
    gl.uniform1f(this.uniforms[`uGradient${suffix}`], cfg.gradientTint ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms[`uPhotochromic${suffix}`], cfg.photochromic ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms[`uUvLevel${suffix}`], cfg.uvLevel);
    gl.uniform1f(this.uniforms[`uPolarized${suffix}`], cfg.polarized ? 1.0 : 0.0);
  }

  public render(
    canvasWidth: number,
    canvasHeight: number,
    mediaWidth: number,
    mediaHeight: number,
    state: OpticalRenderState
  ): void {
    const gl = this.gl;
    gl.viewport(0, 0, canvasWidth, canvasHeight);
    gl.useProgram(this.program);

    gl.uniform1i(this.uniforms.uTexture, 0);
    gl.uniform2f(this.uniforms.uResolution, canvasWidth, canvasHeight);
    gl.uniform2f(this.uniforms.uMediaResolution, mediaWidth, mediaHeight);
    gl.uniform1f(this.uniforms.uMirrorX, state.mirrorX ? 1.0 : 0.0);

    const modeNum = state.viewportMode === 'ar_lens' ? 0 : state.viewportMode === 'split' ? 1 : 2;
    gl.uniform1f(this.uniforms.uViewportMode, modeNum);
    gl.uniform2f(this.uniforms.uLensCenter, state.lensCenter[0], state.lensCenter[1]);
    gl.uniform1f(this.uniforms.uLensRadius, state.lensRadius);
    gl.uniform1f(this.uniforms.uSplitX, state.splitX);
    gl.uniform2f(this.uniforms.uTilt, state.tilt[0], state.tilt[1]);
    gl.uniform1f(this.uniforms.uShowMap, state.showMap ? 1.0 : 0.0);
    gl.uniform1f(this.uniforms.uTime, (performance.now() - this.startTime) * 0.001);

    this.setLensUniforms('A', state.activeConfig);

    const hasCustomCompare = state.compare.mode === 'custom' && Boolean(state.compare.config);
    gl.uniform1f(this.uniforms.uCompareCustom, hasCustomCompare ? 1.0 : 0.0);
    if (hasCustomCompare && state.compare.config) {
      this.setLensUniforms('B', state.compare.config);
    } else {
      this.setLensUniforms('B', state.activeConfig);
    }

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  public dispose(): void {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteProgram(this.program);
  }
}
