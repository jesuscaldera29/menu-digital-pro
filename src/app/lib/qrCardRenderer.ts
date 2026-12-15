import { Capacitor } from '@capacitor/core';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';

declare global {
  interface Window {
    AndroidDownloads?: {
      saveBase64File: (base64: string, filename: string, mimeType: string) => boolean;
      printCurrentPage: () => void;
    };
  }
}
import {
  buildMenuTargetUrl,
  CARD_SIZES,
  QR_TEMPLATES,
  type QrBusinessData,
  type QrCardEditorState,
} from './qrCardConfig';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/);
  if (!words.length || words[0] === '') return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function getBusinessInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export async function renderQrCardCanvas(
  business: QrBusinessData,
  state: QrCardEditorState,
  tableNumber?: string | null,
): Promise<HTMLCanvasElement> {
  const size = CARD_SIZES[state.cardSize] || CARD_SIZES.standard;
  const tpl = QR_TEMPLATES[state.templateId] || QR_TEMPLATES.gastronomic;
  const W = size.widthPx;
  const H = size.heightPx;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const accent = state.useBusinessColors
    ? business.themeColor || state.primaryColor || tpl.accent
    : state.primaryColor || tpl.accent;
  const bg = state.backgroundColor || tpl.background;
  const textColor = state.textColor || tpl.textColor;
  const font = `"${state.fontFamily || tpl.fontFamily}", system-ui, sans-serif`;

  // 1. Background
  if (tpl.backgroundType === 'gradient') {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, bg);
    grad.addColorStop(1, state.secondaryColor || '#1c1917');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = bg;
  }
  ctx.fillRect(0, 0, W, H);

  // Optional background image
  if (state.backgroundImageUrl) {
    const bgImg = await loadImage(state.backgroundImageUrl);
    if (bgImg) {
      const scale = Math.max(W / bgImg.width, H / bgImg.height);
      const dw = bgImg.width * scale;
      const dh = bgImg.height * scale;
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.drawImage(bgImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    }
  }

  // 2. Decorations
  ctx.save();
  if (tpl.decorations === 'organic_curves') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.arc(W * 0.92, H * 0.08, W * 0.34, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.arc(W * 0.06, H * 0.88, W * 0.42, 0, Math.PI * 2);
    ctx.fill();
  } else if (tpl.decorations === 'elegant_border') {
    const pad = W * 0.045;
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(4, W * 0.005);
    ctx.globalAlpha = 0.85;
    roundRect(ctx, pad, pad, W - pad * 2, H - pad * 2, W * 0.025);
    ctx.stroke();

    const innerPad = W * 0.062;
    ctx.lineWidth = Math.max(2, W * 0.002);
    ctx.globalAlpha = 0.4;
    roundRect(ctx, innerPad, innerPad, W - innerPad * 2, H - innerPad * 2, W * 0.018);
    ctx.stroke();
  } else if (tpl.decorations === 'minimal_curves') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W * 0.45, 0);
    ctx.quadraticCurveTo(W * 0.18, H * 0.12, 0, H * 0.24);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(W, H);
    ctx.lineTo(W * 0.55, H);
    ctx.quadraticCurveTo(W * 0.82, H * 0.88, W, H * 0.76);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const isSquare = state.cardSize === 'square';
  const showTable = Boolean(tableNumber && tableNumber.trim() && state.showTableNumber);
  const sideTable = showTable && tpl.tableStyle === 'vertical_badge' && !isSquare;
  let cursorY = H * (isSquare ? 0.075 : 0.08);

  // 3. Logo / Business Initials
  if (state.showBusinessLogo) {
    const logoSize = Math.round(W * (isSquare ? 0.12 : 0.145));
    const logoX = (W - logoSize) / 2;
    const logoImg = business.logoUrl ? await loadImage(business.logoUrl) : null;

    ctx.save();
    roundRect(ctx, logoX, cursorY, logoSize, logoSize, logoSize * 0.24);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();

    if (logoImg) {
      const pad = logoSize * 0.08;
      const avail = logoSize - pad * 2;
      const ratio = Math.min(avail / logoImg.width, avail / logoImg.height);
      const rw = logoImg.width * ratio;
      const rh = logoImg.height * ratio;
      ctx.drawImage(logoImg, logoX + (logoSize - rw) / 2, cursorY + (logoSize - rh) / 2, rw, rh);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(logoX, cursorY, logoSize, logoSize);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${Math.round(logoSize * 0.38)}px ${font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(getBusinessInitials(business.name), W / 2, cursorY + logoSize / 2);
    }
    ctx.restore();
    cursorY += logoSize + H * 0.025;
  }

  // 4. Business Name
  if (state.showBusinessName && business.name) {
    ctx.fillStyle = accent;
    ctx.font = `800 ${Math.round(W * 0.036)}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(business.name.toUpperCase(), W / 2, cursorY);
    cursorY += W * 0.05;
  }

  // 5. Title
  if (state.title) {
    ctx.fillStyle = textColor;
    ctx.font = `${tpl.fontWeight} ${Math.round(W * (isSquare ? 0.058 : 0.068))}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const titleLines = wrapText(ctx, state.title, W * 0.82);
    for (const line of titleLines.slice(0, 2)) {
      ctx.fillText(line, W / 2, cursorY);
      cursorY += W * (isSquare ? 0.068 : 0.078);
    }
    cursorY += H * 0.012;
  }

  // 6. QR Code (+ optional side table badge)
  const qrOuterPercent = Math.min(Math.max(state.qrWidthPercent || tpl.qrWidthPercent, 45), 76) / 100;
  const maxQrByHeight = H * (state.showCommercialImage && state.commercialImageUrl ? 0.34 : 0.42);
  const qrContainerSize = Math.min(
    Math.round(W * (sideTable ? qrOuterPercent * 0.86 : qrOuterPercent)),
    Math.round(maxQrByHeight),
  );

  const targetUrl = buildMenuTargetUrl(business, tableNumber);
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, targetUrl, {
    width: Math.round(qrContainerSize * 0.88),
    margin: 4,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });

  const badgeW = sideTable ? Math.round(W * 0.21) : 0;
  const gap = sideTable ? Math.round(W * 0.04) : 0;
  const groupW = qrContainerSize + badgeW + gap;
  const qrX = sideTable ? (W - groupW) / 2 : (W - qrContainerSize) / 2;
  const qrY = cursorY;

  // White card behind QR
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = W * 0.03;
  ctx.shadowOffsetY = W * 0.01;
  roundRect(ctx, qrX, qrY, qrContainerSize, qrContainerSize, W * 0.036);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  if (tpl.inkSaving) {
    ctx.save();
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(4, W * 0.005);
    roundRect(ctx, qrX, qrY, qrContainerSize, qrContainerSize, W * 0.036);
    ctx.stroke();
    ctx.restore();
  }

  const qrInnerPad = (qrContainerSize - qrCanvas.width) / 2;
  ctx.drawImage(qrCanvas, qrX + qrInnerPad, qrY + qrInnerPad);

  if (sideTable && tableNumber) {
    const bx = qrX + qrContainerSize + gap;
    ctx.save();
    roundRect(ctx, bx, qrY, badgeW, qrContainerSize, W * 0.032);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(W * 0.032)}px ${font}`;
    ctx.fillText((state.tableLabel || 'MESA').toUpperCase(), bx + badgeW / 2, qrY + qrContainerSize * 0.34);
    ctx.font = `800 ${Math.round(W * 0.085)}px ${font}`;
    ctx.fillText(tableNumber, bx + badgeW / 2, qrY + qrContainerSize * 0.62);
    ctx.restore();
  }

  cursorY += qrContainerSize + H * 0.028;

  // 7. Instructions
  if (state.instructions) {
    ctx.fillStyle = textColor;
    ctx.globalAlpha = 0.9;
    ctx.font = `600 ${Math.round(W * (isSquare ? 0.03 : 0.033))}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const instLines = wrapText(ctx, state.instructions, W * 0.8);
    for (const line of instLines.slice(0, 2)) {
      ctx.fillText(line, W / 2, cursorY);
      cursorY += W * 0.042;
    }
    ctx.globalAlpha = 1;
    cursorY += H * 0.015;
  }

  // 8. Horizontal / Rounded Table Badge
  if (showTable && tableNumber && !sideTable) {
    const labelText = `${(state.tableLabel || 'Mesa').toUpperCase()} ${tableNumber}`;
    ctx.font = `800 ${Math.round(W * 0.042)}px ${font}`;
    const textW = ctx.measureText(labelText).width;
    const pillW = Math.min(W * 0.72, textW + W * 0.14);
    const pillH = Math.round(W * 0.088);
    const pillX = (W - pillW) / 2;

    ctx.save();
    roundRect(
      ctx,
      pillX,
      cursorY,
      pillW,
      pillH,
      tpl.tableStyle === 'rounded_badge' ? pillH / 2 : W * 0.022,
    );
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, W / 2, cursorY + pillH / 2);
    ctx.restore();

    cursorY += pillH + H * 0.02;
  }

  // 9. Optional Commercial Image
  const footerReserve = H * 0.075;
  if (state.showCommercialImage && state.commercialImageUrl && !isSquare) {
    const availH = H - footerReserve - cursorY - H * 0.015;
    if (availH > H * 0.09) {
      const cImg = await loadImage(state.commercialImageUrl);
      if (cImg) {
        const boxW = W * 0.8;
        const boxX = (W - boxW) / 2;
        ctx.save();
        roundRect(ctx, boxX, cursorY, boxW, availH, W * 0.028);
        ctx.clip();
        const scale = Math.max(boxW / cImg.width, availH / cImg.height);
        const rw = cImg.width * scale;
        const rh = cImg.height * scale;
        ctx.drawImage(cImg, boxX + (boxW - rw) / 2, cursorY + (availH - rh) / 2, rw, rh);
        ctx.restore();
      }
    }
  }

  // 10. Discreet Footer
  if (state.footer) {
    ctx.save();
    ctx.fillStyle = textColor;
    ctx.globalAlpha = 0.58;
    ctx.font = `600 ${Math.round(W * 0.023)}px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(state.footer, W / 2, H - H * 0.032);
    ctx.restore();
  }

  return canvas;
}

export async function renderQrOnlyCanvas(
  business: QrBusinessData,
  tableNumber?: string | null,
): Promise<HTMLCanvasElement> {
  const targetUrl = buildMenuTargetUrl(business, tableNumber);
  const canvas = document.createElement('canvas');
  await QRCode.toCanvas(canvas, targetUrl, {
    width: 1000,
    margin: 4,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });
  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('No se pudo generar la imagen'));
    }, 'image/png', 1);
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(blob);
  });
}

export async function triggerBlobDownload(blob: Blob, filename: string) {
  if (Capacitor.isNativePlatform()) {
    if (window.AndroidDownloads?.saveBase64File) {
      const base64 = await blobToBase64(blob);
      const ok = window.AndroidDownloads.saveBase64File(base64, filename, blob.type || 'application/octet-stream');
      if (ok) return;
    }
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return;
    }
    throw new Error('Actualiza la APK a la última versión para guardar archivos en Descargas');
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadCardPdf(
  business: QrBusinessData,
  state: QrCardEditorState,
  tableNumber?: string | null,
) {
  const spec = CARD_SIZES[state.cardSize] || CARD_SIZES.standard;
  const canvas = await renderQrCardCanvas(business, state, tableNumber);
  const dataUrl = canvas.toDataURL('image/png', 1);

  const widthMm = spec.widthCm * 10;
  const heightMm = spec.heightCm * 10;
  const pdf = new jsPDF({
    orientation: widthMm > heightMm ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [widthMm, heightMm],
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, widthMm, heightMm);
  const suffix = tableNumber ? `mesa-${tableNumber}` : 'general';
  const pdfBlob = pdf.output('blob');
  await triggerBlobDownload(pdfBlob, `${business.slug}-${suffix}.pdf`);
}

export async function downloadAllTablesA4Pdf(
  business: QrBusinessData,
  state: QrCardEditorState,
  tableNumbers: string[],
) {
  const spec = CARD_SIZES[state.cardSize] || CARD_SIZES.standard;
  const cardW = spec.widthCm * 10;
  const cardH = spec.heightCm * 10;
  const pageW = 210;
  const pageH = 297;
  const margin = 5;
  const gap = 4;

  const cols = Math.max(1, Math.floor((pageW - margin * 2 + gap) / (cardW + gap)));
  const rows = Math.max(1, Math.floor((pageH - margin * 2 + gap) / (cardH + gap)));
  const perPage = cols * rows;

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  for (let i = 0; i < tableNumbers.length; i++) {
    if (i > 0 && i % perPage === 0) pdf.addPage();
    const pos = i % perPage;
    const col = pos % cols;
    const row = Math.floor(pos / cols);
    const x = margin + col * (cardW + gap);
    const y = margin + row * (cardH + gap);

    const canvas = await renderQrCardCanvas(business, state, tableNumbers[i]);
    const dataUrl = canvas.toDataURL('image/png', 1);
    pdf.addImage(dataUrl, 'PNG', x, y, cardW, cardH);

    // Cut guides
    pdf.setDrawColor(160, 160, 160);
    pdf.setLineWidth(0.2);
    pdf.rect(x, y, cardW, cardH);
  }

  const pdfBlob = pdf.output('blob');
  await triggerBlobDownload(pdfBlob, `${business.slug}-tarjetas-a4.pdf`);
}

export async function downloadAllTablesZip(
  business: QrBusinessData,
  state: QrCardEditorState,
  tableNumbers: string[],
) {
  const zip = new JSZip();
  for (const num of tableNumbers) {
    const canvas = await renderQrCardCanvas(business, state, num);
    const blob = await canvasToBlob(canvas);
    zip.file(`${business.slug}-mesa-${num}.png`, blob);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  await triggerBlobDownload(zipBlob, `${business.slug}-tarjetas-qr.zip`);
}
