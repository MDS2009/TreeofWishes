import * as THREE from 'three';

export interface StyleShaderUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  tColor: THREE.IUniform<THREE.Texture | null>;
  tDepth: THREE.IUniform<THREE.DepthTexture | null>;
  uResolution: THREE.IUniform<THREE.Vector2>;
  uStyle: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uBgColor: THREE.IUniform<THREE.Color>;
  uMobile: THREE.IUniform<number>;
}

export function createStylePostMaterial(isMobile = false): {
  material: THREE.ShaderMaterial;
  uniforms: StyleShaderUniforms;
} {
  const uniforms: StyleShaderUniforms = {
    tColor: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uStyle: { value: 0 },
    uTime: { value: 0 },
    uBgColor: { value: new THREE.Color('#464d5b') },
    uMobile: { value: isMobile ? 1 : 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform vec2 uResolution;
      uniform float uStyle;
      uniform float uTime;
      uniform vec3 uBgColor;
      uniform float uMobile;
      varying vec2 vUv;

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453123);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        return noise2(p) * 0.56
          + noise2(p * 2.13 + vec2(3.7, 1.9)) * 0.28
          + noise2(p * 4.37 + vec2(9.2, 5.4)) * 0.16;
      }

      vec3 toSrgb(vec3 lin) {
        return pow(clamp(lin, 0.0, 1.0), vec3(1.0 / 2.2));
      }

      // Soft warm-balanced tone mapping matching cozy dimmed room lighting
      vec3 sampleSrgb(vec2 uv) {
        vec3 lin = max(texture2D(tColor, clamp(uv, 0.001, 0.999)).rgb, vec3(0.0));
        vec3 mapped = lin / (lin + vec3(0.68)) * 1.24;
        return toSrgb(mapped);
      }

      float luma(vec3 c) {
        return dot(c, vec3(0.299, 0.587, 0.114));
      }

      // Crisp thicker architectural outline detector (depth + luminance + RGB chroma across 2 rings)
      float computeEdge(vec2 uv, vec2 px, float radius, float colorWeight) {
        float d0 = texture2D(tDepth, uv).r;
        vec3 c0 = sampleSrgb(uv);
        float l0 = luma(c0);

        float dEdge = 0.0;
        float cEdge = 0.0;
        float lEdge = 0.0;

        if (uMobile > 0.5) {
          // Finer, lighter 4-tap edge detector for sharp mobile screens
          float mRadius = radius * 0.62;
          vec2 d4[4];
          d4[0] = vec2(1.0, 0.0);
          d4[1] = vec2(-1.0, 0.0);
          d4[2] = vec2(0.0, 1.0);
          d4[3] = vec2(0.0, -1.0);
          for (int i = 0; i < 4; i++) {
            vec2 uInner = uv + d4[i] * mRadius * px;
            float d1 = texture2D(tDepth, uInner).r;
            dEdge += abs(d1 - d0) * 1.25;
            vec3 c1 = sampleSrgb(uInner);
            cEdge += length(c1 - c0) * 0.82;
            lEdge += abs(luma(c1) - l0) * 0.82;
          }
          float rawMobile = dEdge * 20.0 + cEdge * (colorWeight * 0.42) + lEdge * (colorWeight * 0.48);
          return smoothstep(0.16, 0.44, rawMobile);
        }

        vec2 dirs[8];
        dirs[0] = vec2(1.0, 0.0);
        dirs[1] = vec2(-1.0, 0.0);
        dirs[2] = vec2(0.0, 1.0);
        dirs[3] = vec2(0.0, -1.0);
        dirs[4] = vec2(0.707, 0.707);
        dirs[5] = vec2(-0.707, -0.707);
        dirs[6] = vec2(0.707, -0.707);
        dirs[7] = vec2(-0.707, 0.707);

        for (int i = 0; i < 8; i++) {
          vec2 uInner = uv + dirs[i] * radius * px;
          vec2 uOuter = uv + dirs[i] * (radius * 1.68) * px;
          float w = i < 4 ? 1.0 : 0.65;

          float d1 = texture2D(tDepth, uInner).r;
          float d2 = texture2D(tDepth, uOuter).r;
          dEdge += (abs(d1 - d0) + abs(d2 - d0) * 0.55) * w;

          vec3 c1 = sampleSrgb(uInner);
          cEdge += length(c1 - c0) * w;
          lEdge += abs(luma(c1) - l0) * w;
        }

        float raw = dEdge * 22.0 + cEdge * (colorWeight * 0.48) + lEdge * (colorWeight * 0.58);
        return smoothstep(0.09, 0.36, raw);
      }

      // Inner room sketch paper tone (visible through pencil gaps & watercolor highlights)
      vec3 roomPaperTooth(vec2 fragCoord) {
        float tooth = noise2(fragCoord * 0.42);
        float grain = fbm(fragCoord * 0.032);
        return vec3(0.955, 0.935, 0.892) * (0.94 + 0.06 * tooth) * (0.955 + 0.045 * grain);
      }

      void main() {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
        vec2 fragCoord = vUv * uResolution;

        // Exact smooth flat background matching the normal style (untouched by NPR shaders)
        vec3 bgFlat = toSrgb(uBgColor);

        if (uStyle < 0.5) {
          gl_FragColor = vec4(sampleSrgb(vUv), 1.0);
          return;
        }

        // Check un-jittered depth first so the outer backdrop stays perfectly crisp and smooth
        float rawDepth = texture2D(tDepth, vUv).r;
        float wobbleAmt = (uStyle > 2.5 ? 1.15 : (uStyle > 1.5 ? 0.9 : 1.05)) * (uMobile > 0.5 ? 0.45 : 1.0);
        vec2 wobble = (vec2(
          noise2(fragCoord * 0.038 + vec2(2.1, 0.4)),
          noise2(fragCoord * 0.038 + vec2(8.7, 3.2))
        ) - 0.5) * px * wobbleAmt;

        vec2 uv = vUv + wobble;
        float depth = texture2D(tDepth, uv).r;
        // Consider pixel part of the room if either raw or wobbled sample hits geometry
        float inRoom = 1.0 - smoothstep(0.9990, 0.9999, min(rawDepth, depth));
        if (inRoom < 0.005) {
          gl_FragColor = vec4(bgFlat, 1.0);
          return;
        }

        vec3 col = sampleSrgb(uv);
        float lum = luma(col);
        vec3 paper = roomPaperTooth(fragCoord);
        vec3 outCol = col;

        if (uStyle < 1.5) {
          // Карандаш: coloured-pencil light-to-saturated colour transitions + bold readable graphite outlines
          float edgeMain = computeEdge(uv, px, 1.08, 1.05);
          float edgeGhost = uMobile > 0.5
            ? 0.0
            : computeEdge(uv + vec2(0.85, -0.65) * px, px, 0.9, 0.72) * 0.28;
          float ink = clamp(edgeMain * (uMobile > 0.5 ? 0.68 : 0.96) + edgeGhost, 0.0, 0.96);

          // Rotate UVs for crisp angled pencil stroke lines
          vec2 dirA = vec2(fragCoord.x * 0.8 + fragCoord.y * 0.6, -fragCoord.x * 0.6 + fragCoord.y * 0.8);
          vec2 dirB = vec2(fragCoord.x * 0.6 - fragCoord.y * 0.8, fragCoord.x * 0.8 + fragCoord.y * 0.6);

          float pencilStrokeA = smoothstep(0.16, 0.72, noise2(vec2(dirA.x * 0.082, dirA.y * 0.86)));
          float pencilStrokeB = smoothstep(0.24, 0.78, noise2(vec2(dirB.x * 0.075, dirB.y * 0.94)));
          float tonalWave = fbm(dirA * 0.022 + vec2(1.3, 4.1));
          float tooth = noise2(fragCoord * 0.44);

          // Smooth transition from lighter pastel pencil pass -> rich saturated pencil layer (no harsh white holes!)
          float pressure = mix(
            0.26 + 0.56 * pencilStrokeA,
            0.48 + 0.50 * max(pencilStrokeA, pencilStrokeB * 0.94),
            smoothstep(0.75, 0.20, lum)
          );
          pressure = clamp(pressure * (0.76 + 0.34 * tonalWave) + (1.0 - lum) * 0.22, 0.16, 1.0);

          // Light pastel base of the object's OWN hue (tiny warm paper lift only in brightest highlights)
          vec3 lightPencil = clamp(mix(col * 1.15, paper * mix(vec3(1.0), col * 1.08 + 0.18, 0.72), 0.34), 0.0, 1.0);
          // Rich saturated coloured-pencil pigment with cool subtle graphite in deep creases
          vec3 satPencil = clamp(mix(vec3(lum), col, 1.32) * 0.95, 0.0, 1.0);
          vec3 shadowGraphite = vec3(0.26, 0.23, 0.26);
          satPencil = mix(shadowGraphite, satPencil, smoothstep(0.05, 0.40, lum));

          // Blend smoothly from light tinted pencil -> deep saturated pigment with gentle paper tooth
          vec3 drawn = mix(lightPencil, satPencil, pressure);
          drawn *= (0.94 + 0.08 * tooth);
          // Crisp slightly thicker graphite outline so every object reads unmistakably
          vec3 graphiteInk = vec3(0.15, 0.135, 0.125);
          outCol = mix(drawn, graphiteInk, ink);
        } else if (uStyle < 2.5) {
          // Фломастер: authentic alcohol felt-tip marker strokes, overlap darkening & bold clear ink outlines
          float edge = computeEdge(uv, px, 1.18, 1.02);

          // Slight horizontal-soft smoothing preserving furniture clarity
          vec3 sCol = (
            col * 3.0 +
            sampleSrgb(uv + vec2(1.2, 0.0) * px) +
            sampleSrgb(uv - vec2(1.2, 0.0) * px) +
            sampleSrgb(uv + vec2(0.0, 1.2) * px) +
            sampleSrgb(uv - vec2(0.0, 1.2) * px)
          ) / 7.0;

          // Broad diagonal chisel-tip felt marker bands & pass overlaps
          vec2 mCoord = vec2(fragCoord.x * 0.78 + fragCoord.y * 0.62, -fragCoord.x * 0.62 + fragCoord.y * 0.78);
          float band = noise2(vec2(mCoord.x * 0.016, mCoord.y * 0.19));
          float overlap = smoothstep(0.60, 0.78, noise2(vec2(mCoord.x * 0.012 + 3.1, mCoord.y * 0.11)));
          float edgeStreak = 0.90 + 0.10 * band;

          // Harmonious marker quantization blended smoothly
          vec3 quant = floor(sCol * 7.0 + 0.5) / 7.0;
          vec3 marker = mix(sCol, quant, 0.42) * 1.04;
          float ml = luma(marker);
          marker = mix(vec3(ml), marker, 1.08);
          // Cool subtle grey marker undertone in deeper cast shadows
          vec3 coolGrey = vec3(0.62, 0.65, 0.70);
          marker = mix(mix(coolGrey, marker, 0.58), marker, smoothstep(0.16, 0.52, ml));

          // Translucent felt marker layer over warm paper with overlap darkening
          vec3 wash = mix(paper, marker * edgeStreak, 0.86);
          wash *= (1.0 - overlap * 0.095);
          // Unpainted tiny paper highlight glint on very bright spots (lamps/garlands stay bright!)
          float hotLight = smoothstep(0.80, 0.97, lum);
          wash = mix(wash, mix(col, vec3(1.0, 0.95, 0.82), 0.35), hotLight * 0.65);

          // Crisp bold architectural marker liner ink around every item
          vec3 fineliner = vec3(0.11, 0.10, 0.095);
          float markerInk = uMobile > 0.5 ? 0.68 : 0.94;
          outCol = mix(wash, fineliner, clamp(edge * markerInk, 0.0, 0.96));
        } else {
          // Акварель: clean, smooth hand-painted watercolour wash with gentle granulation & clear ink outlines
          float edge = computeEdge(uv, px, 1.12, 0.96);

          // Tight painterly tap (sharp and crisp — zero soapy blur!)
          vec3 sharpWash = (
            col * 4.0 +
            sampleSrgb(uv + vec2(1.1, 0.3) * px) +
            sampleSrgb(uv - vec2(1.1, 0.3) * px) +
            sampleSrgb(uv + vec2(-0.3, 1.1) * px) +
            sampleSrgb(uv - vec2(-0.3, 1.1) * px)
          ) / 8.0;

          // Smooth organic paper granulation & soft translucent brush variation (no dark vein/spill lines!)
          float gran = fbm(fragCoord * 0.052 + vec2(2.4, 6.1));
          float macroWash = fbm(fragCoord * 0.011 + vec2(0.7, 4.2));
          float brushMod = 0.94 + 0.09 * gran + 0.07 * (macroWash - 0.5);

          // Preserve warm luminous lights and shift deeper shadows gently toward soft slate-indigo
          float wl = luma(sharpWash);
          vec3 pigment = mix(vec3(0.42, 0.46, 0.58), sharpWash, smoothstep(0.08, 0.50, wl));
          pigment = mix(vec3(luma(pigment)), pigment, 1.10);

          // Delicate translucent watercolour wash letting cold-press tooth breathe softly
          float opacity = mix(0.88, 0.66, smoothstep(0.48, 0.92, wl));
          vec3 wc = mix(paper, pigment * brushMod, opacity);
          // Subtle wet-edge pigment pooling strictly along real architectural contours
          vec3 poolColor = mix(pigment * 0.62, vec3(0.22, 0.21, 0.25), 0.30);
          wc = mix(wc, poolColor, smoothstep(0.12, 0.52, edge) * 0.34);

          // Preserve warm glow of lamps & garlands
          float glow = smoothstep(0.76, 0.95, lum);
          wc = mix(wc, sharpWash * 1.06, glow * 0.62);

          // Clear slightly thicker sepia ink outlines so all objects remain sharp & unmistakable
          vec3 sepia = vec3(0.18, 0.155, 0.135);
          float wcInk = uMobile > 0.5 ? 0.58 : 0.80;
          outCol = mix(wc, sepia, clamp(edge * wcInk, 0.0, 0.9));
        }

        gl_FragColor = vec4(clamp(mix(bgFlat, outCol, inRoom), 0.0, 1.0), 1.0);
      }
    `,
  });

  return { material, uniforms };
}
