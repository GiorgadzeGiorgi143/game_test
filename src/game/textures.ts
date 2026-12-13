import * as THREE from 'three';

export interface ProceduralTextureSet {
  barkColor: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  meadowColor: THREE.CanvasTexture;
  featherColor: THREE.CanvasTexture;
  radialGlow: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Oak Bark Albedo + Bump
  const [barkCanvas, bCtx] = makeCanvas(256, 256);
  const [barkBumpCanvas, bbCtx] = makeCanvas(256, 256);

  bCtx.fillStyle = '#6E4B32';
  bCtx.fillRect(0, 0, 256, 256);
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 64; i++) {
    const x = (i * 19 + (i % 5) * 7) % 256;
    const w = 3 + (i % 4) * 2;
    const dark = i % 2 === 0;
    bCtx.fillStyle = dark ? 'rgba(61, 43, 31, 0.45)' : 'rgba(148, 104, 71, 0.35)';
    bCtx.fillRect(x, 0, w, 256);

    bbCtx.fillStyle = dark ? '#383838' : '#C8C8C8';
    bbCtx.fillRect(x, 0, w, 256);

    // Subtle organic bark ridges
    bCtx.fillStyle = 'rgba(82, 54, 34, 0.35)';
    for (let y = (i * 23) % 40; y < 256; y += 36) {
      bCtx.fillRect(x - 1, y, w + 2, 8);
      bbCtx.fillStyle = '#4A4A4A';
      bbCtx.fillRect(x - 1, y, w + 2, 8);
    }
  }

  const barkColor = new THREE.CanvasTexture(barkCanvas);
  barkColor.colorSpace = THREE.SRGBColorSpace;
  barkColor.wrapS = THREE.RepeatWrapping;
  barkColor.wrapT = THREE.RepeatWrapping;
  barkColor.repeat.set(2, 3);
  barkColor.anisotropy = maxAnisotropy;

  const barkBump = new THREE.CanvasTexture(barkBumpCanvas);
  barkBump.wrapS = THREE.RepeatWrapping;
  barkBump.wrapT = THREE.RepeatWrapping;
  barkBump.repeat.set(2, 3);
  barkBump.anisotropy = maxAnisotropy;

  // 2. Meadow Grass Texture
  const [meadowCanvas, mCtx] = makeCanvas(512, 512);
  const mGrad = mCtx.createLinearGradient(0, 0, 512, 512);
  mGrad.addColorStop(0, '#6CA06D');
  mGrad.addColorStop(0.5, '#598D5B');
  mGrad.addColorStop(1, '#4A7B4D');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 900; i++) {
    const gx = (i * 73) % 512;
    const gy = (i * 137) % 512;
    mCtx.fillStyle = i % 3 === 0 ? 'rgba(180, 238, 181, 0.24)' : 'rgba(54, 105, 60, 0.28)';
    mCtx.beginPath();
    mCtx.ellipse(gx, gy, 3 + (i % 4), 1.5, (i % 6) * 0.5, 0, Math.PI * 2);
    mCtx.fill();
  }

  const meadowColor = new THREE.CanvasTexture(meadowCanvas);
  meadowColor.colorSpace = THREE.SRGBColorSpace;
  meadowColor.wrapS = THREE.RepeatWrapping;
  meadowColor.wrapT = THREE.RepeatWrapping;
  meadowColor.repeat.set(16, 16);
  meadowColor.anisotropy = maxAnisotropy;

  // 3. Cardinal Feather Plumage Texture
  const [featherCanvas, fCtx] = makeCanvas(256, 256);
  const fGrad = fCtx.createLinearGradient(0, 0, 0, 256);
  fGrad.addColorStop(0, '#B83737');
  fGrad.addColorStop(0.65, '#8A1A1F');
  fGrad.addColorStop(1, '#670B10');
  fCtx.fillStyle = fGrad;
  fCtx.fillRect(0, 0, 256, 256);

  fCtx.strokeStyle = 'rgba(255, 183, 178, 0.16)';
  fCtx.lineWidth = 2;
  for (let row = 0; row < 14; row++) {
    const y = row * 20;
    const offset = (row % 2) * 14;
    for (let x = -14 + offset; x < 270; x += 28) {
      fCtx.beginPath();
      fCtx.arc(x, y, 13, 0.15 * Math.PI, 0.85 * Math.PI);
      fCtx.stroke();
    }
  }

  const featherColor = new THREE.CanvasTexture(featherCanvas);
  featherColor.colorSpace = THREE.SRGBColorSpace;
  featherColor.anisotropy = maxAnisotropy;

  // 4. Radial Glow Texture (Sun & Berry Aura)
  const [glowCanvas, gCtx] = makeCanvas(256, 256);
  const gGrad = gCtx.createRadialGradient(128, 128, 8, 128, 128, 128);
  gGrad.addColorStop(0, 'rgba(255, 248, 224, 1)');
  gGrad.addColorStop(0.35, 'rgba(246, 215, 148, 0.55)');
  gGrad.addColorStop(0.7, 'rgba(246, 215, 148, 0.15)');
  gGrad.addColorStop(1, 'rgba(246, 215, 148, 0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 256, 256);

  const radialGlow = new THREE.CanvasTexture(glowCanvas);
  radialGlow.colorSpace = THREE.SRGBColorSpace;

  // 5. Contact Shadow Texture
  const [shadowCanvas, sCtx] = makeCanvas(256, 256);
  const sGrad = sCtx.createRadialGradient(128, 128, 12, 128, 128, 124);
  sGrad.addColorStop(0, 'rgba(28, 28, 23, 0.65)');
  sGrad.addColorStop(0.55, 'rgba(28, 28, 23, 0.25)');
  sGrad.addColorStop(1, 'rgba(28, 28, 23, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 256);

  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    barkColor,
    barkBump,
    meadowColor,
    featherColor,
    radialGlow,
    contactShadow,
    dispose: () => {
      barkColor.dispose();
      barkBump.dispose();
      meadowColor.dispose();
      featherColor.dispose();
      radialGlow.dispose();
      contactShadow.dispose();
    },
  };
}

export function createMilestoneBannerTexture(label: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 96);
  ctx.clearRect(0, 0, 512, 96);

  ctx.fillStyle = '#FDF9F1';
  ctx.strokeStyle = '#3D2B1F';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(12, 14, 488, 68, 34);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#004548';
  ctx.font = '700 30px "Spline Sans Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 49);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
