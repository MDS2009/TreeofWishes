import * as THREE from 'three';

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  maxAnisotropy: number,
  isColor = true,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

export interface RoomTextureSet {
  woodFloor: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  rugMain: THREE.CanvasTexture;
  rugSmall: THREE.CanvasTexture;
  wallPlaster: THREE.CanvasTexture;
  parchment: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createRoomTextures(maxAnisotropy: number): RoomTextureSet {
  const woodFloor = createCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const planks = 8;
      const pw = w / planks;
      const tones = ['#9d6f49', '#a6774f', '#926440', '#aa7c54', '#976944', '#a1734c', '#8f613e', '#a87a52'];
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = tones[i % tones.length];
        ctx.fillRect(i * pw, 0, pw, h);
        // Subtle grain streaks
        for (let s = 0; s < 22; s++) {
          ctx.fillStyle = s % 2 === 0 ? 'rgba(65, 38, 20, 0.08)' : 'rgba(255, 224, 185, 0.07)';
          const gx = i * pw + ((s * 17) % (pw - 2));
          ctx.fillRect(gx, 0, 1 + (s % 2), h);
        }
        // Horizontal plank joint offset per column
        const jointY = ((i * 193) % (h - 60)) + 30;
        ctx.fillStyle = 'rgba(55, 30, 16, 0.25)';
        ctx.fillRect(i * pw, jointY, pw, 2);
        // Vertical seam
        ctx.fillStyle = 'rgba(50, 28, 14, 0.35)';
        ctx.fillRect(i * pw, 0, 2, h);
      }
    },
    maxAnisotropy,
    true,
  );
  woodFloor.repeat.set(2, 2);

  const woodBump = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#888888';
      ctx.fillRect(0, 0, w, h);
      const planks = 8;
      const pw = w / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#969696' : '#7e7e7e';
        ctx.fillRect(i * pw + 1, 0, pw - 2, h);
        ctx.fillStyle = '#303030';
        ctx.fillRect(i * pw, 0, 2, h);
      }
    },
    maxAnisotropy,
    false,
  );
  woodBump.repeat.set(2, 2);

  const buildRug = (base: string, inner: string, border: string) =>
    createCanvasTexture(
      512,
      384,
      (ctx, w, h) => {
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = border;
        ctx.lineWidth = 22;
        ctx.strokeRect(28, 28, w - 56, h - 56);
        ctx.fillStyle = inner;
        ctx.fillRect(58, 58, w - 116, h - 116);
        ctx.strokeStyle = base;
        ctx.lineWidth = 6;
        ctx.strokeRect(72, 72, w - 144, h - 144);
        // Woven noise speckles
        for (let y = 0; y < h; y += 6) {
          ctx.fillStyle = y % 12 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
          ctx.fillRect(0, y, w, 2);
        }
      },
      maxAnisotropy,
      true,
    );

  const rugMain = buildRug('#c94d3b', '#e68c6c', '#f3d9bf');
  rugMain.wrapS = THREE.ClampToEdgeWrapping;
  rugMain.wrapT = THREE.ClampToEdgeWrapping;

  const rugSmall = buildRug('#b54236', '#d87e5c', '#f1dfc8');
  rugSmall.wrapS = THREE.ClampToEdgeWrapping;
  rugSmall.wrapT = THREE.ClampToEdgeWrapping;

  const wallPlaster = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#2b5061';
      ctx.fillRect(0, 0, w, h);

      // Deterministic PRNG (mulberry32) so plaster mottling has zero diagonal periodicity
      let seed = 4219;
      const rand = () => {
        seed |= 0;
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };

      // Broad soft plaster clouds wrapped seamlessly across tile edges
      for (let i = 0; i < 64; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 18 + rand() * 34;
        const light = rand() > 0.5;
        const color = light ? 'rgba(215, 232, 240, 0.024)' : 'rgba(8, 18, 26, 0.032)';
        for (const ox of [-w, 0, w]) {
          for (const oy of [-h, 0, h]) {
            const gx = x + ox;
            const gy = y + oy;
            if (gx + r < 0 || gx - r > w || gy + r < 0 || gy - r > h) continue;
            const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
            grad.addColorStop(0, color);
            grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(gx, gy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Fine matte plaster grain specks
      for (let i = 0; i < 900; i++) {
        const x = rand() * w;
        const y = rand() * h;
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255, 255, 255, 0.016)' : 'rgba(10, 20, 28, 0.022)';
        ctx.fillRect(x, y, 1 + rand() * 2, 1 + rand() * 2);
      }
    },
    maxAnisotropy,
    true,
  );
  wallPlaster.repeat.set(2, 1);

  const parchment = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#fff5e0';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d4bfa0';
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      // Handwritten ink lines
      ctx.fillStyle = '#2d3759';
      for (let i = 0; i < 6; i++) {
        const y = 48 + i * 26;
        ctx.fillRect(28, y, w - 56 - ((i * 23) % 52), 4);
      }
      // Small red wax seal dot
      ctx.fillStyle = '#c93a4b';
      ctx.beginPath();
      ctx.arc(w - 52, h - 42, 14, 0, Math.PI * 2);
      ctx.fill();
    },
    maxAnisotropy,
    true,
  );
  parchment.wrapS = THREE.ClampToEdgeWrapping;
  parchment.wrapT = THREE.ClampToEdgeWrapping;

  const contactShadow = createCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const grad = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
      grad.addColorStop(0, 'rgba(12, 16, 26, 0.42)');
      grad.addColorStop(0.55, 'rgba(12, 16, 26, 0.16)');
      grad.addColorStop(1, 'rgba(12, 16, 26, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },
    1,
    true,
  );
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  return {
    woodFloor,
    woodBump,
    rugMain,
    rugSmall,
    wallPlaster,
    parchment,
    contactShadow,
    dispose: () => {
      woodFloor.dispose();
      woodBump.dispose();
      rugMain.dispose();
      rugSmall.dispose();
      wallPlaster.dispose();
      parchment.dispose();
      contactShadow.dispose();
    },
  };
}

export function createNameTagTexture(label: string, isMine: boolean, isClaimed: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 68;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const trimmed = label.length > 14 ? `${label.slice(0, 13)}…` : label;
    ctx.font = '800 32px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(20, 24, 38, 0.92)';
    ctx.strokeText(trimmed, canvas.width / 2, canvas.height / 2);
    ctx.fillStyle = isMine ? '#ffe27a' : isClaimed ? '#b9d4ff' : '#ffffff';
    ctx.fillText(trimmed, canvas.width / 2, canvas.height / 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
