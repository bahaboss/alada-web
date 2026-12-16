/**
 * Dynamic high-resolution (1024x1440) Canvas 2D texture generators for
 * ALADA 3D <Lanyard /> Doctor ID Badges & Citizen Medical ID Cards.
 */

export interface DoctorLanyardCardData {
  id: string;
  specialization: string;
  department: string;
  regionLabel: string;
  hospitalName: string;
  hospitalAddress: string;
  accentHex: string;
  photoUrl?: string;
}

export interface CitizenLanyardCardData {
  fullName: string;
  regionLabel: string;
  bloodTypeLabel: string;
  age: number;
  passportNumber?: string | null;
  biometricVerified?: boolean;
  allergies?: string | null;
  chronicDiseases?: string | null;
  visionLabel: string;
  photoUrl?: string | null;
}

const CARD_W = 1024;
const CARD_H = 1440;

function loadImgSafe(url?: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 2,
): number {
  const words = text.split(/\s+/);
  let line = '';
  let drawn = 0;
  let curY = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      drawn++;
      if (drawn >= maxLines) {
        ctx.fillText(`${line.slice(0, -1)}…`, x, curY);
        return curY + lineHeight;
      }
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
    curY += lineHeight;
  }
  return curY;
}

function drawSyntheticQr(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, seedStr: string) {
  const cells = 11;
  const cell = size / cells;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, x - 14, y - 14, size + 28, size + 28, 22);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const isCorner =
        (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);
      const bit = ((hash >>> ((r * 7 + c * 13) % 24)) ^ (r * 31 + c * 17)) & 1;
      if (isCorner || bit === 1) {
        ctx.fillRect(x + c * cell + 1, y + r * cell + 1, cell - 2, cell - 2);
      }
    }
  }
}

export function buildAladaStrapTexture(label = 'ALADA  ·  SAGLYK  ·  24/7  ·  '): string {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  grad.addColorStop(0, '#0b1630');
  grad.addColorStop(0.5, '#0f2752');
  grad.addColorStop(1, '#0b1630');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top & bottom sky-blue woven edge stripes
  ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.fillRect(0, 10, canvas.width, 4);
  ctx.fillRect(0, canvas.height - 14, canvas.width, 4);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.repeat(2), 28, canvas.height / 2 + 2);

  return canvas.toDataURL('image/png');
}

export async function buildDoctorLanyardTextures(
  data: DoctorLanyardCardData,
): Promise<{ front: string; back: string }> {
  const photo = await loadImgSafe(data.photoUrl ?? '/images/alada-doctor-avatar.jpg');

  // --- FRONT FACE ---
  const fCanvas = document.createElement('canvas');
  fCanvas.width = CARD_W;
  fCanvas.height = CARD_H;
  const f = fCanvas.getContext('2d');
  if (f) {
    const bg = f.createLinearGradient(0, 0, CARD_W, CARD_H);
    bg.addColorStop(0, '#071024');
    bg.addColorStop(0.52, '#0f1f42');
    bg.addColorStop(1, '#091224');
    f.fillStyle = bg;
    f.fillRect(0, 0, CARD_W, CARD_H);

    // Top pastel/accent header glow band (below lanyard slot)
    const accentGlow = f.createRadialGradient(CARD_W * 0.5, 290, 40, CARD_W * 0.5, 340, 520);
    accentGlow.addColorStop(0, `${data.accentHex}55`);
    accentGlow.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = accentGlow;
    f.fillRect(0, 0, CARD_W, 900);

    // Brand label below hole slot
    f.fillStyle = '#38bdf8';
    f.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
    f.textAlign = 'center';
    f.fillText('ALADA  ·  LUKMAN ŞAHADATNAMASY', CARD_W / 2, 225);

    // Circular Doctor Portrait Frame
    const cx = CARD_W / 2;
    const cy = 515;
    const r = 210;
    f.save();
    f.beginPath();
    f.arc(cx, cy, r + 14, 0, Math.PI * 2);
    f.fillStyle = data.accentHex;
    f.fill();
    f.beginPath();
    f.arc(cx, cy, r, 0, Math.PI * 2);
    f.clip();
    if (photo) {
      const scale = Math.max((r * 2) / photo.width, (r * 2) / photo.height);
      const pw = photo.width * scale;
      const ph = photo.height * scale;
      f.drawImage(photo, cx - pw / 2, cy - ph / 2, pw, ph);
    } else {
      f.fillStyle = '#1e293b';
      f.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    f.restore();

    // Verified green check dot
    f.beginPath();
    f.arc(cx + 150, cy + 150, 40, 0, Math.PI * 2);
    f.fillStyle = '#10b981';
    f.fill();
    f.lineWidth = 8;
    f.strokeStyle = '#071024';
    f.stroke();
    f.fillStyle = '#ffffff';
    f.font = '900 44px system-ui, sans-serif';
    f.fillText('✓', cx + 150, cy + 165);

    // Specialty Pill
    const pillW = 420;
    f.fillStyle = data.accentHex;
    drawRoundedRect(f, cx - pillW / 2, 775, pillW, 64, 32);
    f.fill();
    f.fillStyle = '#0f172a';
    f.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText(data.department.toUpperCase(), cx, 818);

    // Doctor Specialization / Title
    f.fillStyle = '#ffffff';
    f.font = '800 54px "Plus Jakarta Sans", system-ui, sans-serif';
    const nextY = drawWrappedText(f, data.specialization, cx, 925, 860, 66, 2);

    // Region & Hospital
    f.fillStyle = '#94a3b8';
    f.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText(data.regionLabel, cx, nextY + 24);

    f.fillStyle = '#cbd5e1';
    f.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif';
    drawWrappedText(f, data.hospitalName, cx, nextY + 86, 840, 42, 2);

    // Footer status strip
    f.fillStyle = 'rgba(255,255,255,0.08)';
    drawRoundedRect(f, 84, 1255, CARD_W - 168, 108, 28);
    f.fill();
    f.fillStyle = '#34d399';
    f.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText('● ŞU GÜN ELÝETERLI  ·  09:00 – 17:00', cx, 1320);
  }

  // --- BACK FACE ---
  const bCanvas = document.createElement('canvas');
  bCanvas.width = CARD_W;
  bCanvas.height = CARD_H;
  const b = bCanvas.getContext('2d');
  if (b) {
    b.fillStyle = '#071024';
    b.fillRect(0, 0, CARD_W, CARD_H);

    b.fillStyle = data.accentHex;
    b.fillRect(0, 0, CARD_W, 24);

    b.textAlign = 'left';
    b.fillStyle = '#38bdf8';
    b.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
    b.fillText('ALADA SANLY KLINIKA PASPORTY', 92, 250);

    b.fillStyle = '#ffffff';
    b.font = '800 48px "Plus Jakarta Sans", system-ui, sans-serif';
    drawWrappedText(b, data.specialization, 92, 330, 840, 58, 2);

    // Info Blocks
    const rows = [
      { k: 'UGUR / BÖLÜM', v: data.department },
      { k: 'WELAÝAT / ŞÄHER', v: data.regionLabel },
      { k: 'HASSAHANA', v: data.hospitalName },
      { k: 'SALGYSY', v: data.hospitalAddress || `${data.regionLabel}, Saglyk şaýoly` },
      { k: 'KABUL EDIŞ GÖRNÜŞI', v: 'Ýüzbe-ýüz we Onlaýn wideo-maslahat' },
    ];
    let y = 480;
    for (const row of rows) {
      b.fillStyle = '#64748b';
      b.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      b.fillText(row.k, 92, y);
      b.fillStyle = '#f1f5f9';
      b.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
      y = drawWrappedText(b, row.v, 92, y + 42, 840, 42, 2) + 28;
    }

    // Bottom QR + Verification Seal
    drawSyntheticQr(b, 92, 1110, 210, data.id);
    b.fillStyle = '#ffffff';
    b.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
    b.fillText('TASSYKLANAN LUKMAN', 350, 1175);
    b.fillStyle = '#94a3b8';
    b.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
    b.fillText(`ID: ${data.id.slice(0, 10).toUpperCase()}`, 350, 1225);
    b.fillStyle = '#34d399';
    b.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    b.fillText('ALADA 24/7 Saglyk Ekosistemasy', 350, 1278);
  }

  return {
    front: fCanvas.toDataURL('image/png'),
    back: bCanvas.toDataURL('image/png'),
  };
}

export async function buildCitizenLanyardTextures(
  data: CitizenLanyardCardData,
): Promise<{ front: string; back: string }> {
  const photo = await loadImgSafe(data.photoUrl);

  // --- FRONT FACE ---
  const fCanvas = document.createElement('canvas');
  fCanvas.width = CARD_W;
  fCanvas.height = CARD_H;
  const f = fCanvas.getContext('2d');
  if (f) {
    const bg = f.createLinearGradient(0, 0, CARD_W, CARD_H);
    bg.addColorStop(0, '#071326');
    bg.addColorStop(0.45, '#0b2545');
    bg.addColorStop(1, '#061529');
    f.fillStyle = bg;
    f.fillRect(0, 0, CARD_W, CARD_H);

    // Subtle emerald/rose medical glow
    const glow = f.createRadialGradient(CARD_W * 0.5, 420, 40, CARD_W * 0.5, 420, 540);
    glow.addColorStop(0, 'rgba(16, 185, 129, 0.28)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    f.fillStyle = glow;
    f.fillRect(0, 0, CARD_W, 950);

    const cx = CARD_W / 2;
    f.textAlign = 'center';
    f.fillStyle = '#34d399';
    f.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText('ALADA  ·  RAÝAT SAGLYK ŞAHADATNAMASY', cx, 225);

    // Avatar
    const cy = 490;
    const r = 195;
    f.save();
    f.beginPath();
    f.arc(cx, cy, r + 12, 0, Math.PI * 2);
    f.fillStyle = '#10b981';
    f.fill();
    f.beginPath();
    f.arc(cx, cy, r, 0, Math.PI * 2);
    f.clip();
    if (photo) {
      const scale = Math.max((r * 2) / photo.width, (r * 2) / photo.height);
      const pw = photo.width * scale;
      const ph = photo.height * scale;
      f.drawImage(photo, cx - pw / 2, cy - ph / 2, pw, ph);
    } else {
      f.fillStyle = '#0f294a';
      f.fillRect(cx - r, cy - r, r * 2, r * 2);
      const initials = data.fullName
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => s[0] ?? '')
        .join('')
        .toUpperCase();
      f.fillStyle = '#34d399';
      f.font = '800 130px "Plus Jakarta Sans", system-ui, sans-serif';
      f.fillText(initials || 'AL', cx, cy + 46);
    }
    f.restore();

    // Name & Region
    f.fillStyle = '#ffffff';
    f.font = '800 56px "Plus Jakarta Sans", system-ui, sans-serif';
    drawWrappedText(f, data.fullName, cx, 775, 860, 68, 2);

    f.fillStyle = '#94a3b8';
    f.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText(data.regionLabel, cx, 865);

    // 2 Glass Stat Cards (Blood Type + Biometric ID)
    f.fillStyle = 'rgba(225, 29, 72, 0.18)';
    drawRoundedRect(f, 84, 940, 405, 195, 32);
    f.fill();
    f.strokeStyle = 'rgba(244, 63, 94, 0.45)';
    f.lineWidth = 4;
    f.stroke();

    f.fillStyle = '#fda4af';
    f.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText('GAN TOPARY', 286, 1005);
    f.fillStyle = '#ffffff';
    f.font = '900 74px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText(data.bloodTypeLabel, 286, 1095);

    f.fillStyle = 'rgba(16, 185, 129, 0.16)';
    drawRoundedRect(f, 535, 940, 405, 195, 32);
    f.fill();
    f.strokeStyle = 'rgba(52, 211, 153, 0.45)';
    f.lineWidth = 4;
    f.stroke();

    f.fillStyle = '#6ee7b7';
    f.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText('BIOMETRIK ID', 737, 1005);
    f.fillStyle = '#ffffff';
    f.font = '800 38px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText(data.biometricVerified ? '✓ Tassyklanan' : 'Hasaba alnan', 737, 1085);

    // Passport / Footer bar
    f.fillStyle = 'rgba(255,255,255,0.08)';
    drawRoundedRect(f, 84, 1210, CARD_W - 168, 125, 30);
    f.fill();
    f.fillStyle = '#e2e8f0';
    f.font = '700 32px "Plus Jakarta Sans", system-ui, sans-serif';
    f.fillText(
      `PASPORT: ${data.passportNumber ?? 'TM-ALADA-2026'}   ·   ${data.age} ÝAŞ`,
      cx,
      1284,
    );
  }

  // --- BACK FACE ---
  const bCanvas = document.createElement('canvas');
  bCanvas.width = CARD_W;
  bCanvas.height = CARD_H;
  const b = bCanvas.getContext('2d');
  if (b) {
    b.fillStyle = '#071326';
    b.fillRect(0, 0, CARD_W, CARD_H);

    b.fillStyle = '#e11d48';
    b.fillRect(0, 0, CARD_W, 24);

    b.textAlign = 'left';
    b.fillStyle = '#fda4af';
    b.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
    b.fillText('GYSSAGLY TIZ KÖMEK MAGLUMATY', 92, 250);

    b.fillStyle = '#ffffff';
    b.font = '800 48px "Plus Jakarta Sans", system-ui, sans-serif';
    b.fillText(data.fullName, 92, 325);

    const rows = [
      { k: 'GAN TOPARY', v: data.bloodTypeLabel },
      { k: 'ALLERGIÝALAR', v: data.allergies || 'Bellik ýok' },
      { k: 'DOWAMLY KESELLER', v: data.chronicDiseases || 'Bellik ýok' },
      { k: 'GÖRÜŞ ELÝETERLILIGI', v: data.visionLabel },
    ];
    let y = 445;
    for (const row of rows) {
      b.fillStyle = '#64748b';
      b.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      b.fillText(row.k, 92, y);
      b.fillStyle = '#f8fafc';
      b.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
      y = drawWrappedText(b, row.v, 92, y + 44, 840, 44, 2) + 32;
    }

    drawSyntheticQr(b, 92, 1105, 210, `${data.fullName}-${data.bloodTypeLabel}`);
    b.fillStyle = '#ffffff';
    b.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
    b.fillText('ALADA 24/7 SOS GORAGY', 350, 1175);
    b.fillStyle = '#94a3b8';
    b.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
    b.fillText('Karty öwürmek üçin basyň', 350, 1228);
    b.fillStyle = '#38bdf8';
    b.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
    b.fillText('Türkmenistan Milli Saglyk Tory', 350, 1280);
  }

  return {
    front: fCanvas.toDataURL('image/png'),
    back: bCanvas.toDataURL('image/png'),
  };
}
