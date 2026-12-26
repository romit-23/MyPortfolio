import * as THREE from "three";

export const COLOR = {
  ink: 0x12020a, maroon: 0x3a0413, blood: 0x8c0a10, red: 0xe0140f, hot: 0xff3b1d, amber: 0xffb340, white: 0xfff3ea, steel: 0xc9c3cf,
} as const;

/** Linear-space colour, boosted above 1 so bloom picks it up. */
export const glow = (hex: number, boost = 1) => new THREE.Color(hex).multiplyScalar(boost);

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

/** Lit block material. The scene has a hemisphere light and one warm key light. */
export const solid = (hex: number, emissive = 0x000000, emissiveIntensity = 1) =>
  new THREE.MeshStandardMaterial({ color: hex, emissive, emissiveIntensity, roughness: 0.55, metalness: 0.15 });
/** Unlit, for anything that should glow. */
export const light = (hex: number, boost = 1.6) => new THREE.MeshBasicMaterial({ color: glow(hex, boost) });

/** Small in-world text label on a transparent plane. height is in world units. */
export function label(text: string, height = 0.7, hex = "#fff3ea"): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const c = document.createElement("canvas"), x = c.getContext("2d")!, font = '660 122px "Hanken Grotesk Variable", sans-serif';
  x.font = font; c.width = Math.ceil(x.measureText(text).width) + 72; c.height = 176;
  x.fillStyle = "rgba(18,2,10,.82)"; x.fillRect(0, 0, c.width, c.height); // a dark plate keeps it readable over the city
  x.font = font; x.fillStyle = hex; x.textBaseline = "middle"; x.fillText(text, 36, 92);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry((height * c.width) / c.height, height), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}
