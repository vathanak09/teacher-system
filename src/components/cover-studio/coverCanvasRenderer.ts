import {
  COVER_BG_PRESETS,
  COVER_RATIOS,
  CoverBgPreset,
  CoverDesignState,
  resolveCoverExportDimensions,
} from './coverStudioTypes';

export interface CoverRenderAssets {
  bgImage?: HTMLImageElement | null;
  avatarImg?: HTMLImageElement | null;
}

export interface ActiveCoverTheme {
  isDark: boolean;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  cardBg: string;
  cardBorder: string;
  patternColor: string;
  preset: CoverBgPreset;
}

export function roundRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + radius, y);
  c.arcTo(x + w, y, x + w, y + h, radius);
  c.arcTo(x + w, y + h, x, y + h, radius);
  c.arcTo(x, y + h, x, y, radius);
  c.arcTo(x, y, x + w, y, radius);
  c.closePath();
}

/**
 * Smart text wrapping supporting both Khmer (no spaces via Intl.Segmenter) and Latin text.
 */
export function wrapTextLines(
  c: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = (text || '').split('\n');
  const lines: string[] = [];
  let segmenter: { segment: (input: string) => Iterable<{ segment: string }> } | null = null;

  try {
    const SegmenterCtor = (Intl as unknown as { Segmenter?: new (loc: string, opts: { granularity: string }) => { segment: (input: string) => Iterable<{ segment: string }> } })?.Segmenter;
    if (typeof SegmenterCtor === 'function') {
      segmenter = new SegmenterCtor('km', { granularity: 'word' });
    }
  } catch {
    segmenter = null;
  }

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }

    let tokens: string[] = [];
    if (segmenter) {
      for (const seg of segmenter.segment(para)) {
        tokens.push(seg.segment);
      }
    } else {
      tokens = para.match(/\S+\s*/g) || [para];
    }

    let currentLine = '';
    for (const token of tokens) {
      const testLine = currentLine + token;
      if (c.measureText(testLine).width > maxWidth && currentLine.trim() !== '') {
        lines.push(currentLine.trimEnd());
        currentLine = token.trimStart();
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine.trim() !== '') {
      lines.push(currentLine.trimEnd());
    }
  }
  return lines;
}

export function drawImageCover(
  c: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (!img.width || !img.height) return;
  const imgRatio = img.width / img.height;
  const targetRatio = w / h;
  let drawW: number;
  let drawH: number;
  let offsetX: number;
  let offsetY: number;

  if (imgRatio > targetRatio) {
    drawH = h;
    drawW = img.width * (h / img.height);
    offsetX = x - (drawW - w) / 2;
    offsetY = y;
  } else {
    drawW = w;
    drawH = img.height * (w / img.width);
    offsetX = x;
    offsetY = y - (drawH - h) / 2;
  }
  c.drawImage(img, offsetX, offsetY, drawW, drawH);
}

export function getActiveCoverTheme(state: CoverDesignState): ActiveCoverTheme {
  const preset =
    COVER_BG_PRESETS.find((p) => p.id === state.presetId) || COVER_BG_PRESETS[0];

  if (state.bgMode === 'preset') {
    return {
      isDark: preset.isDark,
      textPrimary: preset.isDark ? '#ffffff' : '#0f172a',
      textSecondary: preset.isDark ? 'rgba(255, 255, 255, 0.82)' : 'rgba(15, 23, 42, 0.74)',
      textMuted: preset.isDark ? 'rgba(255, 255, 255, 0.68)' : 'rgba(15, 23, 42, 0.58)',
      accent: preset.accent,
      badgeBg: preset.badgeBg,
      badgeBorder: preset.badgeBorder,
      badgeText: preset.badgeText,
      cardBg: preset.isDark ? 'rgba(15, 23, 42, 0.45)' : 'rgba(255, 255, 255, 0.80)',
      cardBorder: preset.isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(15, 23, 42, 0.12)',
      patternColor: preset.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.07)',
      preset,
    };
  }

  const isDark = state.bgMode === 'image' ? true : state.customIsDark;
  return {
    isDark,
    textPrimary: isDark ? '#ffffff' : '#0f172a',
    textSecondary: isDark ? 'rgba(255, 255, 255, 0.84)' : 'rgba(15, 23, 42, 0.74)',
    textMuted: isDark ? 'rgba(255, 255, 255, 0.68)' : 'rgba(15, 23, 42, 0.58)',
    accent: isDark ? '#38bdf8' : '#4f46e5',
    badgeBg: isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.08)',
    badgeBorder: isDark ? 'rgba(255, 255, 255, 0.38)' : 'rgba(15, 23, 42, 0.2)',
    badgeText: isDark ? '#ffffff' : '#0f172a',
    cardBg: isDark ? 'rgba(15, 23, 42, 0.50)' : 'rgba(255, 255, 255, 0.84)',
    cardBorder: isDark ? 'rgba(255, 255, 255, 0.22)' : 'rgba(15, 23, 42, 0.12)',
    patternColor: isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.07)',
    preset,
  };
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  theme: ActiveCoverTheme,
  bgImage?: HTMLImageElement | null
) {
  if (state.bgMode === 'image' && bgImage) {
    const blurPx = Math.max(0, state.bgBlur || 0);
    if (blurPx > 0) {
      ctx.save();
      const bleed = blurPx * 2.5;
      if ('filter' in ctx) {
        ctx.filter = `blur(${blurPx}px)`;
      }
      drawImageCover(ctx, bgImage, -bleed, -bleed, W + bleed * 2, H + bleed * 2);
      ctx.restore();
    } else {
      drawImageCover(ctx, bgImage, 0, 0, W, H);
    }

    const alpha = Math.max(0, Math.min(0.95, (state.bgOverlay || 0) / 100));
    const overlayGrad = ctx.createLinearGradient(0, 0, W, H);
    overlayGrad.addColorStop(0, `rgba(15, 23, 42, ${Math.min(0.95, alpha + 0.12)})`);
    overlayGrad.addColorStop(1, `rgba(15, 23, 42, ${Math.max(0, alpha - 0.05)})`);
    ctx.fillStyle = overlayGrad;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  if (state.bgMode === 'custom-gradient') {
    const angleRad = (((state.customGradientAngle ?? 135) - 90) * Math.PI) / 180;
    const halfDiag = Math.sqrt(W * W + H * H) / 2;
    const cx = W / 2;
    const cy = H / 2;
    const dx = Math.cos(angleRad) * halfDiag;
    const dy = Math.sin(angleRad) * halfDiag;

    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    grad.addColorStop(0, state.customColorStart || '#1e1b4b');
    if (state.customUseMid && state.customColorMid) {
      grad.addColorStop(0.5, state.customColorMid);
    }
    grad.addColorStop(1, state.customColorEnd || '#4f46e5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const rad = ctx.createRadialGradient(W * 0.82, H * 0.2, 10, W * 0.82, H * 0.2, W * 0.48);
    rad.addColorStop(0, 'rgba(255,255,255,0.16)');
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  // Preset Multi-Stop Gradient + Glowing Mesh Orbs
  const p = theme.preset;
  const grad = ctx.createLinearGradient(0, 0, W, H);
  p.colors.forEach((col, i) => {
    grad.addColorStop(i / Math.max(1, p.colors.length - 1), col);
  });
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  p.orbs.forEach((orb) => {
    const cx = W * orb.x;
    const cy = H * orb.y;
    const radius = Math.max(W, H) * orb.r;
    const radGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    radGrad.addColorStop(0, orb.color);
    radGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, W, H);
  });
}

function drawPattern(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  theme: ActiveCoverTheme
) {
  if (state.pattern === 'none') return;

  ctx.save();
  if (state.pattern === 'dots') {
    ctx.fillStyle = theme.patternColor;
    const step = 36;
    for (let x = step / 2; x < W; x += step) {
      for (let y = step / 2; y < H; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (state.pattern === 'grid') {
    ctx.strokeStyle = theme.patternColor;
    ctx.lineWidth = 1;
    const step = 56;
    ctx.beginPath();
    for (let x = 0; x <= W; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = 0; y <= H; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();
  } else if (state.pattern === 'waves') {
    ctx.strokeStyle = theme.patternColor;
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      const baseY = H * 0.55 + i * 38;
      for (let x = 0; x <= W; x += 20) {
        const y = baseY + Math.sin(x * 0.006 + i * 0.8) * 32;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (state.pattern === 'diagonal') {
    ctx.strokeStyle = theme.patternColor;
    ctx.lineWidth = 1.5;
    const step = 42;
    ctx.beginPath();
    for (let x = -H; x < W + H; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
    }
    ctx.stroke();
  } else if (state.pattern === 'circles') {
    ctx.strokeStyle = theme.patternColor;
    ctx.lineWidth = 2;
    const rings = [
      { x: W * 0.92, y: H * 0.14, r: 140 },
      { x: W * 0.92, y: H * 0.14, r: 220 },
      { x: W * 0.92, y: H * 0.14, r: 300 },
      { x: W * 0.08, y: H * 0.9, r: 120 },
      { x: W * 0.08, y: H * 0.9, r: 200 },
    ];
    rings.forEach((ring) => {
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else if (state.pattern === 'plus') {
    ctx.strokeStyle = theme.patternColor;
    ctx.lineWidth = 1.8;
    const step = 64;
    const size = 6;
    ctx.beginPath();
    for (let x = 32; x < W; x += step) {
      for (let y = 32; y < H; y += step) {
        ctx.moveTo(x - size, y);
        ctx.lineTo(x + size, y);
        ctx.moveTo(x, y - size);
        ctx.lineTo(x, y + size);
      }
    }
    ctx.stroke();
  } else if (state.pattern === 'sparkles') {
    ctx.fillStyle = theme.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.12)';
    for (let i = 0; i < 42; i++) {
      const sx = (((i * 197 + 43) % 97) / 97) * W;
      const sy = (((i * 313 + 71) % 89) / 89) * H;
      const sr = i % 4 === 0 ? 4 : i % 2 === 0 ? 2.5 : 1.5;
      ctx.beginPath();
      if (i % 5 === 0) {
        ctx.moveTo(sx, sy - sr * 2.2);
        ctx.quadraticCurveTo(sx, sy, sx + sr * 2.2, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy + sr * 2.2);
        ctx.quadraticCurveTo(sx, sy, sx - sr * 2.2, sy);
        ctx.quadraticCurveTo(sx, sy, sx, sy - sr * 2.2);
      } else {
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  } else if (state.pattern === 'hexagons') {
    ctx.strokeStyle = theme.patternColor;
    ctx.lineWidth = 1.3;
    const r = 34;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    for (let col = -1; col * dx < W + r * 2; col++) {
      for (let row = -1; row * dy < H + dy; row++) {
        const cx = col * dx;
        const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);
        ctx.beginPath();
        for (let s = 0; s < 6; s++) {
          const ang = (Math.PI / 3) * s;
          const vx = cx + r * Math.cos(ang);
          const vy = cy + r * Math.sin(ang);
          if (s === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  } else if (state.pattern === 'chevron') {
    ctx.strokeStyle = theme.patternColor;
    ctx.lineWidth = 1.6;
    const stepX = 64;
    const stepY = 48;
    const amp = 16;
    for (let y = 0; y <= H + stepY; y += stepY) {
      ctx.beginPath();
      for (let x = 0; x <= W + stepX; x += stepX) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + stepX / 2, y - amp);
        ctx.lineTo(x + stepX, y);
      }
      ctx.stroke();
    }
  } else if (state.pattern === 'khmer-corner') {
    const pad = 20;
    const len = Math.min(W, H) * 0.14;
    ctx.strokeStyle = theme.isDark ? 'rgba(251, 191, 36, 0.34)' : 'rgba(15, 23, 42, 0.18)';
    ctx.fillStyle = theme.accent;
    ctx.lineWidth = 2;

    const drawCorner = (sx: number, sy: number, dirX: number, dirY: number) => {
      ctx.beginPath();
      ctx.moveTo(sx, sy + dirY * len);
      ctx.lineTo(sx, sy);
      ctx.lineTo(sx + dirX * len, sy);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(sx + dirX * 10, sy + dirY * (len * 0.65));
      ctx.lineTo(sx + dirX * 10, sy + dirY * 10);
      ctx.lineTo(sx + dirX * (len * 0.65), sy + dirY * 10);
      ctx.stroke();

      // Corner diamond jewel
      const dx = sx + dirX * 22;
      const dy = sy + dirY * 22;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 5);
      ctx.lineTo(dx + 5, dy);
      ctx.lineTo(dx, dy + 5);
      ctx.lineTo(dx - 5, dy);
      ctx.closePath();
      ctx.fill();
    };

    drawCorner(pad, pad, 1, 1);
    drawCorner(W - pad, pad, -1, 1);
    drawCorner(pad, H - pad, 1, -1);
    drawCorner(W - pad, H - pad, -1, -1);
  } else if (state.pattern === 'mesh-rings') {
    ctx.strokeStyle = theme.patternColor;
    ctx.lineWidth = 1.5;
    const cx = W * 0.78;
    const cy = H * 0.42;
    [0.18, 0.32, 0.48, 0.66].forEach((factor, idx) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.35 + idx * 0.14);
      ctx.beginPath();
      ctx.ellipse(0, 0, W * factor, H * factor * 0.68, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }
  ctx.restore();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  state: CoverDesignState,
  x: number,
  y: number,
  text: string,
  options: {
    bg?: string;
    border?: string | null;
    textColor?: string;
    dotColor?: string | null;
    fontSize?: number;
    height?: number;
    padX?: number;
    centered?: boolean;
  } = {}
): number {
  const {
    bg = 'rgba(255, 255, 255, 0.16)',
    border = null,
    textColor = '#ffffff',
    dotColor = null,
    fontSize = 16,
    height = 38,
    padX = 18,
    centered = false,
  } = options;

  ctx.save();
  ctx.font = `700 ${fontSize}px ${state.fontFamily}`;
  const textWidth = ctx.measureText(text).width;
  const dotExtra = dotColor ? 18 : 0;
  const pillW = textWidth + padX * 2 + dotExtra;
  const startX = centered ? x - pillW / 2 : x;

  roundRectPath(ctx, startX, y, pillW, height, height / 2);
  ctx.fillStyle = bg;
  ctx.fill();

  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  let textX = startX + padX;
  if (dotColor) {
    ctx.beginPath();
    ctx.arc(startX + padX + 4, y + height / 2, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = dotColor;
    ctx.fill();
    textX += 18;
  }

  ctx.fillStyle = textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, textX, y + height / 2 + 1);
  ctx.restore();

  return pillW;
}

function drawForegroundIconBadge(
  ctx: CanvasRenderingContext2D,
  state: CoverDesignState,
  cx: number,
  cy: number,
  radius: number,
  theme: ActiveCoverTheme
) {
  const icon = (state.icon || '').trim();
  if (!icon) return;

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(15, 23, 42, 0.18)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = theme.isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.98)';
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = theme.isDark ? 'rgba(255, 255, 255, 0.34)' : 'rgba(15, 23, 42, 0.14)';
  ctx.stroke();

  const fontSize = Math.round(radius * 1.12);
  ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon, cx, cy + Math.round(radius * 0.05));
  ctx.restore();
}

/**
 * Floating English Level / Edition Hero Card rendered on the right in Left Layout.
 */
function drawRightLevelCard(
  ctx: CanvasRenderingContext2D,
  state: CoverDesignState,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: ActiveCoverTheme
) {
  ctx.save();
  ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 14;
  roundRectPath(ctx, x, y, w, h, 28);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, x, y, w, h, 28);
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top color accent strip clipped inside card
  ctx.save();
  roundRectPath(ctx, x, y, w, h, 28);
  ctx.clip();
  ctx.fillStyle = state.levelColor || theme.accent;
  ctx.fillRect(x, y, w, 10);
  ctx.restore();

  const centerX = x + w / 2;

  // Header label
  ctx.font = '700 13px "Inter", sans-serif';
  ctx.fillStyle = theme.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((state.levelHeader || 'LEVEL').toUpperCase(), centerX, y + 48);

  // Oversized code
  const codeStr = state.levelCode || 'B1';
  const codeSize = codeStr.length > 5 ? 38 : codeStr.length > 3 ? 52 : 76;
  ctx.font = `900 ${codeSize}px "Inter", sans-serif`;
  ctx.fillStyle = theme.textPrimary;
  ctx.fillText(codeStr, centerX, y + h * 0.47);

  // Accent divider
  roundRectPath(ctx, centerX - 28, y + h * 0.66, 56, 3.5, 2);
  ctx.fillStyle = state.levelColor || theme.accent;
  ctx.fill();

  // Bottom pill
  if ((state.levelLabel || '').trim()) {
    drawPill(ctx, state, centerX, y + h - 54, state.levelLabel.trim(), {
      bg: state.levelColor || theme.accent,
      border: null,
      textColor: '#ffffff',
      fontSize: 14,
      height: 34,
      padX: 16,
      centered: true,
    });
  }
  ctx.restore();
}

function drawFooterBar(
  ctx: CanvasRenderingContext2D,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  x: number,
  y: number,
  maxW: number,
  theme: ActiveCoverTheme,
  isCentered: boolean
) {
  const author = (state.author || '').trim();
  const meta = (state.meta || '').trim();
  const icon = (state.icon || '').trim();
  const hasVisual = Boolean(assets.avatarImg || icon);

  if (!author && !meta && !hasVisual) return;

  const cy = y - 10;
  const avatarSize = 40;

  ctx.save();
  ctx.strokeStyle = theme.isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (isCentered) {
    const lineW = Math.min(maxW * 0.65, 520);
    ctx.moveTo(x - lineW / 2, cy - 34);
    ctx.lineTo(x + lineW / 2, cy - 34);
  } else {
    ctx.moveTo(x, cy - 34);
    ctx.lineTo(x + maxW, cy - 34);
  }
  ctx.stroke();

  const drawBadgeVisual = (bx: number) => {
    if (assets.avatarImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx + avatarSize / 2, cy, avatarSize / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      drawImageCover(ctx, assets.avatarImg, bx, cy - avatarSize / 2, avatarSize, avatarSize);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(bx + avatarSize / 2, cy, avatarSize / 2, 0, Math.PI * 2);
      ctx.strokeStyle = theme.cardBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (icon) {
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.shadowColor = theme.isDark ? 'rgba(0, 0, 0, 0.30)' : 'rgba(15, 23, 42, 0.14)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;

      ctx.beginPath();
      ctx.arc(bx + avatarSize / 2, cy, avatarSize / 2, 0, Math.PI * 2);
      ctx.fillStyle = theme.isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.96)';
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = theme.isDark ? 'rgba(255, 255, 255, 0.30)' : 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = '22px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
      ctx.fillStyle = theme.textPrimary;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(icon, bx + avatarSize / 2, cy + 1);
      ctx.restore();
    }
  };

  if (isCentered) {
    ctx.font = `600 20px ${state.fontFamily}`;
    const authorW = author ? ctx.measureText(author).width : 0;
    ctx.font = `500 18px ${state.fontFamily}`;
    const sepText = author && meta ? '  •  ' : '';
    const sepW = sepText ? ctx.measureText(sepText).width : 0;
    const metaW = meta ? ctx.measureText(meta).width : 0;
    const visualW = hasVisual ? avatarSize + 14 : 0;
    const totalW = visualW + authorW + sepW + metaW;

    let curX = x - totalW / 2;
    if (hasVisual) {
      drawBadgeVisual(curX);
      curX += visualW;
    }
    if (author) {
      ctx.font = `600 20px ${state.fontFamily}`;
      ctx.fillStyle = theme.textPrimary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(author, curX, cy + 1);
      curX += authorW;
    }
    if (sepText) {
      ctx.font = `500 18px ${state.fontFamily}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(sepText, curX, cy + 1);
      curX += sepW;
    }
    if (meta) {
      ctx.font = `500 18px ${state.fontFamily}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta, curX, cy + 1);
    }
  } else {
    let curX = x;
    if (hasVisual) {
      drawBadgeVisual(curX);
      curX += avatarSize + 14;
    }

    if (author) {
      ctx.font = `600 20px ${state.fontFamily}`;
      ctx.fillStyle = theme.textPrimary;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(author, curX, cy + 1);
    }

    if (meta) {
      ctx.font = `500 18px ${state.fontFamily}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta, x + maxW, cy + 1);
    }
  }

  ctx.restore();
}

function drawLeftLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const padX = Math.round(W * 0.068);
  const padY = Math.round(H * 0.11);
  const isSquare = state.ratio === 'square';
  const isTall = H > W * 1.1;
  const showRightCard = state.showHeroCard && state.showLevel && !isSquare && !isTall;

  const contentW = showRightCard ? W - padX * 2 - 270 : W - padX * 2;

  let topX = padX;
  const topY = padY;
  if (state.category.trim()) {
    const w = drawPill(ctx, state, topX, topY, state.category.trim().toUpperCase(), {
      bg: theme.badgeBg,
      border: theme.badgeBorder,
      textColor: theme.badgeText,
      dotColor: theme.accent,
      fontSize: 17,
      height: 40,
    });
    topX += w + 14;
  }

  if (state.showLevel && !showRightCard) {
    const lvlText = [state.levelCode, state.levelLabel].filter(Boolean).join(' • ');
    if (lvlText) {
      drawPill(ctx, state, topX, topY, `LEVEL ${lvlText}`, {
        bg: state.levelColor,
        border: 'rgba(255,255,255,0.35)',
        textColor: '#ffffff',
        fontSize: 17,
        height: 40,
      });
    }
  }

  const titleFontSize = isSquare || isTall ? Math.round(state.titleSize * 1.06) : state.titleSize;
  const lineHeight = Math.round(titleFontSize * 1.42);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, contentW).slice(0, isTall ? 7 : isSquare ? 6 : 4);

  const subFontSize = isSquare || isTall ? Math.round(state.subtitleSize * 1.12) : state.subtitleSize;
  const subLineHeight = Math.round(subFontSize * 1.5);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, contentW).slice(0, isTall ? 3 : 2) : [];

  const blockHeight =
    titleLines.length * lineHeight +
    (subLines.length > 0 ? 18 + subLines.length * subLineHeight : 0);

  const availableTop = topY + 62;
  const availableBottom = H - padY - 76;
  const startY = Math.max(availableTop, availableTop + (availableBottom - availableTop - blockHeight) / 2);

  ctx.save();
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  if (theme.isDark) {
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
  }
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, padX, startY + idx * lineHeight);
  });
  ctx.restore();

  if (subLines.length > 0) {
    const subStartY = startY + titleLines.length * lineHeight + 18;
    ctx.save();
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    subLines.forEach((line, idx) => {
      ctx.fillText(line, padX, subStartY + idx * subLineHeight);
    });
    ctx.restore();
  }

  if (showRightCard) {
    const cardX = W - padX - 225;
    const cardY = H / 2 - 125;
    drawRightLevelCard(ctx, state, cardX, cardY, 225, 250, theme);
    if (state.showFrontIcon && state.icon.trim()) {
      drawForegroundIconBadge(ctx, state, cardX + 225 - 14, cardY + 14, 34, theme);
    }
  } else if (state.showFrontIcon && state.icon.trim()) {
    drawForegroundIconBadge(ctx, state, W - padX - 34, topY + 20, 34, theme);
  }

  drawFooterBar(ctx, state, assets, padX, H - padY - 12, contentW, theme, false);
}

function drawCenterLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const padX = Math.round(W * 0.09);
  const padY = Math.round(H * 0.10);
  const maxWidth = W - padX * 2;
  const centerX = W / 2;
  const isSquare = state.ratio === 'square';
  const isTall = H > W * 1.1;
  const hasFrontIcon = state.showFrontIcon && Boolean((state.icon || '').trim());

  if (hasFrontIcon) {
    drawForegroundIconBadge(ctx, state, centerX, padY + 20, 32, theme);
  }

  const badges: Array<{ text: string; bg: string; border: string; textColor: string; dotColor: string | null }> = [];
  if (state.category.trim()) {
    badges.push({
      text: state.category.trim().toUpperCase(),
      bg: theme.badgeBg,
      border: theme.badgeBorder,
      textColor: theme.badgeText,
      dotColor: theme.accent,
    });
  }
  if (state.showLevel) {
    const lvl = [state.levelCode, state.levelLabel].filter(Boolean).join(' • ');
    if (lvl) {
      badges.push({
        text: `${state.levelHeader || 'LEVEL'}: ${lvl}`,
        bg: state.levelColor,
        border: 'rgba(255,255,255,0.35)',
        textColor: '#ffffff',
        dotColor: null,
      });
    }
  }

  ctx.font = `700 17px ${state.fontFamily}`;
  const badgeWidths = badges.map(
    (b) => ctx.measureText(b.text).width + 36 + (b.dotColor ? 18 : 0)
  );
  const totalBadgeW = badgeWidths.reduce((a, b) => a + b, 0) + Math.max(0, badges.length - 1) * 14;
  let bX = centerX - totalBadgeW / 2;
  const topY = hasFrontIcon ? padY + 66 : padY + 6;
  badges.forEach((b, i) => {
    drawPill(ctx, state, bX, topY, b.text, {
      bg: b.bg,
      border: b.border,
      textColor: b.textColor,
      dotColor: b.dotColor,
      fontSize: 17,
      height: 42,
    });
    bX += badgeWidths[i] + 14;
  });

  const titleFontSize = isSquare || isTall ? Math.round(state.titleSize * 1.08) : state.titleSize;
  const lineHeight = Math.round(titleFontSize * 1.42);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, maxWidth).slice(0, isTall ? 7 : isSquare ? 6 : 4);

  const subFontSize = isSquare || isTall ? Math.round(state.subtitleSize * 1.12) : state.subtitleSize;
  const subLineHeight = Math.round(subFontSize * 1.5);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, maxWidth * 0.88).slice(0, isTall ? 3 : 2) : [];

  const blockH =
    titleLines.length * lineHeight +
    (subLines.length > 0 ? 20 + subLines.length * subLineHeight : 0);

  const availTop = topY + 60;
  const availBot = H - padY - 64;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  ctx.save();
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  if (theme.isDark) {
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
  }
  titleLines.forEach((line, i) => {
    ctx.fillText(line, centerX, startY + i * lineHeight);
  });
  ctx.restore();

  if (subLines.length > 0) {
    const subY = startY + titleLines.length * lineHeight + 20;
    ctx.save();
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    subLines.forEach((line, i) => {
      ctx.fillText(line, centerX, subY + i * subLineHeight);
    });
    ctx.restore();
  }

  drawFooterBar(ctx, state, assets, centerX, H - padY - 12, maxWidth, theme, true);
}

function drawCardLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const outerX = Math.round(W * 0.065);
  const outerY = Math.round(H * 0.095);
  const cardW = W - outerX * 2;
  const cardH = H - outerY * 2;
  const pad = Math.round(Math.min(W, H) * 0.075);
  const isSquare = state.ratio === 'square';
  const isTall = H > W * 1.1;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 14;
  roundRectPath(ctx, outerX, outerY, cardW, cardH, 32);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, outerX, outerY, cardW, cardH, 32);
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  roundRectPath(ctx, outerX, outerY + 48, 8, cardH - 96, 4);
  ctx.fillStyle = state.showLevel ? state.levelColor : theme.accent;
  ctx.fill();

  const innerX = outerX + pad;
  const innerW = cardW - pad * 2;
  const topY = outerY + pad;
  const hasFrontIcon = state.showFrontIcon && Boolean((state.icon || '').trim());

  if (state.category.trim()) {
    drawPill(ctx, state, innerX, topY, state.category.trim().toUpperCase(), {
      bg: theme.badgeBg,
      border: theme.badgeBorder,
      textColor: theme.badgeText,
      dotColor: theme.accent,
      fontSize: 16,
      height: 38,
    });
  }

  if (state.showLevel) {
    const lvl = [state.levelCode, state.levelLabel].filter(Boolean).join(' • ');
    if (lvl) {
      ctx.font = `700 16px ${state.fontFamily}`;
      const pillW = ctx.measureText(lvl).width + 36;
      const rightOffset = hasFrontIcon ? 42 : 0;
      drawPill(ctx, state, innerX + innerW - pillW - rightOffset, topY, lvl, {
        bg: state.levelColor,
        border: null,
        textColor: '#ffffff',
        fontSize: 16,
        height: 38,
      });
    }
  }

  const titleFontSize = Math.round(state.titleSize * (isSquare || isTall ? 1.0 : 0.94));
  const lineHeight = Math.round(titleFontSize * 1.42);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, innerW).slice(0, isTall ? 7 : isSquare ? 5 : 3);

  const subFontSize = isSquare || isTall ? Math.round(state.subtitleSize * 1.05) : Math.round(state.subtitleSize * 0.92);
  const subLineHeight = Math.round(subFontSize * 1.48);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, innerW).slice(0, isTall ? 3 : 2) : [];

  const blockH =
    titleLines.length * lineHeight +
    (subLines.length > 0 ? 16 + subLines.length * subLineHeight : 0);

  const availTop = topY + 56;
  const availBot = outerY + cardH - pad - 62;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  ctx.save();
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  titleLines.forEach((line, i) => {
    ctx.fillText(line, innerX, startY + i * lineHeight);
  });
  ctx.restore();

  if (subLines.length > 0) {
    const subY = startY + titleLines.length * lineHeight + 16;
    ctx.save();
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    subLines.forEach((line, i) => {
      ctx.fillText(line, innerX, subY + i * subLineHeight);
    });
    ctx.restore();
  }

  drawFooterBar(ctx, state, assets, innerX, outerY + cardH - pad - 4, innerW, theme, false);

  if (hasFrontIcon) {
    drawForegroundIconBadge(ctx, state, outerX + cardW - 22, outerY + 18, 36, theme);
  }
}

function drawSplitLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const isSquare = state.ratio === 'square';
  const splitRatio = isSquare ? 0.62 : 0.67;
  const splitX = Math.round(W * splitRatio);
  const padX = Math.round(W * 0.06);
  const padY = Math.round(H * 0.10);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(splitX + (isSquare ? 0 : 26), 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, H);
  ctx.lineTo(splitX - (isSquare ? 0 : 26), H);
  ctx.closePath();
  ctx.fillStyle = theme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)';
  ctx.fill();

  ctx.strokeStyle = state.showLevel ? state.levelColor : theme.accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(splitX + (isSquare ? 0 : 26), 0);
  ctx.lineTo(splitX - (isSquare ? 0 : 26), H);
  ctx.stroke();
  ctx.restore();

  const leftW = splitX - padX - 42;
  if (state.category.trim()) {
    drawPill(ctx, state, padX, padY, state.category.trim().toUpperCase(), {
      bg: theme.badgeBg,
      border: theme.badgeBorder,
      textColor: theme.badgeText,
      dotColor: theme.accent,
      fontSize: 16,
      height: 38,
    });
  }

  const titleFontSize = Math.round(state.titleSize * (isSquare ? 0.92 : 0.96));
  const lineHeight = Math.round(titleFontSize * 1.42);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, leftW).slice(0, isSquare ? 6 : 4);

  const subFontSize = Math.round(state.subtitleSize * 0.92);
  const subLineHeight = Math.round(subFontSize * 1.48);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, leftW).slice(0, 2) : [];

  const blockH = titleLines.length * lineHeight + (subLines.length ? 18 + subLines.length * subLineHeight : 0);
  const availTop = padY + 58;
  const availBot = H - padY - 72;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  ctx.save();
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  titleLines.forEach((line, i) => ctx.fillText(line, padX, startY + i * lineHeight));

  if (subLines.length) {
    const subY = startY + titleLines.length * lineHeight + 18;
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    subLines.forEach((line, i) => ctx.fillText(line, padX, subY + i * subLineHeight));
  }
  ctx.restore();

  drawFooterBar(ctx, state, assets, padX, H - padY - 10, leftW, theme, false);

  const rightCenterX = splitX + (W - splitX) / 2;
  const rightCenterY = H / 2;
  const hasFrontIcon = state.showFrontIcon && Boolean((state.icon || '').trim());

  ctx.save();
  ctx.beginPath();
  ctx.arc(rightCenterX, rightCenterY, Math.min(W - splitX, H) * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = `${state.levelColor}26`;
  ctx.fill();
  ctx.strokeStyle = `${state.levelColor}66`;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (state.showLevel) {
    const yOffset = hasFrontIcon ? 24 : 0;
    ctx.font = '700 14px "Inter", sans-serif';
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((state.levelHeader || 'HIGHLIGHT').toUpperCase(), rightCenterX, rightCenterY - 68 + yOffset);

    const codeStr = state.levelCode || 'B1';
    const codeSize = codeStr.length > 4 ? 48 : codeStr.length > 2 ? 64 : 84;
    ctx.font = `900 ${codeSize}px "Inter", sans-serif`;
    ctx.fillStyle = theme.textPrimary;
    ctx.fillText(codeStr, rightCenterX, rightCenterY + 2 + yOffset);

    if (state.levelLabel.trim()) {
      drawPill(ctx, state, rightCenterX, rightCenterY + 56 + yOffset, state.levelLabel.trim(), {
        bg: state.levelColor,
        border: null,
        textColor: '#ffffff',
        fontSize: 16,
        height: 36,
        centered: true,
      });
    }

    if (hasFrontIcon) {
      drawForegroundIconBadge(ctx, state, rightCenterX, rightCenterY - 122, 42, theme);
    }
  } else if (state.icon.trim()) {
    drawForegroundIconBadge(ctx, state, rightCenterX, rightCenterY, 72, theme);
  }
  ctx.restore();
}

function drawMagazineLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const padX = Math.round(W * 0.068);
  const padY = Math.round(H * 0.09);
  const contentW = W - padX * 2;
  const isSquare = state.ratio === 'square';
  const hasFrontIcon = state.showFrontIcon && Boolean((state.icon || '').trim());

  if (state.showLevel && state.levelCode) {
    ctx.save();
    ctx.font = `900 ${Math.round(H * 0.40)}px "Inter", sans-serif`;
    ctx.fillStyle = theme.isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.05)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(state.levelCode, W - padX + 20, H - padY + 40);
    ctx.restore();
  }

  ctx.save();
  ctx.fillStyle = state.showLevel ? state.levelColor : theme.accent;
  ctx.fillRect(padX, padY, contentW, 6);

  const headerY = padY + 34;
  ctx.font = `800 20px "Inter", ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText((state.category || 'EDITORIAL').toUpperCase(), padX, headerY);

  if (state.showLevel) {
    const rightTag = [state.levelHeader, state.levelCode, state.levelLabel].filter(Boolean).join(' · ');
    ctx.font = `700 17px "Inter", ${state.fontFamily}`;
    ctx.fillStyle = state.levelColor;
    ctx.textAlign = 'right';
    ctx.fillText(rightTag.toUpperCase(), W - padX, headerY);
  }

  ctx.strokeStyle = theme.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, padY + 58);
  ctx.lineTo(W - padX, padY + 58);
  ctx.stroke();
  ctx.restore();

  const headlineW = hasFrontIcon ? contentW - 125 : contentW * 0.94;
  const titleFontSize = Math.round(state.titleSize * (isSquare ? 1.15 : 1.06));
  const lineHeight = Math.round(titleFontSize * 1.38);
  ctx.font = `800 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, headlineW).slice(0, isSquare ? 6 : 4);

  const subFontSize = state.subtitleSize;
  const subLineHeight = Math.round(subFontSize * 1.5);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, headlineW).slice(0, 2) : [];

  const blockH = titleLines.length * lineHeight + (subLines.length ? 22 + subLines.length * subLineHeight : 0);
  const availTop = padY + 78;
  const availBot = H - padY - 76;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  ctx.save();
  ctx.font = `800 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  titleLines.forEach((line, i) => ctx.fillText(line, padX, startY + i * lineHeight));

  if (subLines.length) {
    const subY = startY + titleLines.length * lineHeight + 22;
    ctx.fillStyle = state.showLevel ? state.levelColor : theme.accent;
    ctx.fillRect(padX, subY + 4, 5, subLines.length * subLineHeight - 8);

    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    subLines.forEach((line, i) => ctx.fillText(line, padX + 20, subY + i * subLineHeight));
  }
  ctx.restore();

  if (hasFrontIcon) {
    drawForegroundIconBadge(ctx, state, W - padX - 46, startY + 46, 46, theme);
  }

  drawFooterBar(ctx, state, assets, padX, H - padY - 12, contentW, theme, false);
}

function drawMinimalBorderLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const margin = 36;
  const innerMargin = 48;
  const centerX = W / 2;
  const isSquare = state.ratio === 'square';
  const maxWidth = W - innerMargin * 2 - 90;
  const hasFrontIcon = state.showFrontIcon && Boolean((state.icon || '').trim());

  ctx.save();
  ctx.strokeStyle = theme.isDark ? 'rgba(255,255,255,0.35)' : 'rgba(15,23,42,0.28)';
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, margin, margin, W - margin * 2, H - margin * 2, 16);
  ctx.stroke();

  ctx.strokeStyle = theme.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.12)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, innerMargin, innerMargin, W - innerMargin * 2, H - innerMargin * 2, 10);
  ctx.stroke();

  const accentDot = state.showLevel ? state.levelColor : theme.accent;
  ctx.fillStyle = accentDot;
  [
    [innerMargin + 16, innerMargin + 16],
    [W - innerMargin - 16, innerMargin + 16],
    [innerMargin + 16, H - innerMargin - 16],
    [W - innerMargin - 16, H - innerMargin - 16],
  ].forEach(([cx, cy]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  if (hasFrontIcon) {
    drawForegroundIconBadge(ctx, state, centerX, innerMargin + 6, 34, theme);
  }

  const topY = hasFrontIcon ? innerMargin + 54 : innerMargin + 44;
  const topParts: string[] = [];
  if (state.category.trim()) topParts.push(state.category.trim().toUpperCase());
  if (state.showLevel && (state.levelCode || state.levelLabel)) {
    topParts.push([state.levelCode, state.levelLabel].filter(Boolean).join(' · '));
  }

  if (topParts.length) {
    drawPill(ctx, state, centerX, topY, topParts.join('   |   '), {
      bg: theme.badgeBg,
      border: theme.badgeBorder,
      textColor: theme.badgeText,
      fontSize: 16,
      height: 38,
      padX: 22,
      centered: true,
    });
  }

  const titleFontSize = Math.round(state.titleSize * (isSquare ? 1.05 : 0.96));
  const lineHeight = Math.round(titleFontSize * 1.44);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, maxWidth).slice(0, isSquare ? 6 : 4);

  const subFontSize = state.subtitleSize;
  const subLineHeight = Math.round(subFontSize * 1.5);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, maxWidth * 0.88).slice(0, 2) : [];

  const blockH = titleLines.length * lineHeight + 28 + (subLines.length ? subLines.length * subLineHeight : 0);
  const availTop = topY + 56;
  const availBot = H - innerMargin - 86;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  ctx.save();
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  titleLines.forEach((line, i) => ctx.fillText(line, centerX, startY + i * lineHeight));

  const divY = startY + titleLines.length * lineHeight + 14;
  roundRectPath(ctx, centerX - 44, divY, 88, 4, 2);
  ctx.fillStyle = accentDot;
  ctx.fill();

  if (subLines.length) {
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    subLines.forEach((line, i) => ctx.fillText(line, centerX, divY + 22 + i * subLineHeight));
  }
  ctx.restore();

  drawFooterBar(ctx, state, assets, centerX, H - innerMargin - 44, maxWidth, theme, true);
}

function drawBrowserLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const outerX = Math.round(W * 0.065);
  const outerY = Math.round(H * 0.085);
  const winW = W - outerX * 2;
  const winH = H - outerY * 2;
  const headerH = 52;
  const pad = Math.round(Math.min(W, H) * 0.065);
  const isSquare = state.ratio === 'square';

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.30)';
  ctx.shadowBlur = 45;
  ctx.shadowOffsetY = 18;
  roundRectPath(ctx, outerX, outerY, winW, winH, 24);
  ctx.fillStyle = theme.isDark ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.90)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, outerX, outerY, winW, winH, 24);
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  roundRectPath(ctx, outerX, outerY, winW, winH, 24);
  ctx.clip();
  ctx.fillStyle = theme.isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(15, 23, 42, 0.05)';
  ctx.fillRect(outerX, outerY, winW, headerH);
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(outerX, outerY + headerH);
  ctx.lineTo(outerX + winW, outerY + headerH);
  ctx.stroke();
  ctx.restore();

  const dotY = outerY + headerH / 2;
  [
    { x: outerX + 28, c: '#f43f5e' },
    { x: outerX + 50, c: '#f59e0b' },
    { x: outerX + 72, c: '#10b981' },
  ].forEach((d) => {
    ctx.beginPath();
    ctx.arc(d.x, dotY, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = d.c;
    ctx.fill();
  });

  const urlText = `${(state.author || 'blog.dev').toLowerCase().replace(/\s+/g, '')} / ${(state.category || 'post').toLowerCase().replace(/\s+/g, '-')}`;
  const urlW = Math.min(winW * 0.52, 420);
  roundRectPath(ctx, outerX + (winW - urlW) / 2, outerY + 11, urlW, 30, 8);
  ctx.fillStyle = theme.isDark ? 'rgba(0,0,0,0.28)' : 'rgba(15,23,42,0.06)';
  ctx.fill();
  ctx.font = '500 14px "Inter", monospace';
  ctx.fillStyle = theme.textMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(urlText, outerX + winW / 2, dotY + 1);
  ctx.restore();

  const innerX = outerX + pad;
  const innerW = winW - pad * 2;
  const bodyTop = outerY + headerH + pad * 0.85;
  const hasFrontIcon = state.showFrontIcon && Boolean((state.icon || '').trim());

  let tagX = innerX;
  if (state.category.trim()) {
    const w = drawPill(ctx, state, tagX, bodyTop, `> ${state.category.trim().toUpperCase()}`, {
      bg: theme.badgeBg,
      border: theme.badgeBorder,
      textColor: theme.badgeText,
      fontSize: 15,
      height: 36,
    });
    tagX += w + 12;
  }
  if (state.showLevel) {
    const lvl = [state.levelCode, state.levelLabel].filter(Boolean).join(' · ');
    if (lvl) {
      drawPill(ctx, state, tagX, bodyTop, lvl, {
        bg: state.levelColor,
        border: null,
        textColor: '#ffffff',
        fontSize: 15,
        height: 36,
      });
    }
  }

  if (hasFrontIcon) {
    drawForegroundIconBadge(ctx, state, innerX + innerW - 34, bodyTop + 18, 34, theme);
  }

  const titleFontSize = Math.round(state.titleSize * (isSquare ? 0.96 : 0.90));
  const lineHeight = Math.round(titleFontSize * 1.42);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, innerW).slice(0, isSquare ? 5 : 3);

  const subFontSize = Math.round(state.subtitleSize * 0.9);
  const subLineHeight = Math.round(subFontSize * 1.48);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, innerW).slice(0, 2) : [];

  const blockH = titleLines.length * lineHeight + (subLines.length ? 16 + subLines.length * subLineHeight : 0);
  const availTop = bodyTop + 52;
  const availBot = outerY + winH - pad - 60;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  ctx.save();
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  titleLines.forEach((line, i) => ctx.fillText(line, innerX, startY + i * lineHeight));

  if (subLines.length) {
    const subY = startY + titleLines.length * lineHeight + 16;
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    subLines.forEach((line, i) => ctx.fillText(line, innerX, subY + i * subLineHeight));
  }
  ctx.restore();

  drawFooterBar(ctx, state, assets, innerX, outerY + winH - pad - 4, innerW, theme, false);
}

/**
 * LAYOUT 8 (NEW): Academic Ribbon & Central Panel
 */
function drawRibbonSchoolLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const padX = Math.round(W * 0.06);
  const padY = Math.round(H * 0.08);
  const ribbonH = 62;

  // Top Full-Width Ribbon Band
  ctx.save();
  ctx.fillStyle = state.showLevel ? state.levelColor : theme.accent;
  ctx.fillRect(0, 0, W, ribbonH);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, ribbonH - 5, W, 5);

  ctx.font = `800 18px "Inter", ${state.fontFamily}`;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText((state.category || 'ACADEMIC LESSON').toUpperCase(), padX, ribbonH / 2);

  if (state.showLevel) {
    const rightStr = [state.levelHeader, state.levelCode, state.levelLabel].filter(Boolean).join(' • ');
    ctx.font = `700 16px "Inter", ${state.fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(rightStr.toUpperCase(), W - padX, ribbonH / 2);
  }
  ctx.restore();

  // Elevated Showcase Card inside Body
  const cardX = padX;
  const cardY = ribbonH + Math.round(padY * 0.72);
  const cardW = W - padX * 2;
  const cardH = H - cardY - padY * 0.78;
  const innerPad = Math.round(Math.min(W, H) * 0.065);

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.24)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Glowing accent top bar on card
  roundRectPath(ctx, cardX + innerPad, cardY, 120, 6, 3);
  ctx.fillStyle = theme.accent;
  ctx.fill();
  ctx.restore();

  const hasFrontIcon = state.showFrontIcon && Boolean((state.icon || '').trim());
  const innerX = cardX + innerPad;
  const innerW = cardW - innerPad * 2 - (hasFrontIcon ? 92 : 0);

  const titleFontSize = Math.round(state.titleSize * 0.96);
  const lineHeight = Math.round(titleFontSize * 1.42);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, innerW).slice(0, H > W ? 6 : 4);

  const subFontSize = state.subtitleSize;
  const subLineHeight = Math.round(subFontSize * 1.48);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, innerW).slice(0, 2) : [];

  const blockH = titleLines.length * lineHeight + (subLines.length ? 18 + subLines.length * subLineHeight : 0);
  const availTop = cardY + innerPad * 0.7;
  const availBot = cardY + cardH - innerPad - 64;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  ctx.save();
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  titleLines.forEach((line, i) => ctx.fillText(line, innerX, startY + i * lineHeight));

  if (subLines.length) {
    const subY = startY + titleLines.length * lineHeight + 18;
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    subLines.forEach((line, i) => ctx.fillText(line, innerX, subY + i * subLineHeight));
  }
  ctx.restore();

  if (hasFrontIcon) {
    drawForegroundIconBadge(ctx, state, cardX + cardW - innerPad - 34, cardY + 52, 42, theme);
  }

  drawFooterBar(ctx, state, assets, innerX, cardY + cardH - innerPad * 0.65, cardW - innerPad * 2, theme, false);
}

/**
 * LAYOUT 9 (NEW): Bold Diagonal Split & Badge Showcase
 */
function drawBoldDiagonalLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const padX = Math.round(W * 0.065);
  const padY = Math.round(H * 0.10);
  const rightTopX = W * 0.68;
  const rightBotX = W * 0.56;

  // Dramatic diagonal slice on right side
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(rightTopX, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, H);
  ctx.lineTo(rightBotX, H);
  ctx.closePath();
  ctx.fillStyle = state.showLevel ? `${state.levelColor}cc` : `${theme.accent}cc`;
  ctx.fill();

  // Sharp neon separator line
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(rightTopX, 0);
  ctx.lineTo(rightBotX, H);
  ctx.stroke();
  ctx.restore();

  const contentW = Math.min(rightTopX, rightBotX) - padX - 24;
  if (state.category.trim()) {
    drawPill(ctx, state, padX, padY, state.category.trim().toUpperCase(), {
      bg: theme.badgeBg,
      border: theme.badgeBorder,
      textColor: theme.badgeText,
      dotColor: theme.accent,
      fontSize: 16,
      height: 38,
    });
  }

  const titleFontSize = Math.round(state.titleSize * 0.94);
  const lineHeight = Math.round(titleFontSize * 1.42);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, contentW).slice(0, H > W ? 6 : 4);

  const subFontSize = Math.round(state.subtitleSize * 0.92);
  const subLineHeight = Math.round(subFontSize * 1.48);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, contentW).slice(0, 2) : [];

  const blockH = titleLines.length * lineHeight + (subLines.length ? 18 + subLines.length * subLineHeight : 0);
  const availTop = padY + 56;
  const availBot = H - padY - 76;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  ctx.save();
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  titleLines.forEach((line, i) => ctx.fillText(line, padX, startY + i * lineHeight));

  if (subLines.length) {
    const subY = startY + titleLines.length * lineHeight + 18;
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    subLines.forEach((line, i) => ctx.fillText(line, padX, subY + i * subLineHeight));
  }
  ctx.restore();

  drawFooterBar(ctx, state, assets, padX, H - padY - 12, contentW, theme, false);

  // Showcase emblem inside diagonal panel
  const diagCenterX = (rightTopX + rightBotX) / 2 + (W - (rightTopX + rightBotX) / 2) * 0.52;
  const diagCenterY = H / 2;
  const hasFrontIcon = state.showFrontIcon && Boolean((state.icon || '').trim());

  if (hasFrontIcon) {
    drawForegroundIconBadge(ctx, state, diagCenterX, state.showLevel ? diagCenterY - 82 : diagCenterY, 54, theme);
  }
  if (state.showLevel) {
    const yShift = hasFrontIcon ? 42 : 0;
    ctx.save();
    ctx.font = '800 14px "Inter", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((state.levelHeader || 'LEVEL').toUpperCase(), diagCenterX, diagCenterY - 30 + yShift);

    const codeStr = state.levelCode || 'B1';
    ctx.font = `900 ${codeStr.length > 3 ? 52 : 78}px "Inter", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(codeStr, diagCenterX, diagCenterY + 28 + yShift);

    if (state.levelLabel.trim()) {
      drawPill(ctx, state, diagCenterX, diagCenterY + 74 + yShift, state.levelLabel.trim(), {
        bg: 'rgba(15, 23, 42, 0.45)',
        border: 'rgba(255, 255, 255, 0.45)',
        textColor: '#ffffff',
        fontSize: 15,
        height: 36,
        centered: true,
      });
    }
    ctx.restore();
  }
}

/**
 * LAYOUT 10 (NEW): Neon Glow Technical Frame
 */
function drawNeonFrameLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const margin = 42;
  const padX = Math.round(W * 0.08);
  const padY = Math.round(H * 0.11);
  const contentW = W - padX * 2;
  const glowColor = state.showLevel ? state.levelColor : theme.accent;

  ctx.save();
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 24;
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 3;
  roundRectPath(ctx, margin, margin, W - margin * 2, H - margin * 2, 20);
  ctx.stroke();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, margin + 8, margin + 8, W - (margin + 8) * 2, H - (margin + 8) * 2, 14);
  ctx.stroke();

  // Corner L-brackets
  const bracket = 28;
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 5;
  [
    [margin - 4, margin - 4, 1, 1],
    [W - margin + 4, margin - 4, -1, 1],
    [margin - 4, H - margin + 4, 1, -1],
    [W - margin + 4, H - margin + 4, -1, -1],
  ].forEach(([cx, cy, dx, dy]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + dy * bracket);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + dx * bracket, cy);
    ctx.stroke();
  });
  ctx.restore();

  let topX = padX;
  const topY = padY;
  if (state.category.trim()) {
    topX +=
      drawPill(ctx, state, topX, topY, state.category.trim().toUpperCase(), {
        bg: theme.badgeBg,
        border: theme.badgeBorder,
        textColor: theme.badgeText,
        dotColor: theme.accent,
        fontSize: 16,
        height: 38,
      }) + 12;
  }
  if (state.showLevel) {
    const lvl = [state.levelCode, state.levelLabel].filter(Boolean).join(' • ');
    if (lvl) {
      drawPill(ctx, state, topX, topY, lvl, {
        bg: state.levelColor,
        border: 'rgba(255,255,255,0.45)',
        textColor: '#ffffff',
        fontSize: 16,
        height: 38,
      });
    }
  }

  const hasFrontIcon = state.showFrontIcon && Boolean((state.icon || '').trim());
  if (hasFrontIcon) {
    drawForegroundIconBadge(ctx, state, W - padX - 36, topY + 19, 36, theme);
  }

  const titleFontSize = state.titleSize;
  const lineHeight = Math.round(titleFontSize * 1.42);
  ctx.font = `800 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, contentW).slice(0, H > W ? 6 : 4);

  const subFontSize = state.subtitleSize;
  const subLineHeight = Math.round(subFontSize * 1.48);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, contentW).slice(0, 2) : [];

  const blockH = titleLines.length * lineHeight + (subLines.length ? 18 + subLines.length * subLineHeight : 0);
  const availTop = topY + 60;
  const availBot = H - padY - 76;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  ctx.save();
  ctx.font = `800 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = theme.isDark ? 12 : 0;
  titleLines.forEach((line, i) => ctx.fillText(line, padX, startY + i * lineHeight));
  ctx.restore();

  if (subLines.length) {
    const subY = startY + titleLines.length * lineHeight + 18;
    ctx.save();
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    subLines.forEach((line, i) => ctx.fillText(line, padX, subY + i * subLineHeight));
    ctx.restore();
  }

  drawFooterBar(ctx, state, assets, padX, H - padY - 12, contentW, theme, false);
}

/**
 * LAYOUT 11 (NEW): Editorial Quote & Accent Sidebar
 */
function drawEditorialQuoteLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const padX = Math.round(W * 0.08);
  const padY = Math.round(H * 0.11);
  const contentW = W - padX * 2;
  const accentColor = state.showLevel ? state.levelColor : theme.accent;

  // Oversized opening quote glyph watermark
  ctx.save();
  ctx.font = `900 ${Math.round(H * 0.34)}px Georgia, serif`;
  ctx.fillStyle = theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('“', padX - 18, padY - 38);
  ctx.restore();

  let topX = padX;
  if (state.category.trim()) {
    topX +=
      drawPill(ctx, state, topX, padY, state.category.trim().toUpperCase(), {
        bg: theme.badgeBg,
        border: theme.badgeBorder,
        textColor: theme.badgeText,
        dotColor: accentColor,
        fontSize: 16,
        height: 38,
      }) + 12;
  }
  if (state.showLevel && (state.levelCode || state.levelLabel)) {
    drawPill(ctx, state, topX, padY, [state.levelCode, state.levelLabel].filter(Boolean).join(' • '), {
      bg: state.levelColor,
      textColor: '#ffffff',
      fontSize: 16,
      height: 38,
    });
  }

  if (state.showFrontIcon && state.icon.trim()) {
    drawForegroundIconBadge(ctx, state, W - padX - 34, padY + 20, 34, theme);
  }

  const textStartX = padX + 28;
  const textMaxW = contentW - 28;
  const titleFontSize = state.titleSize;
  const lineHeight = Math.round(titleFontSize * 1.44);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, textMaxW).slice(0, H > W ? 6 : 4);

  const subFontSize = state.subtitleSize;
  const subLineHeight = Math.round(subFontSize * 1.5);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, textMaxW).slice(0, 2) : [];

  const blockH = titleLines.length * lineHeight + (subLines.length ? 20 + subLines.length * subLineHeight : 0);
  const availTop = padY + 66;
  const availBot = H - padY - 76;
  const startY = Math.max(availTop, availTop + (availBot - availTop - blockH) / 2);

  // Thick vertical quote accent bar spanning headline + subtitle
  ctx.save();
  roundRectPath(ctx, padX, startY + 4, 8, Math.max(40, blockH - 8), 4);
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  titleLines.forEach((line, i) => ctx.fillText(line, textStartX, startY + i * lineHeight));

  if (subLines.length) {
    const subY = startY + titleLines.length * lineHeight + 20;
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    subLines.forEach((line, i) => ctx.fillText(line, textStartX, subY + i * subLineHeight));
  }
  ctx.restore();

  drawFooterBar(ctx, state, assets, padX, H - padY - 12, contentW, theme, false);
}

/**
 * LAYOUT 12 (NEW): Photo Hero Top / Bottom Glass Overlay Card
 */
function drawPhotoHeroLayout(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets,
  theme: ActiveCoverTheme
) {
  const outerPad = Math.round(W * 0.05);
  const topY = Math.round(H * 0.065);

  // Floating top pills & front icon preserving clean upper showcase band
  let topX = outerPad;
  if (state.category.trim()) {
    topX +=
      drawPill(ctx, state, topX, topY, state.category.trim().toUpperCase(), {
        bg: theme.isDark ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.88)',
        border: theme.badgeBorder,
        textColor: theme.textPrimary,
        dotColor: theme.accent,
        fontSize: 16,
        height: 40,
      }) + 12;
  }
  if (state.showLevel && (state.levelCode || state.levelLabel)) {
    drawPill(ctx, state, topX, topY, [state.levelCode, state.levelLabel].filter(Boolean).join(' • '), {
      bg: state.levelColor,
      border: 'rgba(255,255,255,0.4)',
      textColor: '#ffffff',
      fontSize: 16,
      height: 40,
    });
  }
  if (state.showFrontIcon && state.icon.trim()) {
    drawForegroundIconBadge(ctx, state, W - outerPad - 36, topY + 20, 36, theme);
  }

  // Bottom frosted glass card
  const sheetW = W - outerPad * 2;
  const sheetH = Math.round(H * 0.56);
  const sheetX = outerPad;
  const sheetY = H - sheetH - outerPad;
  const innerPad = Math.round(Math.min(W, H) * 0.055);
  const innerX = sheetX + innerPad;
  const innerW = sheetW - innerPad * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.34)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, sheetX, sheetY, sheetW, sheetH, 26);
  ctx.fillStyle = theme.isDark ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.88)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, sheetX, sheetY, sheetW, sheetH, 26);
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const titleFontSize = Math.round(state.titleSize * 0.88);
  const lineHeight = Math.round(titleFontSize * 1.38);
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  const titleLines = wrapTextLines(ctx, state.title, innerW).slice(0, H > W ? 5 : 3);

  const subFontSize = Math.round(state.subtitleSize * 0.9);
  const subLineHeight = Math.round(subFontSize * 1.44);
  ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
  const subLines = state.subtitle.trim() ? wrapTextLines(ctx, state.subtitle, innerW).slice(0, 2) : [];

  ctx.save();
  const contentStartY = sheetY + innerPad * 0.78;
  ctx.font = `700 ${titleFontSize}px ${state.fontFamily}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  titleLines.forEach((line, i) => ctx.fillText(line, innerX, contentStartY + i * lineHeight));

  if (subLines.length) {
    const subY = contentStartY + titleLines.length * lineHeight + 12;
    ctx.font = `400 ${subFontSize}px ${state.fontFamily}`;
    ctx.fillStyle = theme.textSecondary;
    subLines.forEach((line, i) => ctx.fillText(line, innerX, subY + i * subLineHeight));
  }
  ctx.restore();

  drawFooterBar(ctx, state, assets, innerX, sheetY + sheetH - innerPad * 0.52, innerW, theme, false);
}

/**
 * Renders a complete Cover design to the supplied 2D context in logical (W × H) space.
 */
export function renderCoverToCanvas(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  state: CoverDesignState,
  assets: CoverRenderAssets = {}
) {
  const theme = getActiveCoverTheme(state);

  ctx.clearRect(0, 0, W, H);
  drawBackground(ctx, W, H, state, theme, assets.bgImage);
  drawPattern(ctx, W, H, state, theme);

  const skipOuterFrame = new Set([
    'minimal-border',
    'browser',
    'split',
    'neon-frame',
    'ribbon-school',
    'bold-diagonal',
    'photo-hero',
  ]);
  if (state.showFrame && !skipOuterFrame.has(state.layout)) {
    ctx.save();
    ctx.strokeStyle = theme.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.10)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 28, 28, W - 56, H - 56, 24);
    ctx.stroke();
    ctx.restore();
  }

  switch (state.layout) {
    case 'center':
      drawCenterLayout(ctx, W, H, state, assets, theme);
      break;
    case 'card':
      drawCardLayout(ctx, W, H, state, assets, theme);
      break;
    case 'split':
      drawSplitLayout(ctx, W, H, state, assets, theme);
      break;
    case 'magazine':
      drawMagazineLayout(ctx, W, H, state, assets, theme);
      break;
    case 'minimal-border':
      drawMinimalBorderLayout(ctx, W, H, state, assets, theme);
      break;
    case 'browser':
      drawBrowserLayout(ctx, W, H, state, assets, theme);
      break;
    case 'ribbon-school':
      drawRibbonSchoolLayout(ctx, W, H, state, assets, theme);
      break;
    case 'bold-diagonal':
      drawBoldDiagonalLayout(ctx, W, H, state, assets, theme);
      break;
    case 'neon-frame':
      drawNeonFrameLayout(ctx, W, H, state, assets, theme);
      break;
    case 'editorial-quote':
      drawEditorialQuoteLayout(ctx, W, H, state, assets, theme);
      break;
    case 'photo-hero':
      drawPhotoHeroLayout(ctx, W, H, state, assets, theme);
      break;
    default:
      drawLeftLayout(ctx, W, H, state, assets, theme);
      break;
  }
}

/**
 * Exports crisp ultra-HD PNG or JPEG Blob by scaling vector Canvas 2D coordinates
 * according to `qualityMultiplier` (x1..x6).
 */
export async function exportCoverToBlob(
  state: CoverDesignState,
  assets: CoverRenderAssets,
  format: 'png' | 'jpeg',
  qualityMultiplier: number
): Promise<{ blob: Blob; width: number; height: number; wasCapped: boolean }> {
  const dims = resolveCoverExportDimensions(state.ratio, qualityMultiplier);
  const offscreen = document.createElement('canvas');
  offscreen.width = dims.width;
  offscreen.height = dims.height;
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) {
    throw new Error('Could not initialize 2D export canvas');
  }

  offCtx.setTransform(dims.scaleX, 0, 0, dims.scaleY, 0, 0);
  offCtx.imageSmoothingEnabled = true;
  offCtx.imageSmoothingQuality = 'high';
  renderCoverToCanvas(offCtx, dims.baseWidth, dims.baseHeight, state, assets);

  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = format === 'jpeg' ? 0.94 : 1.0;

  try {
    const blob = await new Promise<Blob>((resolve, reject) => {
      offscreen.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Canvas export produced empty blob'));
        },
        mime,
        quality
      );
    });
    return { blob, width: dims.width, height: dims.height, wasCapped: dims.wasCapped };
  } finally {
    offscreen.width = 0;
    offscreen.height = 0;
  }
}

/**
 * Generates a lightweight 300px-wide JPEG preview thumbnail for storing inside DB presets.
 */
export function generateCoverThumbnailDataUrl(
  state: CoverDesignState,
  assets: CoverRenderAssets
): string {
  const base = COVER_RATIOS[state.ratio] || COVER_RATIOS.og;
  const thumbW = 300;
  const thumbH = Math.max(110, Math.round((thumbW * base.height) / base.width));
  const canvas = document.createElement('canvas');
  canvas.width = thumbW;
  canvas.height = thumbH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.setTransform(thumbW / base.width, 0, 0, thumbH / base.height, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  renderCoverToCanvas(ctx, base.width, base.height, state, assets);
  const out = canvas.toDataURL('image/jpeg', 0.72);
  canvas.width = 0;
  canvas.height = 0;
  return out;
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Resizes/compresses an uploaded file into a bounded Data URL suitable for both
 * crisp canvas drawing and lightweight Firebase RTDB preset persistence.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxEdge = 1440,
  mime: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality = 0.85
): Promise<string> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await loadHtmlImage(rawUrl);
  const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawUrl;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  const compressed = canvas.toDataURL(mime, quality);
  canvas.width = 0;
  canvas.height = 0;
  return compressed;
}
