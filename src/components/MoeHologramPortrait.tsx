import { useEffect, useRef, useState } from 'react';
import moeMemojiImg from '../assets/images/moe_rb_wayfarer_tux_1798882771215.jpg';
import { getTtsSpeechLevel } from '../services/audioAlerts';
import {
  getMoePoseSrc,
  getTimeOfDayStudioMood,
  SPONTANEOUS_POSES,
  useMoeWardrobe,
  type MoePoseId,
} from '../services/moeWardrobe';

export const MOE_MEMOJI_SRC = moeMemojiImg;
export const MOE_HOLOGRAM_SRC = moeMemojiImg;

export type MoeLivingMood = 'idle' | 'listening' | 'thinking' | 'speaking' | 'happy' | 'alert';
export type MoeReactionKind = 'wink' | 'smile' | 'nod' | 'wave';

interface MoeHologramPortraitProps {
  isSpeaking: boolean;
  levelRef: React.RefObject<number>;
  getSpeechLevel?: () => number;
  mode: 'assistant' | 'screener';
  mood?: MoeLivingMood;
  pose?: MoePoseId | null;
  autoPose?: boolean;
  reactionSignal?: { kind: MoeReactionKind; seq: number } | null;
  interactiveGaze?: boolean;
  seamless?: boolean;
  outfitSrc?: string;
  objectPositionY?: number;
  onImageError?: () => void;
  className?: string;
}

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vScreenUv;
void main() {
  vScreenUv = aPos * 0.5 + 0.5;
  vScreenUv.y = 1.0 - vScreenUv.y;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Real-time WebGL Biomimetic Human Movement, Seamless Frameless Cutout & 365-Day Luxury Couture Engine:
// - Seamless spatial cutout keys out the #191B1E studio backdrop & feathers the base so M.O.E. floats framelessly
// - Pseudo-3D cylindrical face-dome perspective parallax (natural human head turns with ZERO spinning)
// - Asymmetric biomimetic blinking (fast close / smooth slow open) + Duchenne cheek-lift smile
// - Slow natural shoulder weight shifts + asymmetric inhale/exhale/pause breathing + attentive listening nods
// - Garment-only luxury couture WebGL colorway & velvet/silk sheen shader (never touches face, skin, or Ray-Bans)
// - Dual-layer polarized skylight reflection gliding authentically across Ray-Ban G-15 lenses
const FRAG_SRC = `
precision highp float;

varying vec2 vScreenUv;

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uMix;
uniform vec2 uCanvasSize;
uniform vec2 uImageSize;
uniform float uObjectPosY;
uniform float uTime;
uniform float uBreath;
uniform float uWeightShift;
uniform float uMouthOpen;
uniform float uMouthWidth;
uniform float uSpeechEnergy;
uniform float uBlinkL;
uniform float uBlinkR;
uniform vec2 uGaze;
uniform float uBrowLift;
uniform float uSmile;
uniform vec2 uHeadOffset;
uniform float uHeadTilt;
uniform vec3 uRimTint;
uniform vec3 uGarmentTint;
uniform float uGarmentTintStrength;
uniform float uGarmentSheen;
uniform float uShadesActive;
uniform float uScreenerMode;
uniform float uSeamless;
uniform float uReducedMotion;

vec3 samplePortrait(vec2 sampleUv) {
  vec2 clamped = clamp(sampleUv, 0.001, 0.999);
  vec3 colA = texture2D(uTexA, clamped).rgb;
  if (uMix <= 0.001) return colA;
  vec3 colB = texture2D(uTexB, clamped).rgb;
  return mix(colA, colB, uMix);
}

void main() {
  float canvasAspect = uCanvasSize.x / max(1.0, uCanvasSize.y);
  float imageAspect = uImageSize.x / max(1.0, uImageSize.y);

  vec2 uv = vScreenUv;
  if (canvasAspect > imageAspect) {
    float visibleH = imageAspect / canvasAspect;
    uv.y = (1.0 - visibleH) * uObjectPosY + vScreenUv.y * visibleH;
  } else {
    float visibleW = canvasAspect / imageAspect;
    uv.x = (1.0 - visibleW) * 0.5 + vScreenUv.x * visibleW;
  }

  // Biomimetic human head-turn 3D dome parallax, chest breathing & relaxed shoulder weight shift
  if (uReducedMotion < 0.5) {
    float shoulderMask = smoothstep(0.62, 0.92, uv.y);
    float headMask = 1.0 - smoothstep(0.60, 0.84, uv.y);
    // Cylindrical 3D facial dome depth: nose/Ray-Ban bridge shifts more than outer edges on head turns
    float faceDome = exp(-pow((uv.x - 0.50) / 0.21, 2.0) - pow((uv.y - 0.46) / 0.23, 2.0));

    float chestRise = uBreath * 0.0040 * (0.42 + 0.58 * shoulderMask);
    float shoulderSway = uWeightShift * 0.0048 * shoulderMask;
    float headDriftX = uHeadOffset.x * (0.30 + 0.70 * headMask) + shoulderSway * 0.55;
    float headDriftY = uHeadOffset.y * (0.32 + 0.68 * headMask);

    // Subtle 3D perspective turn across the face dome
    vec2 domeParallax = vec2(uHeadOffset.x * 0.58 + uGaze.x * 0.0055, uHeadOffset.y * 0.45 + uGaze.y * 0.0032) * faceDome;

    vec2 centered = uv - vec2(0.50, 0.50);
    float tilt = clamp(uHeadTilt, -0.026, 0.026) * (0.28 + 0.72 * headMask);
    float ct = cos(tilt);
    float st = sin(tilt);
    centered = vec2(centered.x * ct - centered.y * st, centered.x * st + centered.y * ct);

    float microZoom = 1.0 - uBreath * 0.0030 - uSpeechEnergy * 0.0042 - uSmile * 0.0036;
    centered *= microZoom;
    uv = centered + vec2(0.50 + headDriftX + domeParallax.x, 0.50 + chestRise + headDriftY + domeParallax.y);
  }

  // Natural eyebrow lift micro-expression
  if (uBrowLift > 0.005 && uReducedMotion < 0.5) {
    float browL = exp(-pow((uv.x - 0.408) / 0.068, 2.0) - pow((uv.y - 0.372) / 0.028, 2.0));
    float browR = exp(-pow((uv.x - 0.592) / 0.068, 2.0) - pow((uv.y - 0.372) / 0.028, 2.0));
    uv.y += (browL + browR) * uBrowLift * 0.0075;
  }

  // Natural eye micro-saccades softly visible behind Ray-Ban G-15 lenses
  if (uReducedMotion < 0.5) {
    float pupilL = exp(-pow((uv.x - 0.408) / 0.030, 2.0) - pow((uv.y - 0.440) / 0.024, 2.0));
    float pupilR = exp(-pow((uv.x - 0.592) / 0.030, 2.0) - pow((uv.y - 0.440) / 0.024, 2.0));
    float pupilMask = clamp(pupilL + pupilR, 0.0, 1.0);
    uv -= uGaze * vec2(0.0070, 0.0044) * pupilMask;
  }

  // Calibrated Memoji mouth geometry + authentic Duchenne cheek lift on smile
  float mouthCenterX = 0.500;
  float mouthHalfW = 0.088;
  float dx = (uv.x - mouthCenterX) / mouthHalfW;
  float dx2 = dx * dx;
  float horizEnv = max(0.0, 1.0 - dx2);
  float horizCurve = pow(horizEnv, 0.72);

  if (uSmile > 0.01 && uReducedMotion < 0.5) {
    float cornerL = exp(-pow((uv.x - 0.420) / 0.042, 2.0) - pow((uv.y - 0.584) / 0.034, 2.0));
    float cornerR = exp(-pow((uv.x - 0.580) / 0.042, 2.0) - pow((uv.y - 0.584) / 0.034, 2.0));
    float cheekL = exp(-pow((uv.x - 0.395) / 0.056, 2.0) - pow((uv.y - 0.515) / 0.042, 2.0));
    float cheekR = exp(-pow((uv.x - 0.605) / 0.056, 2.0) - pow((uv.y - 0.515) / 0.042, 2.0));
    uv.y += (cornerL + cornerR) * uSmile * 0.0072 + (cheekL + cheekR) * uSmile * 0.0042;
  }

  float partY = 0.5855 + 0.009 * horizEnv;
  float openAmt = uMouthOpen * (uReducedMotion < 0.5 ? 1.0 : 0.25);
  float lowerDrop = openAmt * 0.042 * horizCurve;
  float upperLift = openAmt * 0.007 * horizCurve;

  float upperEdge = partY - upperLift;
  float lowerEdge = partY + lowerDrop;

  vec2 sampleUv = uv;
  float cavityMask = 0.0;

  if (openAmt > 0.008) {
    float widthScale = 1.0 + (uMouthWidth - 0.5) * 0.14 * openAmt;
    float cornerMask = exp(-pow((uv.x - mouthCenterX) / 0.125, 2.0)) * exp(-pow((uv.y - partY) / 0.068, 2.0));
    sampleUv.x = mouthCenterX + (sampleUv.x - mouthCenterX) / mix(1.0, widthScale, cornerMask);

    if (uv.y >= upperEdge && uv.y <= lowerEdge && horizEnv > 0.025) {
      float edgeSoft = smoothstep(0.025, 0.24, horizEnv);
      float topSoft = smoothstep(upperEdge, upperEdge + 0.0045, uv.y);
      float botSoft = 1.0 - smoothstep(lowerEdge - 0.0055, lowerEdge, uv.y);
      cavityMask = edgeSoft * topSoft * botSoft;
    }

    if (uv.y > lowerEdge) {
      float distBelow = uv.y - lowerEdge;
      float chinFalloff = exp(-distBelow / 0.088);
      float jawWidth = exp(-pow((uv.x - mouthCenterX) / 0.165, 2.0));
      sampleUv.y = uv.y - lowerDrop * chinFalloff * jawWidth;
    } else if (uv.y < upperEdge) {
      float distAbove = upperEdge - uv.y;
      float noseFalloff = exp(-distAbove / 0.040);
      float lipWidth = exp(-pow((uv.x - mouthCenterX) / 0.125, 2.0));
      sampleUv.y = uv.y + upperLift * noseFalloff * lipWidth;
    }
  }

  vec3 rawCol = samplePortrait(sampleUv);
  vec3 col = rawCol;

  // 365-Day Couture Garment-Only Colorway & Velvet/Silk Sheen Shader
  // Strictly isolated below the neck/chin while protecting skin tones and the #191B1E studio backdrop
  if (uGarmentTintStrength > 0.01) {
    float belowCollar = smoothstep(0.660, 0.735, uv.y);
    float neckOval = exp(-pow((uv.x - 0.50) / 0.084, 2.0) - pow((uv.y - 0.680) / 0.072, 2.0));
    float bgDist = length(rawCol - vec3(0.098, 0.106, 0.118));
    float notBg = smoothstep(0.028, 0.095, bgDist);
    float warmSkin = smoothstep(0.14, 0.25, rawCol.r - rawCol.b) * smoothstep(0.32, 0.52, rawCol.r);
    float whiteCollar = smoothstep(0.76, 0.90, min(rawCol.r, min(rawCol.g, rawCol.b)));
    float garmentMask = clamp(
      belowCollar * (1.0 - neckOval * 0.94) * notBg * (1.0 - warmSkin * 0.88) * (1.0 - whiteCollar * 0.78),
      0.0,
      1.0
    );

    if (garmentMask > 0.005) {
      float luma = dot(rawCol, vec3(0.299, 0.587, 0.114));
      vec3 dyed = uGarmentTint * (0.24 + luma * 1.32);
      vec3 blended = mix(col, dyed, uGarmentTintStrength * garmentMask);
      float shoulderKey = exp(-pow((uv.x - 0.34) / 0.24, 2.0) - pow((uv.y - 0.78) / 0.16, 2.0))
        + 0.65 * exp(-pow((uv.x - 0.66) / 0.24, 2.0) - pow((uv.y - 0.80) / 0.16, 2.0));
      vec3 sheenHighlight = mix(vec3(1.0), uGarmentTint + vec3(0.25), 0.55) * shoulderKey * uGarmentSheen * (0.35 + luma) * garmentMask;
      col = blended + sheenHighlight * 0.24;
    }
  }

  if (cavityMask > 0.004) {
    float relY = (uv.y - upperEdge) / max(0.001, lowerEdge - upperEdge);
    vec3 cavityCol = vec3(0.065, 0.022, 0.024);

    float teethX = smoothstep(0.84, 0.18, abs(dx));
    float teethTop = smoothstep(0.02, 0.12, relY);
    float teethBot = 1.0 - smoothstep(0.24, 0.44, relY);
    float teethMask = teethX * teethTop * teethBot * smoothstep(0.14, 0.34, openAmt);
    vec3 teethCol = vec3(0.92, 0.91, 0.89) * (0.90 + 0.10 * (1.0 - abs(dx)));
    cavityCol = mix(cavityCol, teethCol, teethMask * 0.88);

    float tongueX = smoothstep(0.68, 0.0, abs(dx));
    float tongueY = smoothstep(0.54, 0.88, relY);
    vec3 tongueCol = vec3(0.46, 0.16, 0.18);
    cavityCol = mix(cavityCol, tongueCol, tongueX * tongueY * 0.65);

    float topShadow = smoothstep(0.0, 0.24, relY);
    cavityCol *= (0.48 + 0.52 * topShadow);

    col = mix(col, cavityCol, cavityMask * 0.95);
  }

  // Biomimetic eyelid blinking (subtly visible behind G-15 Ray-Ban lenses)
  if ((uBlinkL > 0.01 || uBlinkR > 0.01) && uReducedMotion < 0.5) {
    vec2 eyeL = vec2(0.408, 0.440);
    vec2 eyeR = vec2(0.592, 0.440);
    vec2 eyeRad = vec2(0.042, 0.026);

    float dL = length((uv - eyeL) / eyeRad);
    float dR = length((uv - eyeR) / eyeRad);
    float maskL = (1.0 - smoothstep(0.62, 1.0, dL)) * uBlinkL;
    float maskR = (1.0 - smoothstep(0.62, 1.0, dR)) * uBlinkR;
    float eyeMask = max(maskL, maskR);

    if (eyeMask > 0.005) {
      vec3 skinCol = samplePortrait(vec2(0.50, 0.34)) * (uShadesActive > 0.5 ? 0.30 : 0.92);
      float lidL = exp(-pow((uv.y - 0.446) / 0.0042, 2.0)) * maskL;
      float lidR = exp(-pow((uv.y - 0.446) / 0.0042, 2.0)) * maskR;
      float lidLine = max(lidL, lidR);
      vec3 closedEye = mix(skinCol, vec3(0.06, 0.05, 0.05), lidLine * 0.72);
      float opacity = uShadesActive > 0.5 ? 0.52 : 0.94;
      col = mix(col, closedEye, eyeMask * opacity);
    }
  }

  // Authentic dual-layer Ray-Ban G-15 polarized skylight reflection reacting to head turn & tilt
  if (uReducedMotion < 0.5) {
    float glassL = exp(-pow((uv.x - 0.406) / 0.080, 2.0) - pow((uv.y - 0.442) / 0.050, 2.0));
    float glassR = exp(-pow((uv.x - 0.594) / 0.080, 2.0) - pow((uv.y - 0.442) / 0.050, 2.0));
    float glassMask = clamp(glassL + glassR, 0.0, 1.0);
    float sweep = fract(uTime * 0.065 + uGaze.x * 0.26 + uHeadOffset.x * 3.5);
    float glintPrimary = exp(-pow(((uv.x + uv.y * 0.52) - (0.30 + sweep * 0.78)) / 0.036, 2.0));
    float glintHorizon = exp(-pow((uv.y - (0.422 + uGaze.y * 0.015)) / 0.014, 2.0)) * 0.45;
    float sheenPower = (uShadesActive > 0.5 ? 0.125 : 0.045) + uSpeechEnergy * 0.032;
    col += vec3(0.90, 0.97, 0.96) * glassMask * (glintPrimary + glintHorizon) * sheenPower;
  }

  // Seamless frameless cutout: dissolve the #191B1E studio backdrop & softly feather shoulders/edges
  float finalAlpha = 1.0;
  if (uSeamless > 0.5) {
    // Sample backdrop reference from upper-left corner of current portrait for exact background match
    vec3 bgRef = samplePortrait(vec2(0.06, 0.06));
    float bgDist = length(rawCol - bgRef);
    float bgDistDefault = length(rawCol - vec3(0.098, 0.106, 0.118));
    float minBgDist = min(bgDist, bgDistDefault);

    // Protect core head, hair, Ray-Ban shades & central chest so dark tailored fabric stays 100% solid
    float headCore = 1.0 - smoothstep(0.68, 1.05, length((uv - vec2(0.50, 0.43)) / vec2(0.24, 0.27)));
    float torsoCore = 1.0 - smoothstep(0.72, 1.06, length((uv - vec2(0.50, 0.88)) / vec2(0.32, 0.28)));
    float coreProtect = clamp(max(headCore, torsoCore), 0.0, 1.0);

    float fgFromKey = smoothstep(0.022, 0.072, minBgDist);
    float cutoutAlpha = max(fgFromKey, coreProtect * smoothstep(0.008, 0.028, minBgDist));

    // Silky edge feathering + atmospheric lower-torso melt so there is zero frame or box seam
    float edgeX = smoothstep(0.01, 0.13, vScreenUv.x) * smoothstep(0.99, 0.87, vScreenUv.x);
    float edgeTop = smoothstep(0.01, 0.09, vScreenUv.y);
    float bottomMelt = smoothstep(0.99, 0.76, vScreenUv.y);
    finalAlpha = clamp(cutoutAlpha * edgeX * edgeTop * bottomMelt, 0.0, 1.0);

    // Subtle spatial rim light along M.O.E.'s outer silhouette when speaking/active
    vec3 rimColor = uScreenerMode > 0.5
      ? vec3(1.0, 0.62, 0.08)
      : mix(uRimTint, vec3(0.35, 0.78, 0.98), uSpeechEnergy * 0.72);
    float silhouetteRim = smoothstep(0.15, 0.72, finalAlpha) * (1.0 - smoothstep(0.72, 0.98, finalAlpha));
    col += rimColor * silhouetteRim * (0.14 + uSpeechEnergy * 0.34);
  } else {
    vec3 rimColor = uScreenerMode > 0.5
      ? vec3(1.0, 0.62, 0.08)
      : mix(uRimTint, vec3(0.35, 0.78, 0.98), uSpeechEnergy * 0.65);
    float edgeDist = length((vScreenUv - vec2(0.5, 0.5)) * vec2(1.0, 1.0));
    float rimGlow = smoothstep(0.36, 0.54, edgeDist) * (0.065 + uSpeechEnergy * 0.13);
    col += rimColor * rimGlow;
  }

  vec3 outCol = clamp(col, 0.0, 1.0);
  gl_FragColor = vec4(outCol * finalAlpha, finalAlpha);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('MoeMemoji shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function reactionToPose(kind: MoeReactionKind): MoePoseId {
  switch (kind) {
    case 'wave':
      return 'wave';
    case 'wink':
      return 'peace';
    case 'smile':
      return 'thumbsup';
    case 'nod':
      return 'glasses';
  }
}

interface SpringState {
  value: number;
  velocity: number;
}

function stepSpring(s: SpringState, target: number, stiffness: number, damping: number, dt: number): number {
  const force = (target - s.value) * stiffness;
  s.velocity = (s.velocity + force * dt) * Math.exp(-damping * dt);
  s.value += s.velocity * dt;
  return s.value;
}

export function MoeHologramPortrait({
  isSpeaking,
  levelRef,
  getSpeechLevel,
  mode,
  mood = 'idle',
  pose = null,
  autoPose = true,
  reactionSignal = null,
  interactiveGaze = true,
  seamless = true,
  outfitSrc,
  objectPositionY = 0.38,
  onImageError,
  className = '',
}: MoeHologramPortraitProps) {
  const { outfit } = useMoeWardrobe();
  const baseOutfitSrc = outfitSrc || outfit.src || MOE_MEMOJI_SRC;

  const [temporaryPose, setTemporaryPose] = useState<MoePoseId | null>(null);
  const spontaneousIdxRef = useRef(0);

  // Trigger matching real Memoji pose whenever user taps or triggers a reaction
  useEffect(() => {
    if (!reactionSignal) return;
    const target = reactionToPose(reactionSignal.kind);
    setTemporaryPose(target);
    const timer = window.setTimeout(() => {
      setTemporaryPose((prev) => (prev === target ? null : prev));
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [reactionSignal]);

  // Organic non-repeating autonomous pose rhythm when idle
  useEffect(() => {
    if (!autoPose || (pose && pose !== 'outfit') || isSpeaking || mood === 'thinking') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    if (reduced) return;

    let cancelled = false;
    let nextTimer = 0;
    let holdTimer = 0;

    const scheduleNext = () => {
      const waitMs = 12500 + Math.random() * 7500;
      nextTimer = window.setTimeout(() => {
        if (cancelled) return;
        const nextPose = SPONTANEOUS_POSES[spontaneousIdxRef.current % SPONTANEOUS_POSES.length];
        spontaneousIdxRef.current += 1;
        setTemporaryPose(nextPose);
        holdTimer = window.setTimeout(() => {
          if (cancelled) return;
          setTemporaryPose((prev) => (prev === nextPose ? null : prev));
          scheduleNext();
        }, 3100 + Math.random() * 900);
      }, waitMs);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      window.clearTimeout(nextTimer);
      window.clearTimeout(holdTimer);
    };
  }, [autoPose, pose, isSpeaking, mood]);

  const effectivePose: MoePoseId =
    pose && pose !== 'outfit'
      ? pose
      : isSpeaking
        ? 'outfit'
        : mood === 'thinking'
          ? 'thinking'
          : temporaryPose || 'outfit';

  const activeSrc = getMoePoseSrc(effectivePose, baseOutfitSrc);
  const isShowingDailyCouture = effectivePose === 'outfit';
  const shadesActive = isShowingDailyCouture;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glRef = useRef<WebGLRenderingContext | null>(null);
  const texARef = useRef<WebGLTexture | null>(null);
  const texBRef = useRef<WebGLTexture | null>(null);
  const imgSizeRef = useRef<{ w: number; h: number }>({ w: 1024, h: 1024 });
  const currentLoadedImgRef = useRef<HTMLImageElement | null>(null);
  const currentLoadedSrcRef = useRef<string>('');
  const crossfadeRef = useRef<{ active: boolean; progress: number; pendingImg: HTMLImageElement | null }>({
    active: false,
    progress: 0,
    pendingImg: null,
  });

  const [useFallback2D, setUseFallback2D] = useState(false);

  const isSpeakingRef = useRef(isSpeaking);
  const modeRef = useRef(mode);
  const moodRef = useRef<MoeLivingMood>(mood);
  const poseRef = useRef<MoePoseId>(effectivePose);
  const shadesRef = useRef<boolean>(shadesActive);
  const garmentStyleRef = useRef<{
    rgb: [number, number, number];
    strength: number;
    sheen: number;
  }>({
    rgb: outfit.garmentTint,
    strength: isShowingDailyCouture ? outfit.garmentTintStrength : 0,
    sheen: isShowingDailyCouture ? outfit.garmentSheen : 0,
  });
  const getSpeechLevelRef = useRef(getSpeechLevel);
  const objectPosYRef = useRef(objectPositionY);
  const interactiveGazeRef = useRef(interactiveGaze);
  const seamlessRef = useRef(seamless);

  const pointerGazeRef = useRef<{ x: number; y: number; lastInputAt: number }>({
    x: 0,
    y: 0,
    lastInputAt: 0,
  });

  const activeReactionRef = useRef<{ kind: MoeReactionKind; startAt: number } | null>(null);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
  }, [isSpeaking]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    poseRef.current = effectivePose;
  }, [effectivePose]);

  useEffect(() => {
    shadesRef.current = shadesActive;
  }, [shadesActive]);

  useEffect(() => {
    garmentStyleRef.current = {
      rgb: outfit.garmentTint,
      strength: isShowingDailyCouture ? outfit.garmentTintStrength : 0,
      sheen: isShowingDailyCouture ? outfit.garmentSheen : 0,
    };
  }, [outfit.garmentTint, outfit.garmentTintStrength, outfit.garmentSheen, isShowingDailyCouture]);

  useEffect(() => {
    getSpeechLevelRef.current = getSpeechLevel;
  }, [getSpeechLevel]);

  useEffect(() => {
    objectPosYRef.current = objectPositionY;
  }, [objectPositionY]);

  useEffect(() => {
    seamlessRef.current = seamless;
  }, [seamless]);

  useEffect(() => {
    interactiveGazeRef.current = interactiveGaze;
  }, [interactiveGaze]);

  useEffect(() => {
    if (!reactionSignal) return;
    activeReactionRef.current = {
      kind: reactionSignal.kind,
      startAt: performance.now(),
    };
  }, [reactionSignal]);

  // Global pointer/touch + iPhone gyro tilt parallax
  useEffect(() => {
    if (!interactiveGaze) return;

    const handlePointerMove = (e: PointerEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.44;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / Math.max(180, window.innerWidth * 0.42)));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / Math.max(180, window.innerHeight * 0.42)));
      pointerGazeRef.current = { x: nx, y: ny, lastInputAt: performance.now() };
    };

    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
      const nx = Math.max(-1, Math.min(1, e.gamma / 30));
      const ny = Math.max(-1, Math.min(1, (e.beta - 45) / 34));
      pointerGazeRef.current = { x: nx, y: ny, lastInputAt: performance.now() };
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('deviceorientation', handleOrientation, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [interactiveGaze]);

  // Smooth GPU dual-texture crossfade on outfit or pose swap
  useEffect(() => {
    const gl = glRef.current;
    const texA = texARef.current;
    const texB = texBRef.current;
    if (!gl || !texA || !texB || useFallback2D) return;
    if (currentLoadedSrcRef.current === activeSrc) return;

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled || !glRef.current || !texARef.current || !texBRef.current) return;
      imgSizeRef.current = { w: img.naturalWidth || 1024, h: img.naturalHeight || 1024 };

      if (!currentLoadedImgRef.current) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texA);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        currentLoadedImgRef.current = img;
        currentLoadedSrcRef.current = activeSrc;
        crossfadeRef.current = { active: false, progress: 0, pendingImg: null };
      } else {
        if (crossfadeRef.current.active && crossfadeRef.current.pendingImg) {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, texA);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, crossfadeRef.current.pendingImg);
          currentLoadedImgRef.current = crossfadeRef.current.pendingImg;
        }
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, texB);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        currentLoadedSrcRef.current = activeSrc;
        crossfadeRef.current = { active: true, progress: 0, pendingImg: img };
      }
    };
    img.onerror = () => {
      if (!cancelled) onImageError?.();
    };
    img.src = activeSrc;

    return () => {
      cancelled = true;
    };
  }, [activeSrc, useFallback2D, onImageError]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      setUseFallback2D(true);
      return;
    }
    glRef.current = gl;

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vert || !frag) {
      setUseFallback2D(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setUseFallback2D(true);
      return;
    }
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('MoeMemoji link error:', gl.getProgramInfoLog(program));
      setUseFallback2D(true);
      return;
    }
    gl.useProgram(program);

    const posBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const initTex = (unit: number) => {
      const tex = gl.createTexture();
      gl.activeTexture(unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([25, 27, 30, 255])
      );
      return tex;
    };

    const texA = initTex(gl.TEXTURE0);
    const texB = initTex(gl.TEXTURE1);
    texARef.current = texA;
    texBRef.current = texB;

    gl.uniform1i(gl.getUniformLocation(program, 'uTexA'), 0);
    gl.uniform1i(gl.getUniformLocation(program, 'uTexB'), 1);

    const uMix = gl.getUniformLocation(program, 'uMix');
    const uCanvasSize = gl.getUniformLocation(program, 'uCanvasSize');
    const uImageSize = gl.getUniformLocation(program, 'uImageSize');
    const uObjectPosY = gl.getUniformLocation(program, 'uObjectPosY');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uBreath = gl.getUniformLocation(program, 'uBreath');
    const uWeightShift = gl.getUniformLocation(program, 'uWeightShift');
    const uMouthOpen = gl.getUniformLocation(program, 'uMouthOpen');
    const uMouthWidth = gl.getUniformLocation(program, 'uMouthWidth');
    const uSpeechEnergy = gl.getUniformLocation(program, 'uSpeechEnergy');
    const uBlinkL = gl.getUniformLocation(program, 'uBlinkL');
    const uBlinkR = gl.getUniformLocation(program, 'uBlinkR');
    const uGaze = gl.getUniformLocation(program, 'uGaze');
    const uBrowLift = gl.getUniformLocation(program, 'uBrowLift');
    const uSmile = gl.getUniformLocation(program, 'uSmile');
    const uHeadOffset = gl.getUniformLocation(program, 'uHeadOffset');
    const uHeadTilt = gl.getUniformLocation(program, 'uHeadTilt');
    const uRimTint = gl.getUniformLocation(program, 'uRimTint');
    const uGarmentTint = gl.getUniformLocation(program, 'uGarmentTint');
    const uGarmentTintStrength = gl.getUniformLocation(program, 'uGarmentTintStrength');
    const uGarmentSheen = gl.getUniformLocation(program, 'uGarmentSheen');
    const uShadesActive = gl.getUniformLocation(program, 'uShadesActive');
    const uScreenerMode = gl.getUniformLocation(program, 'uScreenerMode');
    const uSeamless = gl.getUniformLocation(program, 'uSeamless');
    const uReducedMotion = gl.getUniformLocation(program, 'uReducedMotion');

    let imageLoaded = false;
    let disposed = false;

    const initialSrc = activeSrc;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (disposed) return;
      imgSizeRef.current = { w: img.naturalWidth || 1024, h: img.naturalHeight || 1024 };
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texA);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      currentLoadedImgRef.current = img;
      currentLoadedSrcRef.current = initialSrc;
      imageLoaded = true;
    };
    img.onerror = () => {
      if (!disposed) onImageError?.();
    };
    img.src = initialSrc;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
    const rimMood = getTimeOfDayStudioMood();

    let rafId = 0;
    const startMs = performance.now();
    let lastFrameMs = startMs;

    // Critically damped spring states for organic human physics
    const gazeXSpring: SpringState = { value: 0, velocity: 0 };
    const gazeYSpring: SpringState = { value: 0, velocity: 0 };
    const headXSpring: SpringState = { value: 0, velocity: 0 };
    const headYSpring: SpringState = { value: 0, velocity: 0 };
    const headTiltSpring: SpringState = { value: 0, velocity: 0 };
    const weightShiftSpring: SpringState = { value: 0, velocity: 0 };
    const browSpring: SpringState = { value: 0, velocity: 0 };
    const smileSpring: SpringState = { value: 0, velocity: 0 };

    // Smoothly interpolated garment tint so switching days blends like silk
    const tintR: SpringState = { value: garmentStyleRef.current.rgb[0], velocity: 0 };
    const tintG: SpringState = { value: garmentStyleRef.current.rgb[1], velocity: 0 };
    const tintB: SpringState = { value: garmentStyleRef.current.rgb[2], velocity: 0 };
    const tintStr: SpringState = { value: garmentStyleRef.current.strength, velocity: 0 };
    const tintSheen: SpringState = { value: garmentStyleRef.current.sheen, velocity: 0 };

    let smoothOpen = 0;
    let smoothWidth = 0.5;
    let smoothEnergy = 0;

    // Biomimetic blink, saccade, posture & shoulder weight-shift schedulers
    let nextBlinkAt = startMs + 2200 + Math.random() * 2400;
    let blinkStartAt = -1;
    let blinkIsHalf = false;
    let doubleBlinkPending = false;
    let nextSaccadeAt = startMs + 1900;
    let nextPostureAt = startMs + 3200;
    let nextWeightAt = startMs + 6000;
    let nextListenNodAt = startMs + 4200;
    let listenNodStartAt = -1;

    let idleGazeX = 0;
    let idleGazeY = 0;
    let idlePostureTilt = 0;
    let idlePostureX = 0;
    let idlePostureY = 0;
    let targetWeightShift = 0;

    const render = (nowMs: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
      lastFrameMs = nowMs;
      const t = (nowMs - startMs) * 0.001;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(1, Math.floor(canvas.clientWidth * dpr));
      const ch = Math.max(1, Math.floor(canvas.clientHeight * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      if (imageLoaded || currentLoadedImgRef.current) {
        // Silky Apple spring crossfade (~310ms)
        let mixVal = 0;
        const cf = crossfadeRef.current;
        if (cf.active) {
          cf.progress = Math.min(1, cf.progress + dt * 3.2);
          mixVal = cf.progress * cf.progress * (3 - 2 * cf.progress);
          if (cf.progress >= 1 && cf.pendingImg) {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, texA);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cf.pendingImg);
            currentLoadedImgRef.current = cf.pendingImg;
            cf.active = false;
            cf.progress = 0;
            cf.pendingImg = null;
            mixVal = 0;
          }
        }

        // Asymmetric natural human breathing cycle (~4.9s: gentle inhale, smooth exhale, restful pause)
        const breathPhase = (t * 0.204) % 1;
        const organicBreath =
          breathPhase < 0.39
            ? Math.sin((breathPhase / 0.39) * Math.PI * 0.5)
            : breathPhase < 0.85
              ? Math.cos(((breathPhase - 0.39) / 0.46) * Math.PI * 0.5)
              : 0;

        const liveAudio = getSpeechLevelRef.current ? getSpeechLevelRef.current() : 0;
        const ttsAudio = getTtsSpeechLevel();
        const combinedSpeech = Math.max(liveAudio, ttsAudio);
        const speakingNow = isSpeakingRef.current || combinedSpeech > 0.028;

        const syllableWave =
          0.5 +
          0.30 * Math.sin(t * 13.4) +
          0.18 * Math.sin(t * 21.9 + 1.1) +
          0.12 * Math.cos(t * 7.8);

        let targetOpen = 0;
        let targetWidth = 0.5;
        let targetEnergy = 0;

        if (speakingNow) {
          const voiced = combinedSpeech > 0.02 ? Math.min(1, combinedSpeech * 2.45) : 0.40;
          targetOpen = Math.min(1.0, Math.max(0.08, voiced * (0.44 + 0.72 * syllableWave)));
          targetWidth = 0.34 + 0.42 * (0.5 + 0.5 * Math.sin(t * 9.2 + 0.7));
          targetEnergy = Math.min(1.0, Math.max(0.24, voiced));
        } else {
          targetEnergy = Math.min(0.18, (levelRef.current || 0) * 0.25);
        }

        const openAlpha = targetOpen > smoothOpen ? 0.34 : 0.22;
        smoothOpen += (targetOpen - smoothOpen) * openAlpha;
        smoothWidth += (targetWidth - smoothWidth) * 0.18;
        smoothEnergy += (targetEnergy - smoothEnergy) * 0.13;

        // Natural human eye micro-saccades
        if (nowMs >= nextSaccadeAt) {
          nextSaccadeAt = nowMs + 2100 + Math.random() * 3400;
          const m = moodRef.current;
          if (m === 'thinking') {
            idleGazeX = (Math.random() > 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.24);
            idleGazeY = -0.26 - Math.random() * 0.18;
          } else if (m === 'listening' || speakingNow) {
            idleGazeX = (Math.random() - 0.5) * 0.18;
            idleGazeY = (Math.random() - 0.5) * 0.12;
          } else {
            idleGazeX = (Math.random() - 0.5) * 0.44;
            idleGazeY = (Math.random() - 0.5) * 0.20;
          }
        }

        // Slow natural shoulder weight shifts every 6–10 seconds
        if (nowMs >= nextWeightAt) {
          nextWeightAt = nowMs + 6200 + Math.random() * 4400;
          targetWeightShift = (Math.random() - 0.5) * 1.4;
        }

        // Natural conversational head-posture shifts
        if (nowMs >= nextPostureAt) {
          nextPostureAt = nowMs + 3100 + Math.random() * 3600;
          if (speakingNow) {
            idlePostureTilt = (Math.random() - 0.5) * 0.017;
            idlePostureX = (Math.random() - 0.5) * 0.0042;
            idlePostureY = (Math.random() - 0.5) * 0.0038;
          } else if (moodRef.current === 'listening') {
            idlePostureTilt = (Math.random() > 0.5 ? 1 : -1) * 0.014;
            idlePostureX = (Math.random() - 0.5) * 0.0032;
            idlePostureY = -0.0022;
          } else {
            idlePostureTilt = (Math.random() - 0.5) * 0.014;
            idlePostureX = (Math.random() - 0.5) * 0.0048;
            idlePostureY = (Math.random() - 0.5) * 0.0032;
          }
        }

        // Involuntary attentive human listening micro-nods
        let listenNodOffset = 0;
        if (moodRef.current === 'listening' && !speakingNow) {
          if (listenNodStartAt < 0 && nowMs >= nextListenNodAt) {
            listenNodStartAt = nowMs;
            nextListenNodAt = nowMs + 3800 + Math.random() * 3200;
          }
        }
        if (listenNodStartAt >= 0) {
          const nodElapsed = (nowMs - listenNodStartAt) * 0.001;
          if (nodElapsed < 0.65) {
            listenNodOffset = Math.sin((nodElapsed / 0.65) * Math.PI) * 0.0062;
          } else {
            listenNodStartAt = -1;
          }
        }

        const pointerFresh =
          interactiveGazeRef.current && nowMs - pointerGazeRef.current.lastInputAt < 3800;
        const targetGazeX = pointerFresh ? pointerGazeRef.current.x : idleGazeX;
        const targetGazeY = pointerFresh ? pointerGazeRef.current.y : idleGazeY;

        const gX = stepSpring(gazeXSpring, targetGazeX, 24, 9.5, dt);
        const gY = stepSpring(gazeYSpring, targetGazeY, 24, 9.5, dt);

        // Biomimetic asymmetric blink: fast closure (~55ms) + smooth relaxed opening (~120ms)
        if (blinkStartAt < 0 && nowMs >= nextBlinkAt) {
          blinkStartAt = nowMs;
          doubleBlinkPending = Math.random() < 0.16;
          blinkIsHalf = moodRef.current === 'listening' && Math.random() < 0.25;
        }
        let baseBlink = 0;
        if (blinkStartAt >= 0) {
          const elapsed = nowMs - blinkStartAt;
          const closeDur = 55;
          const openDur = 120;
          const totalDur = closeDur + openDur;
          if (elapsed < closeDur) {
            const p = elapsed / closeDur;
            baseBlink = (1 - Math.cos(p * Math.PI * 0.5)) * (blinkIsHalf ? 0.55 : 1.0);
          } else if (elapsed < totalDur) {
            const p = (elapsed - closeDur) / openDur;
            baseBlink = Math.pow(1 - p, 1.55) * (blinkIsHalf ? 0.55 : 1.0);
          } else if (doubleBlinkPending) {
            doubleBlinkPending = false;
            blinkIsHalf = false;
            blinkStartAt = nowMs + 75;
          } else {
            blinkStartAt = -1;
            nextBlinkAt = nowMs + 2700 + Math.random() * 3800;
          }
        }

        const isWinkPose = poseRef.current === 'peace';
        let blinkL = baseBlink;
        let blinkR = isWinkPose ? 0 : baseBlink;

        // Organic head, brow & Duchenne smile targets
        let targetBrow =
          moodRef.current === 'thinking'
            ? 0.42
            : moodRef.current === 'listening'
              ? 0.26
              : speakingNow
                ? 0.15 + 0.14 * Math.max(0, Math.sin(t * 2.2))
                : 0.04;
        let targetSmile = moodRef.current === 'happy' ? 0.62 : 0.10;

        const speakMicroNod = speakingNow ? Math.sin(t * 4.4) * smoothEnergy * 0.0028 : 0;
        let targetHeadX = idlePostureX - gX * 0.0080;
        let targetHeadY = idlePostureY - gY * 0.0046 + speakMicroNod + listenNodOffset;
        let targetHeadTilt =
          idlePostureTilt +
          gX * 0.0115 +
          (speakingNow ? Math.sin(t * 2.4) * smoothEnergy * 0.0048 : 0);

        // Smooth human reaction gestures
        const react = activeReactionRef.current;
        if (react) {
          const elapsed = (nowMs - react.startAt) * 0.001;
          if (react.kind === 'wink' && elapsed < 0.85) {
            const p = Math.sin((elapsed / 0.85) * Math.PI);
            if (!isWinkPose) blinkR = Math.max(blinkR, Math.min(1, p * 1.2));
            targetSmile = Math.max(targetSmile, p * 0.68);
            targetHeadTilt += p * 0.015;
          } else if (react.kind === 'smile' && elapsed < 1.2) {
            const p = Math.sin((elapsed / 1.2) * Math.PI);
            targetSmile = Math.max(targetSmile, p * 0.74);
            targetHeadY -= p * 0.003;
          } else if (react.kind === 'nod' && elapsed < 0.9) {
            const p = Math.sin((elapsed / 0.9) * Math.PI * 2.0) * (1.0 - elapsed / 0.9);
            targetHeadY += p * 0.009;
          } else if (react.kind === 'wave' && elapsed < 1.2) {
            const env = Math.sin((elapsed / 1.2) * Math.PI);
            targetHeadTilt += Math.sin(elapsed * 5.6) * env * 0.016;
            targetSmile = Math.max(targetSmile, env * 0.70);
          } else {
            activeReactionRef.current = null;
          }
        }

        const hX = stepSpring(headXSpring, targetHeadX, 16, 7.5, dt);
        const hY = stepSpring(headYSpring, targetHeadY, 18, 8.0, dt);
        const hTilt = stepSpring(headTiltSpring, targetHeadTilt, 15, 7.5, dt);
        const wShift = stepSpring(weightShiftSpring, targetWeightShift, 4.5, 4.2, dt);
        const browVal = stepSpring(browSpring, targetBrow, 22, 9.0, dt);
        const smileVal = stepSpring(smileSpring, targetSmile, 20, 8.5, dt);

        const gTarget = garmentStyleRef.current;
        const gR = stepSpring(tintR, gTarget.rgb[0], 18, 8.5, dt);
        const gG = stepSpring(tintG, gTarget.rgb[1], 18, 8.5, dt);
        const gB = stepSpring(tintB, gTarget.rgb[2], 18, 8.5, dt);
        const gStr = stepSpring(tintStr, gTarget.strength, 18, 8.5, dt);
        const gSheen = stepSpring(tintSheen, gTarget.sheen, 18, 8.5, dt);

        gl.viewport(0, 0, cw, ch);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(uMix, mixVal);
        gl.uniform2f(uCanvasSize, cw, ch);
        gl.uniform2f(uImageSize, imgSizeRef.current.w, imgSizeRef.current.h);
        gl.uniform1f(uObjectPosY, objectPosYRef.current);
        gl.uniform1f(uTime, t);
        gl.uniform1f(uBreath, organicBreath);
        gl.uniform1f(uWeightShift, wShift);
        gl.uniform1f(uMouthOpen, smoothOpen);
        gl.uniform1f(uMouthWidth, smoothWidth);
        gl.uniform1f(uSpeechEnergy, smoothEnergy);
        gl.uniform1f(uBlinkL, blinkL);
        gl.uniform1f(uBlinkR, blinkR);
        gl.uniform2f(uGaze, gX, gY);
        gl.uniform1f(uBrowLift, browVal);
        gl.uniform1f(uSmile, smileVal);
        gl.uniform2f(uHeadOffset, hX, hY);
        gl.uniform1f(uHeadTilt, hTilt);
        gl.uniform3f(uRimTint, rimMood.rimRgb[0], rimMood.rimRgb[1], rimMood.rimRgb[2]);
        gl.uniform3f(uGarmentTint, gR, gG, gB);
        gl.uniform1f(uGarmentTintStrength, Math.max(0, gStr));
        gl.uniform1f(uGarmentSheen, Math.max(0, gSheen));
        gl.uniform1f(uShadesActive, shadesRef.current ? 1.0 : 0.0);
        gl.uniform1f(uScreenerMode, modeRef.current === 'screener' ? 1.0 : 0.0);
        gl.uniform1f(uSeamless, seamlessRef.current ? 1.0 : 0.0);
        gl.uniform1f(uReducedMotion, reducedMotion ? 1.0 : 0.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      glRef.current = null;
      texARef.current = null;
      texBRef.current = null;
      currentLoadedImgRef.current = null;
      currentLoadedSrcRef.current = '';
      try {
        gl.deleteTexture(texA);
        gl.deleteTexture(texB);
        gl.deleteBuffer(posBuffer);
        gl.deleteProgram(program);
        gl.deleteShader(vert);
        gl.deleteShader(frag);
      } catch {
        // ignore WebGL cleanup errors
      }
    };
  }, [levelRef, onImageError]);

  if (useFallback2D) {
    return (
      <img
        src={activeSrc}
        alt="M.O.E. Luxury Apple Memoji Assistant"
        referrerPolicy="no-referrer"
        onError={onImageError}
        className={`h-full w-full object-cover object-top select-none ${
          seamless
            ? '[mask-image:radial-gradient(ellipse_78%_84%_at_50%_44%,black_58%,transparent_98%)]'
            : ''
        } ${className}`}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label="M.O.E. Luxury Apple Memoji Assistant"
      className={`h-full w-full bg-transparent select-none ${className}`}
    />
  );
}

/** Lightweight M.O.E. Memoji circular avatar (syncs with today's 365-day Ray-Ban luxury look) */
export function MoeMemojiAvatar({
  sizeClass = 'h-8 w-8',
  className = '',
}: {
  sizeClass?: string;
  className?: string;
}) {
  const { outfit } = useMoeWardrobe();
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full bg-gradient-to-b from-[#2C2C2E] to-[#1C1C1E] font-display text-[11px] font-bold text-white ring-1 ring-white/20 ${sizeClass} ${className}`}
        aria-label="M.O.E."
      >
        M
      </span>
    );
  }

  return (
    <img
      src={outfit.src || MOE_MEMOJI_SRC}
      alt={`M.O.E. Memoji (${outfit.brandHouse} — ${outfit.rayBanModel})`}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`rounded-full object-cover object-top bg-[#191B1E] ring-1 ring-white/20 shrink-0 ${sizeClass} ${className}`}
    />
  );
}
