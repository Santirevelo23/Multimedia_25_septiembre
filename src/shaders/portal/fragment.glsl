// src/shaders/portal/fragment.glsl
precision highp float;

uniform float uTime;
uniform vec3  uColorStart;
uniform vec3  uColorEnd;

varying vec2 vUv;

void main() {
  // Centro del portal
  vec2 p = vUv - 0.5;
  float r = length(p);

  // Ondas principales + micro-ondas (detalle)
  float wave1 = sin(r * 60.0 - uTime * 1.4) * 0.020;
  float wave2 = sin(r * 140.0 - uTime * 2.2) * 0.008;

  // Distorsiona el gradiente con ambas ondas
  float t = smoothstep(0.0, 0.5, r + wave1 + wave2);

  // Degradado de color
  vec3 col = mix(uColorStart, uColorEnd, t);

  // Halo sutil en el borde del portal
  float edge = smoothstep(0.5, 0.47, r);
  col += edge * 0.25;

  // Apagar fuera del círculo del portal
  float inside = 1.0 - smoothstep(0.495, 0.5, r);
  col *= inside;

  gl_FragColor = vec4(col, 1.0);
}
