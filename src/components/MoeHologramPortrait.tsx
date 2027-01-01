import { useEffect, useRef, useState } from 'react';
import moeMemojiImg from '../assets/images/moe_apple_memoji_1798807651125.jpg';
import { getTtsSpeechLevel } from '../services/audioAlerts';

export const MOE_MEMOJI_SRC = moeMemojiImg;
export const MOE_HOLOGRAM_SRC = moeMemojiImg;

interface MoeHologramPortraitProps {
  isSpeaking: boolean;
  levelRef: React.RefObject<number>;
  getSpeechLevel?: () => number;
  mode: 'assistant' | 'screener';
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

// Real-time WebGL Apple Memoji Engine:
// Natural lip-sync articulation, periodic eye blinks, subtle breathing head motion,
// glasses light sheen, and clean studio rim lighting (100% iPhone Safari WebGL native).
const FRAG_SRC = `
precision highp float;

varying vec2 vScreenUv;

uniform sampler2D uTex;
uniform vec2 uCanvasSize;
uniform vec2 uImageSize;
uniform float uObjectPosY;
uniform float uTime;
uniform float uMouthOpen;
uniform float uMouthWidth;
uniform float uSpeechEnergy;
uniform float uBlink;
uniform float uScreenerMode;
uniform float uReducedMotion;

void main() {
  // Exact CSS object-cover UV mapping with objectPositionY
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

  // Natural living breathing, micro head-sway & speaking nod (centered on Memoji head)
  if (uReducedMotion < 0.5) {
    float breath = sin(uTime * 1.15) * 0.0026;
    float speakNod = sin(uTime * 5.0) * uSpeechEnergy * 0.0032;
    float swayX = sin(uTime * 0.68) * 0.0022;
    vec2 centered = uv - vec2(0.50, 0.48);
    float tilt = sin(uTime * 0.85) * 0.005 + sin(uTime * 3.1) * uSpeechEnergy * 0.0075;
    float ct = cos(tilt);
    float st = sin(tilt);
    centered = vec2(centered.x * ct - centered.y * st, centered.x * st + centered.y * ct);
    centered *= (1.0 - 0.0035 * sin(uTime * 1.15) - 0.007 * uSpeechEnergy);
    uv = centered + vec2(0.50 + swayX, 0.48 + breath + speakNod);
  }

  // Calibrated Memoji mouth geometry on the 1:1 studio portrait:
  // Left corner: (0.415, 0.585), Center parting line: (0.500, 0.595), Right corner: (0.585, 0.585)
  float mouthCenterX = 0.500;
  float mouthHalfW = 0.088;
  float dx = (uv.x - mouthCenterX) / mouthHalfW;
  float uAcross = clamp((uv.x - 0.412) / 0.176, 0.0, 1.0);

  // Curved friendly smile parting line matching M.O.E.'s exact Memoji lips
  float lipLineY = 0.5855 + sin(uAcross * 3.14159265) * 0.0105;
  float dy = uv.y - lipLineY;

  float openAmt = clamp(uMouthOpen, 0.0, 1.0);
  // Expressive yet refined Memoji jaw travel (max ~2.8% of portrait height)
  float maxJawDrop = openAmt * 0.0285;
  float mouthArch = pow(max(0.0, 1.0 - dx * dx), 1.25);
  float gapHeight = maxJawDrop * 0.72 * mouthArch;

  // Smooth C2 elastic jaw displacement (moves lower lip & bearded chin cleanly, anchors neck/shirt below 0.745)
  float jawH = exp(-dx * dx * 0.48);
  float jawV = smoothstep(0.145, 0.015, dy) * smoothstep(-0.004, 0.006, dy);

  vec2 sampleUv = uv;
  float cavityMask = 0.0;

  if (openAmt > 0.004) {
    // 1. Expressive vowel mouth-corner width modulation
    float vowelZone = exp(-dx * dx * 0.9) * exp(-pow((dy - 0.008) / 0.036, 2.0));
    sampleUv.x -= (uv.x - mouthCenterX) * uMouthWidth * 0.065 * vowelZone;

    // 2. Subtle upper lip lift on open vowels
    if (dy < 0.004) {
      float upV = smoothstep(-0.028, -0.001, dy) * smoothstep(0.004, -0.002, dy);
      float upH = exp(-dx * dx * 1.25);
      sampleUv.y += openAmt * 0.0034 * upH * upV;
    }

    // 3. Elastic lower lip & chin drop (seamless, zero cutout seams)
    if (dy > 0.0) {
      float shiftY = maxJawDrop * jawH * jawV;
      float belowEdge = smoothstep(gapHeight * 0.52, gapHeight + 0.004, dy);
      sampleUv.y -= shiftY * mix(0.32, 1.0, belowEdge);

      if (mouthArch > 0.01 && gapHeight > 0.0009) {
        float topFade = smoothstep(-0.0015, 0.003, dy);
        float botFade = smoothstep(gapHeight + 0.003, gapHeight - 0.002, dy);
        float cornerFade = smoothstep(0.96, 0.68, abs(dx));
        cavityMask = topFade * botFade * cornerFade * smoothstep(0.02, 0.14, openAmt);
      }
    }
  }

  // Natural periodic Memoji eyelid blink (left eye 0.408, right eye 0.592, y 0.440)
  float blinkMask = 0.0;
  if (uBlink > 0.01 && uReducedMotion < 0.5) {
    vec2 lEye = vec2((sampleUv.x - 0.408) / 0.047, (sampleUv.y - 0.440) / 0.026);
    vec2 rEye = vec2((sampleUv.x - 0.592) / 0.047, (sampleUv.y - 0.440) / 0.026);
    float lDist = dot(lEye, lEye);
    float rDist = dot(rEye, rEye);
    float inEye = max(smoothstep(1.05, 0.45, lDist), smoothstep(1.05, 0.45, rDist));
    // Upper eyelid sweeps smoothly down during blink
    float eyeLocalY = (sampleUv.y - 0.414) / 0.052;
    float lidEdge = smoothstep(uBlink + 0.08, uBlink - 0.12, eyeLocalY);
    blinkMask = inEye * lidEdge * smoothstep(0.02, 0.18, uBlink);
  }

  vec2 clampedUv = clamp(sampleUv, vec2(0.001), vec2(0.999));
  vec3 col = texture2D(uTex, clampedUv).rgb;

  // Apply warm natural eyelid skin tone during blink (sampled from forehead skin above brow)
  if (blinkMask > 0.001) {
    vec3 skinSample = texture2D(uTex, vec2(0.50, 0.34)).rgb * 0.92;
    // Soft lash crease at bottom edge of closing lid
    float eyeLocalY = (sampleUv.y - 0.414) / 0.052;
    float crease = exp(-pow((eyeLocalY - uBlink) / 0.09, 2.0)) * 0.45;
    vec3 lidCol = mix(skinSample, vec3(0.14, 0.09, 0.07), crease);
    col = mix(col, lidCol, blinkMask * 0.96);
  }

  // Natural Apple Memoji mouth interior when speaking (deep warm cavity + subtle upper teeth + warm tongue hint)
  if (cavityMask > 0.001) {
    float vPos = clamp(dy / max(0.001, gapHeight), 0.0, 1.0);
    vec3 darkCavity = vec3(0.14, 0.052, 0.058);
    // Subtle friendly Memoji upper teeth along top 32% of open mouth
    float teethMask = smoothstep(0.42, 0.12, vPos) * smoothstep(0.78, 0.25, abs(dx)) * smoothstep(0.18, 0.45, openAmt);
    vec3 teethCol = vec3(0.95, 0.94, 0.92);
    // Soft warm tongue curve near bottom center when wide open
    float tongueMask = smoothstep(0.48, 0.88, vPos) * smoothstep(0.65, 0.0, abs(dx)) * smoothstep(0.38, 0.85, openAmt);
    vec3 tongueCol = vec3(0.62, 0.28, 0.29);

    vec3 interior = darkCavity;
    interior = mix(interior, tongueCol, tongueMask * 0.72);
    interior = mix(interior, teethCol, teethMask * 0.88);
    col = mix(col, interior, cavityMask * 0.94);
  }

  // Subtle natural studio glass reflection gliding gently across rectangular eyeglasses
  if (uReducedMotion < 0.5) {
    float cycle = mod(uTime * 0.18, 1.0);
    float glintPos = -0.25 + smoothstep(0.62, 0.94, cycle) * 1.5;
    float diag = (uv.x - 0.5) * 1.0 + (uv.y - 0.44) * 0.42;
    float beam = exp(-pow((diag - (glintPos - 0.5)) / 0.032, 2.0));
    float leftLens = exp(-pow((uv.x - 0.405) / 0.082, 2.0)) * exp(-pow((uv.y - 0.442) / 0.048, 2.0));
    float rightLens = exp(-pow((uv.x - 0.595) / 0.082, 2.0)) * exp(-pow((uv.y - 0.442) / 0.048, 2.0));
    float lensMask = clamp(leftLens + rightLens, 0.0, 1.0);
    float glintFade = smoothstep(0.62, 0.70, cycle) * smoothstep(0.95, 0.84, cycle);
    col += vec3(0.88, 0.94, 1.0) * beam * lensMask * glintFade * 0.18;
  }

  // Delicate Apple studio rim glow when M.O.E. is actively speaking or screening
  float radial = length((uv - vec2(0.50, 0.48)) * vec2(1.0, 0.92));
  float rimZone = smoothstep(0.24, 0.46, radial) * smoothstep(0.62, 0.42, radial);
  vec3 rimTint = uScreenerMode > 0.5 ? vec3(1.0, 0.68, 0.18) : vec3(0.22, 0.62, 1.0);
  col += rimTint * rimZone * (0.04 + uSpeechEnergy * 0.14);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function MoeHologramPortrait({
  isSpeaking,
  levelRef,
  getSpeechLevel,
  mode,
  objectPositionY = 0.42,
  onImageError,
  className = '',
}: MoeHologramPortraitProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isSpeakingRef = useRef(isSpeaking);
  const modeRef = useRef(mode);
  const getSpeechLevelRef = useRef(getSpeechLevel);

  isSpeakingRef.current = isSpeaking;
  modeRef.current = mode;
  getSpeechLevelRef.current = getSpeechLevel;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let cancelled = false;
    let rafId = 0;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
    });

    const img = new Image();
    img.referrerPolicy = 'no-referrer';

    let texture: WebGLTexture | null = null;
    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    let ctx2d: CanvasRenderingContext2D | null = null;
    let imgLoaded = false;

    let uCanvasSize: WebGLUniformLocation | null = null;
    let uImageSize: WebGLUniformLocation | null = null;
    let uObjectPosY: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uMouthOpen: WebGLUniformLocation | null = null;
    let uMouthWidth: WebGLUniformLocation | null = null;
    let uSpeechEnergy: WebGLUniformLocation | null = null;
    let uBlink: WebGLUniformLocation | null = null;
    let uScreenerMode: WebGLUniformLocation | null = null;
    let uReducedMotion: WebGLUniformLocation | null = null;

    if (gl) {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.deleteProgram(program);
            program = null;
          }
        }
        gl.deleteShader(vs);
        gl.deleteShader(fs);
      }

      if (program) {
        gl.useProgram(program);
        buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const aPos = gl.getAttribLocation(program, 'aPos');
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        uCanvasSize = gl.getUniformLocation(program, 'uCanvasSize');
        uImageSize = gl.getUniformLocation(program, 'uImageSize');
        uObjectPosY = gl.getUniformLocation(program, 'uObjectPosY');
        uTime = gl.getUniformLocation(program, 'uTime');
        uMouthOpen = gl.getUniformLocation(program, 'uMouthOpen');
        uMouthWidth = gl.getUniformLocation(program, 'uMouthWidth');
        uSpeechEnergy = gl.getUniformLocation(program, 'uSpeechEnergy');
        uBlink = gl.getUniformLocation(program, 'uBlink');
        uScreenerMode = gl.getUniformLocation(program, 'uScreenerMode');
        uReducedMotion = gl.getUniformLocation(program, 'uReducedMotion');

        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      }
    }

    if (!gl || !program) {
      ctx2d = canvas.getContext('2d');
    }

    img.onload = () => {
      if (cancelled) return;
      imgLoaded = true;
      if (gl && program && texture) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      }
    };
    img.onerror = () => {
      if (!cancelled) onImageError?.();
    };
    img.src = MOE_MEMOJI_SRC;

    let t = 0;
    let smoothOpen = 0;
    let smoothWidth = 0;
    let smoothEnergy = 0;

    const render = () => {
      if (cancelled) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(80, Math.round(rect.width));
      const ch = Math.max(80, Math.round(rect.height));

      if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
      }

      if (!imgLoaded || img.naturalWidth === 0) {
        rafId = requestAnimationFrame(render);
        return;
      }

      t += 0.016;

      const liveAmp = getSpeechLevelRef.current ? getSpeechLevelRef.current() : 0;
      const ttsAmp = getTtsSpeechLevel();
      const fallbackAmp = isSpeakingRef.current ? Math.max(0.16, (levelRef.current ?? 0) * 0.9) : 0;
      const rawAmp = Math.max(liveAmp, ttsAmp, fallbackAmp);
      const activelySpeaking = isSpeakingRef.current || ttsAmp > 0.02 || liveAmp > 0.025;

      let targetOpen = 0;
      let targetWidth = 0;
      let targetEnergy = 0;

      if (activelySpeaking) {
        const cadence =
          0.56 +
          0.29 * Math.sin(t * 15.8) +
          0.18 * Math.sin(t * 24.6 + 0.8) +
          0.10 * Math.cos(t * 9.5);
        const shaped = Math.max(0, rawAmp * Math.max(0.2, cadence));
        targetOpen = Math.min(1.0, Math.pow(shaped, 0.82) * 1.05);
        targetWidth = Math.sin(t * 7.4) * targetOpen;
        targetEnergy = Math.min(1.0, rawAmp);
      }

      const openEase = targetOpen > smoothOpen ? 0.38 : 0.24;
      smoothOpen += (targetOpen - smoothOpen) * openEase;
      if (smoothOpen < 0.005 && !activelySpeaking) smoothOpen = 0;
      smoothWidth += (targetWidth - smoothWidth) * 0.22;
      smoothEnergy += (targetEnergy - smoothEnergy) * 0.18;

      // Natural human blink cycle (~every 4.1s, smooth 150ms blink)
      const blinkCycle = t % 4.1;
      let blinkVal = 0;
      if (blinkCycle > 3.92) {
        const p = (blinkCycle - 3.92) / 0.18;
        blinkVal = Math.sin(p * Math.PI);
      }

      if (gl && program && texture) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(program);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);

        gl.uniform2f(uCanvasSize, cw, ch);
        gl.uniform2f(uImageSize, img.naturalWidth, img.naturalHeight);
        gl.uniform1f(uObjectPosY, objectPositionY);
        gl.uniform1f(uTime, t);
        gl.uniform1f(uMouthOpen, smoothOpen);
        gl.uniform1f(uMouthWidth, smoothWidth);
        gl.uniform1f(uSpeechEnergy, smoothEnergy);
        gl.uniform1f(uBlink, blinkVal);
        gl.uniform1f(uScreenerMode, modeRef.current === 'screener' ? 1.0 : 0.0);
        gl.uniform1f(uReducedMotion, prefersReduced ? 1.0 : 0.0);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (ctx2d) {
        ctx2d.save();
        ctx2d.scale(dpr, dpr);
        ctx2d.clearRect(0, 0, cw, ch);
        const scale = Math.max(cw / img.naturalWidth, ch / img.naturalHeight);
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        const drawX = (cw - drawW) * 0.5;
        const drawY = (ch - drawH) * objectPositionY;
        ctx2d.drawImage(img, drawX, drawY, drawW, drawH);
        ctx2d.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (gl) {
        if (texture) gl.deleteTexture(texture);
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
      }
    };
  }, [levelRef, objectPositionY]);

  return (
    <canvas
      ref={canvasRef}
      aria-label="M.O.E. Apple Memoji Assistant"
      className={`h-full w-full select-none ${className}`}
    />
  );
}

/** Lightweight M.O.E. Memoji circular avatar for headers, Dynamic Island, sidebar & cards */
export function MoeMemojiAvatar({
  sizeClass = 'h-8 w-8',
  className = '',
}: {
  sizeClass?: string;
  className?: string;
}) {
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
      src={MOE_MEMOJI_SRC}
      alt="M.O.E. Memoji"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`rounded-full object-cover object-top bg-[#191B1E] ring-1 ring-white/20 shrink-0 ${sizeClass} ${className}`}
    />
  );
}
