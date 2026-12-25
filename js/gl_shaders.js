window.XmasTree = window.XmasTree || {};

(function (ns) {
  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile failed');
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || 'Program link failed');
    }
    return prog;
  }

  // 1. Warm Sakura-Blush 94,000-Particle Sculpted Pine Tree Shader + Champagne Fairy Lights + Wish Pulse
  const TREE_VS = `#version 300 es
    precision highp float;

    layout(location = 0) in vec3 aTreePos;
    layout(location = 1) in vec3 aDiscPos;
    layout(location = 2) in vec3 aColor;
    layout(location = 3) in vec4 aMeta; // x: size, y: phase, z: delay, w: kind (0=plush pine, 1=frost dust, 2=fairy/glint)

    uniform mat4 uViewProj;
    uniform vec3 uCamEye;
    uniform float uTime;
    uniform float uScatter;
    uniform float uForm;
    uniform float uIgnite;
    uniform float uSpin;
    uniform float uDpr;
    uniform float uPass;
    uniform float uWishPulse;
    uniform vec3 uBurstOrigin;

    out vec3 vColor;
    out float vAlpha;
    out float vKind;

    float easeOut(float t) {
      t = clamp(t, 0.0, 1.0);
      return 1.0 - pow(1.0 - t, 3.0);
    }

    float easeInOut(float t) {
      t = clamp(t, 0.0, 1.0);
      return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) * 0.5;
    }

    void main() {
      float kind = aMeta.w;
      if (abs(kind - uPass) > 0.25) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 0.0;
        vAlpha = 0.0;
        return;
      }

      float phase = aMeta.y;
      float delay = aMeta.z;

      // 1) Wide 3-arm sakura galaxy disc
      float sp = easeOut(uScatter);
      vec3 discP = mix(uBurstOrigin, aDiscPos, sp);
      discP.y += sin(uTime * 1.5 + phase * 6.283) * 0.026 * sp;

      float discR = length(discP.xz);
      float discSwirl = uTime * (0.28 - clamp(discR * 0.035, 0.0, 0.16)) * (1.0 - uForm);
      float dc = cos(discSwirl), ds = sin(discSwirl);
      discP.xz = mat2(dc, -ds, ds, dc) * discP.xz;

      // 2) Swirl smoothly into lush continuous snow-laden pine
      float localF = easeInOut((uForm - delay * 0.25) / 0.75);
      float swirl = uSpin + (1.0 - localF) * 2.6;
      float c = cos(swirl), s = sin(swirl);
      vec3 treeP = vec3(
        aTreePos.x * c - aTreePos.z * s,
        aTreePos.y,
        aTreePos.x * s + aTreePos.z * c
      );

      vec3 pos = mix(discP, treeP, localF);

      // Rising ignition wave + interactive champagne-gold wish pulse
      float hNorm = clamp(aTreePos.y / 4.95, 0.0, 1.0);
      float waveFront = uIgnite * 1.18 - 0.08;
      float litWave = smoothstep(hNorm - 0.18, hNorm + 0.04, waveFront);
      float shockRing = exp(-pow((hNorm - waveFront) * 9.5, 2.0)) * step(0.01, uIgnite) * (1.0 - smoothstep(0.88, 1.0, uIgnite));

      float wishWave = 0.0;
      if (uWishPulse >= 0.0) {
        float wFront = uWishPulse * 1.15 - 0.06;
        wishWave = exp(-pow((hNorm - wFront) * 7.2, 2.0)) * (1.0 - smoothstep(0.92, 1.18, uWishPulse));
      }

      vec4 clip = uViewProj * vec4(pos, 1.0);
      gl_Position = clip;

      float distScale = 9.0 / max(1.0, clip.w);
      vec2 camHoriz = normalize(uCamEye.xz + vec2(0.0001));
      float facing = dot(pos.xz, camHoriz);
      float frontShade = smoothstep(-2.1, 1.75, facing);
      float twinkle = 0.62 + 0.38 * sin(uTime * (2.1 + mod(phase * 6.0, 3.4)) + phase * 6.283);

      // Warm lantern bounce light from the glowing crystal gift box at the tree base!
      float lanternGlow = exp(-dot(pos - vec3(0.0, 0.25, 0.35), pos - vec3(0.0, 0.25, 0.35)) * 0.55) * 0.28 * litWave;

      float radialFade = smoothstep(4.2, 0.35, discR);
      vec3 nebulaCol = mix(vec3(0.94, 0.30, 0.60), vec3(1.0, 0.74, 0.88), radialFade * 0.68);
      vec3 shockCol = vec3(1.0, 0.91, 0.94);
      vec3 wishCol = vec3(1.0, 0.86, 0.56);
      vec3 lanternTint = vec3(1.0, 0.84, 0.68) * lanternGlow;

      if (kind < 0.5) {
        vec3 darkSilhouette = aColor * vec3(0.30, 0.13, 0.22);
        vec3 litPine = aColor * mix(0.62, 1.24, frontShade) + lanternTint;
        vec3 treeCol = mix(darkSilhouette, litPine, litWave)
                     + shockCol * shockRing * 0.35
                     + wishCol * wishWave * 0.42;
        vColor = mix(nebulaCol * 0.82, treeCol, localF);
        float discA = 0.072 * (0.48 + 0.52 * radialFade);
        float treeA = mix(0.28, 0.52, litWave) * mix(0.64, 1.0, frontShade);
        vAlpha = sp * mix(discA, treeA, localF);
        gl_PointSize = aMeta.x * distScale * uDpr * mix(1.9, 1.0, localF);
      } else if (kind < 1.5) {
        vec3 darkDust = aColor * vec3(0.28, 0.12, 0.20);
        vec3 litDust = aColor * mix(0.60, 1.32, frontShade) + lanternTint * 1.1;
        vec3 treeCol = mix(darkDust, litDust, litWave)
                     + shockCol * shockRing * 0.85
                     + wishCol * wishWave * 0.95;
        vColor = mix(nebulaCol, treeCol, localF);
        float discA = 0.042 * (0.45 + 0.55 * radialFade) * twinkle;
        float treeA = mix(0.08, 0.70, litWave) * mix(0.45, 1.0, frontShade) * twinkle
                    + shockRing * 0.30 + wishWave * 0.42;
        vAlpha = sp * mix(discA, treeA, localF);
        gl_PointSize = (aMeta.x + shockRing * 1.1 + wishWave * 1.4) * distScale * uDpr;
      } else {
        // Cozy warm champagne-gold fairy lights (phase < 0.38) + delicate 4-point diamond glints
        float isFairy = step(phase, 0.38);
        float slowBreath = 0.45 + 0.55 * sin(uTime * (1.25 + mod(phase * 12.0, 1.8)) + phase * 22.0);
        float glint = pow(max(0.0, sin(uTime * (1.9 + mod(phase * 6.0, 2.9)) + phase * 14.0)), 7.5);
        float pulse = mix(0.10 + glint * 0.92, 0.58 + slowBreath * 0.52 + wishWave * 0.90, isFairy);

        vColor = mix(mix(vec3(1.0, 0.88, 0.95), vec3(1.0), glint), aColor * (1.22 + wishWave * 0.55), isFairy);
        vAlpha = sp * localF * litWave * mix(0.30, 1.0, frontShade) * pulse;
        gl_PointSize = mix(aMeta.x + glint * 5.2, aMeta.x * (1.02 + 0.32 * slowBreath + wishWave * 0.55), isFairy) * distScale * uDpr;
        kind = mix(3.0, 2.0, isFairy);
      }
      vKind = kind;
    }
  `;

  const TREE_FS = `#version 300 es
    precision highp float;

    in vec3 vColor;
    in float vAlpha;
    in float vKind;
    out vec4 outColor;

    void main() {
      if (vAlpha <= 0.002) discard;
      vec2 p = gl_PointCoord - 0.5;
      float d2 = dot(p, p);
      if (d2 > 0.25) discard;

      if (vKind < 0.5) {
        float mask = exp(-d2 * 13.5) * smoothstep(0.25, 0.05, d2);
        outColor = vec4(vColor, mask * vAlpha);
      } else if (vKind < 1.5) {
        float core = exp(-d2 * 44.0);
        float halo = exp(-d2 * 14.0) * 0.28;
        float inten = (core + halo) * vAlpha;
        outColor = vec4(vColor * inten, inten);
      } else if (vKind < 2.5) {
        // Warm glowing winter candlelight fairy bulb
        float bulb = exp(-d2 * 34.0);
        float glow = exp(-d2 * 6.2) * 0.58;
        float inten = (bulb * 1.15 + glow) * vAlpha;
        outColor = vec4(vColor * inten, inten);
      } else {
        float core = exp(-d2 * 52.0);
        float cx = exp(-abs(p.x) * 38.0) * exp(-abs(p.y) * 5.5);
        float cy = exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 5.5);
        float inten = (core * 0.92 + (cx + cy) * 0.62) * vAlpha;
        outColor = vec4(vColor * inten, inten);
      }
    }
  `;

  // 2. Multi-Group Additive Particle Shader:
  //    grp 0 = Optical-DoF Falling Pink Snow
  //    grp 1 = Lush Glowing Floor Snow Skirt Pool
  //    grp 2 = Delicate 3D Crystalline Star Topper
  //    grp 3 = Feathered Silk Ribbon Trailing Stardust
  //    grp 4 = Astronomical Winter Starry Night Sky + Milky Way Band (星空!)
  //    grp 5 = Slow-Rising Warm Golden-Rose Christmas Eve Wish Embers!
  const DUST_VS = `#version 300 es
    precision highp float;

    layout(location = 0) in vec3 aPos;
    layout(location = 1) in vec3 aAux;
    layout(location = 2) in vec3 aColor;
    layout(location = 3) in vec4 aMeta; // x: size, y: phase, z: param, w: group

    uniform mat4 uViewProj;
    uniform vec3 uCamEye;
    uniform vec2 uWind;
    uniform float uTime;
    uniform float uDpr;
    uniform float uSnowAlpha;
    uniform float uFloorAlpha;
    uniform float uStarProg;
    uniform float uRibbonProg;
    uniform float uSpin;
    uniform float uWishPulse;
    uniform float uSkyStarsAlpha;

    out vec3 vColor;
    out float vAlpha;
    out float vBokeh;

    float easeOut(float t) {
      t = clamp(t, 0.0, 1.0);
      return 1.0 - pow(1.0 - t, 3.0);
    }

    void main() {
      float grp = aMeta.w;
      float phase = aMeta.y;
      vec3 pos = aPos;
      float alpha = 0.0;
      float size = aMeta.x;
      vBokeh = 0.0;

      if (grp < 0.5) {
        // Group 0: Falling PINK SNOW with interactive wind + optical 50mm f/1.2 DoF
        float fallSpeed = 0.034 + mod(phase * 3.7, 0.058);
        float fall = mod(uTime * fallSpeed + aMeta.z, 1.0);
        pos.y = mix(7.8, -1.0, fall);
        pos.x += sin(uTime * (0.46 + mod(phase, 0.45)) + phase * 6.283) * (0.22 + aAux.x * 0.18)
               + uWind.x * (0.35 + aAux.x * 0.55);
        pos.y += uWind.y * 0.22;
        pos.z += cos(uTime * 0.38 + phase * 6.283) * 0.12;

        float tw = 0.45 + 0.55 * sin(uTime * (1.8 + mod(phase * 5.0, 2.6)) + phase * 11.0);
        alpha = uSnowAlpha * tw;
      } else if (grp < 1.5) {
        // Group 1: Soft Reflective Floor Snow Skirt Pool
        float c = cos(uSpin * 0.35), s = sin(uSpin * 0.35);
        pos.xz = mat2(c, -s, s, c) * pos.xz;
        float tw = 0.68 + 0.32 * sin(uTime * 2.0 + phase * 8.0);
        alpha = uFloorAlpha * tw * aMeta.z;
        vBokeh = 0.52;
      } else if (grp < 2.5) {
        // Group 2: Delicate 3D Crystalline Star Topper
        float g = easeOut((uStarProg - aMeta.z * 0.32) / 0.68);
        float wishBoost = (uWishPulse >= 0.0) ? exp(-pow((uWishPulse - 0.92) * 5.2, 2.0)) : 0.0;
        float rot = uTime * 0.40;
        float c = cos(rot), s = sin(rot);
        float breathe = 1.0 + 0.025 * sin(uTime * 2.6) + wishBoost * 0.16;
        vec3 target = vec3(
          (aPos.x * c - aPos.z * s) * breathe,
          aPos.y * breathe + 5.14,
          (aPos.x * s + aPos.z * c) * breathe
        );
        pos = mix(aAux, target, g);
        float tw = 0.62 + 0.38 * sin(uTime * (3.2 + mod(phase * 5.0, 3.0)) + phase * 11.0);
        alpha = g * tw * (0.54 + wishBoost * 0.45);
      } else if (grp < 3.5) {
        // Group 3: Feathered Ribbon Trailing Stardust
        float curveF = aMeta.z;
        if (curveF > uRibbonProg) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vAlpha = 0.0;
          return;
        }
        float c = cos(uSpin), s = sin(uSpin);
        pos = vec3(
          aPos.x * c - aPos.z * s,
          aPos.y + sin(uTime * 2.3 + phase * 6.283) * 0.028,
          aPos.x * s + aPos.z * c
        );
        vec2 camHoriz = normalize(uCamEye.xz + vec2(0.0001));
        float facing = dot(pos.xz, camHoriz);
        float depthFade = smoothstep(-1.4, 0.85, facing);
        float tw = 0.38 + 0.62 * sin(uTime * (4.0 + mod(phase * 5.0, 3.0)) + phase * 10.0);
        float endFade = smoothstep(0.0, 0.05, curveF) * smoothstep(1.0, 0.92, curveF);
        alpha = tw * endFade * mix(0.14, 0.78, depthFade);
      } else if (grp < 4.5) {
        // Group 4: Crisp Astronomical Winter Starry Night Sky + Subtle Milky Way Band (星空!)
        float slowDrift = uTime * 0.004;
        float c = cos(slowDrift), s = sin(slowDrift);
        pos = vec3(
          aPos.x * c - aPos.z * s,
          aPos.y,
          aPos.x * s + aPos.z * c
        );
        // Natural atmospheric scintillation (bright stars twinkle gently, faint Milky Way dust stays serene)
        float scint = 0.58 + 0.42 * sin(uTime * (0.9 + mod(phase * 4.5, 2.2)) + phase * 18.0);
        alpha = uSkyStarsAlpha * aMeta.z * scint;
        vBokeh = 0.0;
      } else {
        // Group 5: Slow-Rising Warm Golden-Rose Christmas Eve Wish Embers around the tree!
        float rise = mod(uTime * (0.045 + mod(phase * 2.1, 0.035)) + aMeta.z, 1.0);
        float ang = aAux.x + uTime * (0.16 + mod(phase, 0.14)) + rise * 1.4;
        float rad = aAux.y * (1.0 - rise * 0.52);
        pos = vec3(
          cos(ang) * rad,
          mix(0.18, 5.45, rise),
          sin(ang) * rad
        );
        float env = sin(rise * 3.14159);
        float pulse = 0.62 + 0.38 * sin(uTime * 3.2 + phase * 14.0);
        alpha = uFloorAlpha * env * pulse * 0.88;
        vBokeh = 0.28;
      }

      vec4 clip = uViewProj * vec4(pos, 1.0);
      gl_Position = clip;
      // Distant celestial stars keep crisp fixed pixel sizes regardless of celestial sphere radius!
      float distScale = (grp > 3.5 && grp < 4.5) ? 1.0 : (9.0 / max(1.0, clip.w));

      if (grp < 0.5) {
        float focalDist = length(uCamEye);
        float coc = clamp(abs(clip.w - focalDist) / 4.2, 0.0, 1.0);
        vBokeh = coc * coc;
        size = size * (1.0 + vBokeh * 2.1);
        alpha *= mix(0.90, 0.34, vBokeh);
      }

      gl_PointSize = size * distScale * uDpr;
      vColor = aColor;
      vAlpha = alpha;
    }
  `;

  const DUST_FS = `#version 300 es
    precision highp float;

    in vec3 vColor;
    in float vAlpha;
    in float vBokeh;
    out vec4 outColor;

    void main() {
      if (vAlpha <= 0.003) discard;
      vec2 p = gl_PointCoord - 0.5;
      float d = length(p);
      if (d > 0.5) discard;
      float d2 = d * d;

      float sharp = exp(-d2 * 38.0) + exp(-d2 * 11.5) * 0.32;
      float bokehDisk = smoothstep(0.5, 0.34, d) * (0.58 + 0.42 * smoothstep(0.18, 0.38, d));
      float inten = mix(sharp, bokehDisk, vBokeh) * vAlpha;
      outColor = vec4(vColor * inten, inten);
    }
  `;

  // 3. Feathered Warm Sakura-Champagne Silk Ribbon Shader
  const RIBBON_VS = `#version 300 es
    precision highp float;

    layout(location = 0) in vec3 aCenter;
    layout(location = 1) in vec3 aTangent;
    layout(location = 2) in vec2 aUV;

    uniform mat4 uViewProj;
    uniform vec3 uCamEye;
    uniform float uSpin;
    uniform float uProgress;
    uniform float uWidth;

    out vec2 vUV;
    out float vVisible;
    out float vDepthFront;

    void main() {
      float c = cos(uSpin), s = sin(uSpin);
      vec3 pos = vec3(
        aCenter.x * c - aCenter.z * s,
        aCenter.y,
        aCenter.x * s + aCenter.z * c
      );
      vec3 tanW = vec3(
        aTangent.x * c - aTangent.z * s,
        aTangent.y,
        aTangent.x * s + aTangent.z * c
      );

      // Safe singularity-free billboard normal (never kinks when spiral tangent aligns with camera view ray!)
      vec3 toCam = normalize(uCamEye - pos);
      vec3 rawSide = cross(tanW, toCam);
      float rawLen = length(rawSide);
      vec3 safeSide = rawLen > 0.001 ? (rawSide / rawLen) : vec3(0.0, 1.0, 0.0);
      vec3 side = normalize(mix(vec3(0.0, 1.0, 0.0), safeSide, smoothstep(0.08, 0.38, rawLen)));

      float startFeather = smoothstep(0.0, 0.14, aUV.x);
      float leadFeather = smoothstep(uProgress + 0.005, uProgress - 0.08, aUV.x);
      float endFeather = smoothstep(1.0, 0.80, aUV.x);
      float widthProfile = mix(1.05, 0.34, aUV.x) * (0.20 + 0.80 * startFeather) * (0.25 + 0.75 * endFeather);

      pos += side * (aUV.y * uWidth * widthProfile);

      gl_Position = uViewProj * vec4(pos, 1.0);
      vUV = aUV;
      vVisible = startFeather * leadFeather * endFeather * step(aUV.x, uProgress);

      vec2 camHoriz = normalize(uCamEye.xz + vec2(0.0001));
      float radialLen = max(0.2, length(pos.xz));
      float facing = dot(pos.xz, camHoriz) / radialLen;
      vDepthFront = smoothstep(-0.28, 0.38, facing);
    }
  `;

  const RIBBON_FS = `#version 300 es
    precision highp float;

    in vec2 vUV;
    in float vVisible;
    in float vDepthFront;
    uniform float uTime;
    out vec4 outColor;

    void main() {
      if (vVisible <= 0.003) discard;
      float d = abs(vUV.y);
      float outer = exp(-d * d * 2.2);
      float mid = exp(-d * d * 8.5);
      float core = exp(-d * d * 34.0);
      float wave = 0.86 + 0.14 * sin(vUV.x * 28.0 - uTime * 2.4);

      // Warm rose-blush & champagne-pearl silk shimmer
      vec3 frontCol = vec3(1.0, 0.44, 0.72) * outer * 0.56
                    + vec3(1.0, 0.78, 0.88) * mid * 0.62
                    + vec3(1.0, 0.97, 0.98) * core * 0.80;
      vec3 backCol = vec3(0.96, 0.38, 0.66) * outer * 0.13;

      vec3 col = mix(backCol, frontCol, vDepthFront) * vVisible * wave;
      float a = mix(0.13, 0.84, vDepthFront) * (outer * 0.48 + core * 0.58) * vVisible * wave;
      outColor = vec4(col, a);
    }
  `;

  // 4. Deep Winter Night Starry Sky Backdrop + Tight Photographic Bloom
  const QUAD_VS = `#version 300 es
    precision highp float;
    const vec2 POS[3] = vec2[](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
    out vec2 vUV;
    void main() {
      vec2 p = POS[gl_VertexID];
      vUV = p * 0.5 + 0.5;
      gl_Position = vec4(p, 0.0, 1.0);
    }
  `;

  const BRIGHT_FS = `#version 300 es
    precision highp float;
    in vec2 vUV;
    uniform sampler2D uTex;
    out vec4 outColor;
    void main() {
      vec3 c = texture(uTex, vUV).rgb;
      float lum = dot(c, vec3(0.299, 0.587, 0.114));
      float weight = smoothstep(0.40, 0.94, lum);
      outColor = vec4(c * weight, 1.0);
    }
  `;

  const BLUR_FS = `#version 300 es
    precision highp float;
    in vec2 vUV;
    uniform sampler2D uTex;
    uniform vec2 uDir;
    out vec4 outColor;
    void main() {
      vec3 sum = texture(uTex, vUV).rgb * 0.227027;
      sum += (texture(uTex, vUV + uDir * 1.3846).rgb + texture(uTex, vUV - uDir * 1.3846).rgb) * 0.316216;
      sum += (texture(uTex, vUV + uDir * 3.2307).rgb + texture(uTex, vUV - uDir * 3.2307).rgb) * 0.070270;
      outColor = vec4(sum, 1.0);
    }
  `;

  const COMPOSITE_FS = `#version 300 es
    precision highp float;
    in vec2 vUV;
    uniform sampler2D uScene;
    uniform sampler2D uBloom;
    uniform float uAtmos;
    out vec4 outColor;

    vec3 filmic(vec3 x) {
      return (x * (2.2 * x + 0.08)) / (x * (2.15 * x + 0.65) + 0.05);
    }

    void main() {
      // Clear, crisp alpine winter starry night sky (deep obsidian-navy zenith -> subtle starry horizon glow)
      vec3 zenith  = vec3(0.005, 0.007, 0.015);
      vec3 horizon = vec3(0.014, 0.016, 0.032);
      vec3 bg = mix(horizon, zenith, smoothstep(0.05, 0.85, vUV.y));

      // Whisper-faint diagonal Milky Way starlight dust band across the upper sky
      float band = abs((vUV.y - 0.64) - (vUV.x - 0.5) * 0.42);
      bg += vec3(0.014, 0.018, 0.032) * exp(-band * band * 26.0) * smoothstep(0.18, 0.62, vUV.y);

      // Warm rosy-champagne radiance directly behind the lit pink tree core
      vec2 d = (vUV - vec2(0.5, 0.42)) * vec2(1.45, 1.05);
      bg += vec3(0.052, 0.016, 0.030) * uAtmos * exp(-dot(d, d) * 6.0);

      vec3 base = texture(uScene, vUV).rgb;
      vec3 glow = texture(uBloom, vUV).rgb;
      vec3 col = bg + base + glow * 0.54;
      col = mix(col, filmic(col * 1.08), 0.44);
      outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `;

  ns.shaders = {
    createProgram,
    TREE_VS,
    TREE_FS,
    DUST_VS,
    DUST_FS,
    RIBBON_VS,
    RIBBON_FS,
    QUAD_VS,
    BRIGHT_FS,
    BLUR_FS,
    COMPOSITE_FS,
  };
})(window.XmasTree);
