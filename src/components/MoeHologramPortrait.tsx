import { useEffect, useRef } from 'react';
import { getTtsSpeechLevel } from '../services/audioAlerts';

export const MOE_HOLOGRAM_SRC = '/assets/aistudio/Gemini_Generated_Image_e6ac00e8b6c1226e_9ff1ab13.jpeg';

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

// Continuous C2-smooth elastic facial warp & holographic shader (zero cutouts, 100% iOS WebGL native)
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
uniform float uScreenerMode;
uniform float uReducedMotion;

// Hue shift helper for golden amber Screener mode (preserves luminance & wireframe crispness)
vec3 shiftHueAmber(vec3 col) {
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 warm = vec3(lum * 1.32, lum * 0.96, lum * 0.28);
  return mix(col, warm, 0.88);
}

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

  // Subtle living breathing & speaking head micro-motion
  if (uReducedMotion < 0.5) {
    float breath = sin(uTime * 1.05) * 0.0028;
    float speakNod = sin(uTime * 5.2) * uSpeechEnergy * 0.0026;
    float swayX = sin(uTime * 0.65) * 0.0018;
    vec2 centered = uv - vec2(0.55, 0.44);
    float tilt = sin(uTime * 0.82) * 0.004 + sin(uTime * 3.4) * uSpeechEnergy * 0.0055;
    float ct = cos(tilt);
    float st = sin(tilt);
    centered = vec2(centered.x * ct - centered.y * st, centered.x * st + centered.y * ct);
    // Gentle zoom breath
    centered *= (1.0 - 0.004 * sin(uTime * 1.05) - 0.008 * uSpeechEnergy);
    uv = centered + vec2(0.55 + swayX, 0.44 + breath + speakNod);
  }

  // Calibrated anatomical mouth coordinates on MOE's 1512x2688 portrait
  // Left corner: (0.516, 0.530), Center parting line: (0.618, 0.536), Right corner: (0.718, 0.536)
  float mouthCenterX = 0.618;
  float mouthHalfW = 0.101;
  float dx = (uv.x - mouthCenterX) / mouthHalfW; // -1 at left corner, 0 center, +1 right corner
  float uAcross = clamp((uv.x - 0.517) / 0.201, 0.0, 1.0);

  // Curved natural lip parting line following MOE's exact mouth contour
  float lipLineY = 0.5305 + uAcross * 0.0055 + sin(uAcross * 3.14159265) * 0.0032;
  float dy = uv.y - lipLineY;

  // Compute continuous elastic lip & jaw opening
  float openAmt = clamp(uMouthOpen, 0.0, 1.0);
  // Subtle dignified executive jaw travel (max ~1.65% of portrait height — organic, never cartoonish)
  float maxJawDrop = openAmt * 0.0165;
  float mouthArch = pow(max(0.0, 1.0 - dx * dx), 1.35);
  float gapHeight = maxJawDrop * 0.64 * mouthArch;

  // Smooth C2 horizontal jaw influence (strongest across lower lip/chin, gently tapers into cheeks/jaw)
  float jawH = exp(-dx * dx * 0.42);
  // Smooth vertical jaw influence (anchors neck/collar below v = 0.695)
  float jawV = smoothstep(0.175, 0.014, dy) * smoothstep(-0.004, 0.006, dy);

  vec2 sampleUv = uv;
  float cavityMask = 0.0;

  if (openAmt > 0.004) {
    // 1. Subtle horizontal vowel articulation around mouth corners
    float vowelZone = exp(-dx * dx * 0.85) * exp(-pow((dy - 0.008) / 0.032, 2.0));
    sampleUv.x -= (uv.x - mouthCenterX) * uMouthWidth * 0.045 * vowelZone;

    // 2. Subtle upper-lip lift on stronger syllables
    if (dy < 0.004) {
      float upV = smoothstep(-0.026, -0.001, dy) * smoothstep(0.004, -0.002, dy);
      float upH = exp(-dx * dx * 1.25);
      sampleUv.y += openAmt * 0.0022 * upH * upV;
    }

    // 3. Continuous elastic lower-lip, chin & beard downward displacement (NO seams or cutouts!)
    if (dy > 0.0) {
      float shiftY = maxJawDrop * jawH * jawV;
      // Blend cleanly across the parting edge so the lower lip attaches smoothly to the bottom of the opening
      float belowEdge = smoothstep(gapHeight * 0.55, gapHeight + 0.0035, dy);
      sampleUv.y -= shiftY * mix(0.35, 1.0, belowEdge);

      // Softly antialiased organic mouth interior mask strictly inside the parted lip slit
      if (mouthArch > 0.01 && gapHeight > 0.0008) {
        float topFade = smoothstep(-0.0015, 0.0028, dy);
        float botFade = smoothstep(gapHeight + 0.0026, gapHeight - 0.0018, dy);
        float cornerFade = smoothstep(0.98, 0.72, abs(dx));
        cavityMask = topFade * botFade * cornerFade * smoothstep(0.02, 0.16, openAmt);
      }
    }
  }

  // Clamp UVs safely inside image bounds
  vec2 clampedUv = clamp(sampleUv, vec2(0.001), vec2(0.999));
  vec3 col = texture2D(uTex, clampedUv).rgb;

  // Blend realistic holographic dark interior strictly inside the softly parted lips
  if (cavityMask > 0.001) {
    // Deep holographic interior shadow derived from the portrait's own palette (no flat sticker look)
    float depthProfile = sin(clamp(dy / max(0.001, gapHeight), 0.0, 1.0) * 3.14159265);
    vec3 deepInterior = mix(col * 0.28, vec3(0.008, 0.042, 0.068), 0.82);
    // Whisper-subtle natural interior sheen near the upper lip underside (never a boxy tooth shape)
    float upperHighlight = smoothstep(0.45, 0.08, dy / max(0.001, gapHeight)) * mouthArch * 0.12 * openAmt;
    deepInterior += vec3(0.28, 0.78, 0.92) * upperHighlight;
    col = mix(col, deepInterior, cavityMask * (0.72 + 0.24 * depthProfile));
  }

  // Delicate holographic wireframe energy shimmer along MOE's jawline & lips when speaking
  if (uSpeechEnergy > 0.02) {
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float jawGlowZone = exp(-pow((uv.x - 0.59) / 0.22, 2.0)) * exp(-pow((uv.y - 0.55) / 0.12, 2.0));
    float wireframeBoost = smoothstep(0.32, 0.85, lum) * jawGlowZone * uSpeechEnergy * 0.22;
    col += vec3(0.18, 0.84, 1.0) * wireframeBoost;
  }

  // Seamless GPU specular cyan light glint gliding across MOE's sunglasses lenses
  if (uReducedMotion < 0.5) {
    float cycle = mod(uTime * 0.24, 1.0);
    float glintPos = -0.35 + smoothstep(0.55, 0.92, cycle) * 1.75;
    float diag = (uv.x - 0.55) * 1.0 + (uv.y - 0.39) * 0.45;
    float beam = exp(-pow((diag - (glintPos - 0.55)) / 0.038, 2.0));
    // Restrict strictly to MOE's left and right dark lens regions
    float leftLens = exp(-pow((uv.x - 0.505) / 0.095, 2.0)) * exp(-pow((uv.y - 0.392) / 0.044, 2.0));
    float rightLens = exp(-pow((uv.x - 0.745) / 0.090, 2.0)) * exp(-pow((uv.y - 0.402) / 0.044, 2.0));
    float lensMask = clamp(leftLens + rightLens, 0.0, 1.0);
    float glintFade = smoothstep(0.55, 0.65, cycle) * smoothstep(0.94, 0.82, cycle);
    col += vec3(0.32, 0.92, 1.0) * beam * lensMask * glintFade * 0.38;
  }

  // Subtle holographic brightness breathing & scan shimmer
  float holoBreath = 1.0 + sin(uTime * 1.1) * 0.025 + uSpeechEnergy * 0.09;
  float fineScan = 1.0 - 0.025 * (0.5 + 0.5 * sin(vScreenUv.y * uCanvasSize.y * 0.95 - uTime * 2.2));
  col *= holoBreath * fineScan;

  if (uScreenerMode > 0.5) {
    col = shiftHueAmber(col);
  }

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
  objectPositionY = 0.14,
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

    // Try WebGL first (supported on every iPhone Safari, Chrome, and desktop GPU)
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

    // Uniform locations
    let uCanvasSize: WebGLUniformLocation | null = null;
    let uImageSize: WebGLUniformLocation | null = null;
    let uObjectPosY: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uMouthOpen: WebGLUniformLocation | null = null;
    let uMouthWidth: WebGLUniformLocation | null = null;
    let uSpeechEnergy: WebGLUniformLocation | null = null;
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
    img.src = MOE_HOLOGRAM_SRC;

    let t = 0;
    let smoothOpen = 0;
    let smoothWidth = 0;
    let smoothEnergy = 0;

    const render = () => {
      if (cancelled) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(120, Math.round(rect.width));
      const ch = Math.max(120, Math.round(rect.height));

      if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
      }

      if (!imgLoaded || img.naturalWidth === 0) {
        rafId = requestAnimationFrame(render);
        return;
      }

      t += 0.016;

      // Read live audio amplitude from Live Voice Output Analyser OR Spoken Briefing WAV Envelope
      const liveAmp = getSpeechLevelRef.current ? getSpeechLevelRef.current() : 0;
      const ttsAmp = getTtsSpeechLevel();
      const fallbackAmp = isSpeakingRef.current ? Math.max(0.14, (levelRef.current ?? 0) * 0.85) : 0;
      const rawAmp = Math.max(liveAmp, ttsAmp, fallbackAmp);
      const activelySpeaking = isSpeakingRef.current || ttsAmp > 0.02 || liveAmp > 0.025;

      let targetOpen = 0;
      let targetWidth = 0;
      let targetEnergy = 0;

      if (activelySpeaking) {
        // Natural conversational syllable articulation (crisp open/close cadence synced to voice volume)
        const cadence =
          0.55 +
          0.30 * Math.sin(t * 16.2) +
          0.18 * Math.sin(t * 25.4 + 0.9) +
          0.10 * Math.cos(t * 9.8);
        const shaped = Math.max(0, rawAmp * Math.max(0.18, cadence));
        targetOpen = Math.min(1.0, Math.pow(shaped, 0.85) * 1.02);
        targetWidth = Math.sin(t * 7.6) * targetOpen;
        targetEnergy = Math.min(1.0, rawAmp);
      }

      const openEase = targetOpen > smoothOpen ? 0.36 : 0.22;
      smoothOpen += (targetOpen - smoothOpen) * openEase;
      if (smoothOpen < 0.005 && !activelySpeaking) smoothOpen = 0;
      smoothWidth += (targetWidth - smoothWidth) * 0.2;
      smoothEnergy += (targetEnergy - smoothEnergy) * 0.18;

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
        gl.uniform1f(uScreenerMode, modeRef.current === 'screener' ? 1.0 : 0.0);
        gl.uniform1f(uReducedMotion, prefersReduced ? 1.0 : 0.0);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (ctx2d) {
        // Clean seamless 2D fallback (zero ctx.filter, never produces hard cutout edges)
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
      aria-label="MOE Holographic AI Assistant"
      className={`h-full w-full select-none ${className}`}
    />
  );
}
