import type { BlendMode } from '../../types';

export const BLEND_MODE_INDEX: Record<BlendMode, number> = {
  normal: 0,
  dissolve: 1,
  darken: 2,
  multiply: 3,
  'color-burn': 4,
  'linear-burn': 5,
  'darker-color': 6,
  lighten: 7,
  screen: 8,
  'color-dodge': 9,
  'linear-dodge': 10,
  'lighter-color': 11,
  overlay: 12,
  'soft-light': 13,
  'hard-light': 14,
  'vivid-light': 15,
  'linear-light': 16,
  'pin-light': 17,
  'hard-mix': 18,
  difference: 19,
  exclusion: 20,
  subtract: 21,
  divide: 22,
  hue: 23,
  saturation: 24,
  color: 25,
  luminosity: 26,
};

export const QUAD_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_position;
layout(location = 1) in vec2 a_texCoord;

uniform mat3 u_matrix;
out vec2 v_texCoord;

void main() {
  vec3 pos = u_matrix * vec3(a_position, 1.0);
  gl_Position = vec4(pos.xy, 0.0, 1.0);
  v_texCoord = a_texCoord;
}
`;

export const CHECKERBOARD_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_texCoord;
uniform vec2 u_docSize;
uniform float u_cellSize;
uniform vec4 u_bgColor;
uniform int u_hasBgColor;

out vec4 outColor;

void main() {
  if (u_hasBgColor == 1) {
    outColor = u_bgColor;
    return;
  }
  vec2 px = v_texCoord * u_docSize;
  vec2 cell = floor(px / max(u_cellSize, 1.0));
  float checker = mod(cell.x + cell.y, 2.0);
  vec3 c1 = vec3(0.18, 0.18, 0.20);
  vec3 c2 = vec3(0.24, 0.24, 0.27);
  outColor = vec4(mix(c1, c2, checker), 1.0);
}
`;

export const LAYER_BLEND_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_texCoord;

uniform sampler2D u_backdrop;
uniform sampler2D u_source;
uniform float u_opacity;
uniform float u_fillOpacity;
uniform int u_blendMode;
uniform vec2 u_docSize;
uniform vec4 u_srcRect;

out vec4 outColor;

float lum(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec3 clipColor(vec3 c) {
  float l = lum(c);
  float n = min(min(c.r, c.g), c.b);
  float x = max(max(c.r, c.g), c.b);
  if (n < 0.0) {
    c = l + (((c - l) * l) / max(l - n, 0.00001));
  }
  if (x > 1.0) {
    c = l + (((c - l) * (1.0 - l)) / max(x - l, 0.00001));
  }
  return clamp(c, 0.0, 1.0);
}

vec3 setLum(vec3 c, float l) {
  float d = l - lum(c);
  return clipColor(c + d);
}

float sat(vec3 c) {
  return max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
}

vec3 setSat(vec3 c, float s) {
  float cmin = min(min(c.r, c.g), c.b);
  float cmax = max(max(c.r, c.g), c.b);
  if (cmax <= cmin) {
    return vec3(0.0);
  }
  vec3 res;
  float span = cmax - cmin;
  res = ((c - cmin) / span) * s;
  return res;
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 blendChannelOverlay(vec3 b, vec3 s) {
  return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, b));
}

vec3 blendChannelSoftLight(vec3 b, vec3 s) {
  vec3 d = mix(
    sqrt(max(b, vec3(0.0))),
    ((16.0 * b - 12.0) * b + 4.0) * b,
    step(b, vec3(0.25))
  );
  vec3 low = b - (1.0 - 2.0 * s) * b * (1.0 - b);
  vec3 high = b + (2.0 * s - 1.0) * (d - b);
  return mix(low, high, step(0.5, s));
}

vec3 applyBlendMode(vec3 b, vec3 s, int mode) {
  if (mode == 0 || mode == 1) return s; // Normal / Dissolve
  if (mode == 2) return min(b, s); // Darken
  if (mode == 3) return b * s; // Multiply
  if (mode == 4) return 1.0 - min(vec3(1.0), (1.0 - b) / max(s, vec3(0.0001))); // Color Burn
  if (mode == 5) return max(vec3(0.0), b + s - 1.0); // Linear Burn
  if (mode == 6) return (lum(b) < lum(s)) ? b : s; // Darker Color
  if (mode == 7) return max(b, s); // Lighten
  if (mode == 8) return 1.0 - (1.0 - b) * (1.0 - s); // Screen
  if (mode == 9) return min(vec3(1.0), b / max(1.0 - s, vec3(0.0001))); // Color Dodge
  if (mode == 10) return min(vec3(1.0), b + s); // Linear Dodge
  if (mode == 11) return (lum(b) > lum(s)) ? b : s; // Lighter Color
  if (mode == 12) return blendChannelOverlay(b, s); // Overlay
  if (mode == 13) return blendChannelSoftLight(b, s); // Soft Light
  if (mode == 14) return blendChannelOverlay(s, b); // Hard Light
  if (mode == 15) {
    // Vivid Light
    vec3 burn = 1.0 - min(vec3(1.0), (1.0 - b) / max(2.0 * s, vec3(0.0001)));
    vec3 dodge = min(vec3(1.0), b / max(2.0 * (1.0 - s), vec3(0.0001)));
    return mix(burn, dodge, step(0.5, s));
  }
  if (mode == 16) return clamp(b + 2.0 * s - 1.0, 0.0, 1.0); // Linear Light
  if (mode == 17) {
    // Pin Light
    vec3 dark = min(b, 2.0 * s);
    vec3 light = max(b, 2.0 * s - 1.0);
    return mix(dark, light, step(0.5, s));
  }
  if (mode == 18) return step(1.0, b + s); // Hard Mix
  if (mode == 19) return abs(b - s); // Difference
  if (mode == 20) return b + s - 2.0 * b * s; // Exclusion
  if (mode == 21) return max(vec3(0.0), b - s); // Subtract
  if (mode == 22) return min(vec3(1.0), b / max(s, vec3(0.0001))); // Divide
  if (mode == 23) return setLum(setSat(s, sat(b)), lum(b)); // Hue
  if (mode == 24) return setLum(setSat(b, sat(s)), lum(b)); // Saturation
  if (mode == 25) return setLum(s, lum(b)); // Color
  if (mode == 26) return setLum(b, lum(s)); // Luminosity
  return s;
}

void main() {
  vec4 dst = texture(u_backdrop, v_texCoord);
  vec2 srcUv = (v_texCoord - u_srcRect.xy) / max(u_srcRect.zw, vec2(0.00001));
  vec4 src = (srcUv.x < 0.0 || srcUv.x > 1.0 || srcUv.y < 0.0 || srcUv.y > 1.0)
    ? vec4(0.0)
    : texture(u_source, srcUv);

  float effAlpha = src.a * clamp(u_opacity, 0.0, 1.0) * clamp(u_fillOpacity, 0.0, 1.0);
  if (u_blendMode == 1) {
    float n = hash12(floor(v_texCoord * u_docSize));
    effAlpha = (n < effAlpha) ? 1.0 : 0.0;
  }

  if (effAlpha <= 0.0001) {
    outColor = dst;
    return;
  }

  // Un-premultiply for accurate Porter-Duff + blend math
  vec3 srcRgb = src.a > 0.0001 ? clamp(src.rgb / src.a, 0.0, 1.0) : vec3(0.0);
  vec3 dstRgb = dst.a > 0.0001 ? clamp(dst.rgb / dst.a, 0.0, 1.0) : vec3(0.0);

  vec3 blended = applyBlendMode(dstRgb, srcRgb, u_blendMode);
  vec3 compRgb = mix(srcRgb, blended, dst.a);

  float outA = effAlpha + dst.a * (1.0 - effAlpha);
  vec3 outRgb = (compRgb * effAlpha + dstRgb * dst.a * (1.0 - effAlpha)) / max(outA, 0.0001);

  outColor = vec4(clamp(outRgb * outA, 0.0, 1.0), clamp(outA, 0.0, 1.0));
}
`;

export const BLIT_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_texCoord;
uniform sampler2D u_texture;
out vec4 outColor;

void main() {
  vec4 c = texture(u_texture, v_texCoord);
  outColor = c;
}
`;
