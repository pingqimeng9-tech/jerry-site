export const CARD_COLOR_PALETTE = [
  { label: '白纸', value: '#ffffff' },
  { label: '奶油', value: '#fff4cc' },
  { label: '浅蓝', value: '#e7f5ff' },
  { label: '薄荷', value: '#e9f8ef' },
  { label: '浅粉', value: '#fce7f3' },
  { label: '淡紫', value: '#f1eaff' },
  { label: '珊瑚', value: '#fecaca' },
  { label: '杏橙', value: '#fed7aa' },
  { label: '明黄', value: '#fef08a' },
  { label: '青草', value: '#bbf7d0' },
  { label: '晴空', value: '#bae6fd' },
  { label: '葡萄', value: '#ddd6fe' },
  { label: '莓果', value: '#fbcfe8' },
  { label: '石墨', value: '#334155' },
  { label: '深海', value: '#1e3a8a' }
];

export const CANVAS_BACKGROUND_PALETTE = [
  { label: '雾白', value: '#f7f7f3' },
  { label: '晴空', value: '#e8f3ff' },
  { label: '薄荷', value: '#edf7ef' },
  { label: '杏桃', value: '#fff1e6' },
  { label: '薰衣草', value: '#f2edff' },
  { label: '深石墨', value: '#263247' }
];

export const DEFAULT_CANVAS_BACKGROUND = CANVAS_BACKGROUND_PALETTE[0].value;

export function normalizeCanvasBackground(color) {
  const background = color || DEFAULT_CANVAS_BACKGROUND;
  if (typeof background !== 'string' || !/^#[0-9a-f]{6}$/i.test(background)) {
    throw new Error('画布背景颜色无效');
  }
  return background;
}

function luminance(hex) {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
  if (!match) throw new Error('卡片颜色必须是 6 位十六进制颜色');
  const channels = match.slice(1).map(value => parseInt(value, 16) / 255);
  const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}

function contrastRatio(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function highestContrast(background, candidates) {
  return candidates.reduce((best, candidate) =>
    contrastRatio(background, candidate) > contrastRatio(background, best) ? candidate : best
  );
}

function readableColor(background, candidates) {
  const preferred = highestContrast(background, candidates);
  return contrastRatio(background, preferred) >= 4.5
    ? preferred
    : highestContrast(background, ['#000000', '#ffffff']);
}

export function getCardTextColors(background) {
  return {
    foreground: readableColor(background, ['#1f2937', '#f8fafc']),
    muted: readableColor(background, ['#64748b', '#cbd5e1']),
    placeholder: readableColor(background, ['#64748b', '#cbd5e1']),
    link: readableColor(background, ['#1d4ed8', '#93c5fd'])
  };
}
