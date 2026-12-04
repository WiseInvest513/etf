// One scale for both market matrices; saturation reflects the size of the move.
export const MARKET_COLORS = {
  down: '#c7353b', up: '#39824b',
  downHistory: '#dfa1a4', upHistory: '#a0c4a5', neutral: '#cfc5a4',
  cap: ['#eb9b35', '#687bea', '#4fa382', '#cdd6e2'],
};

export function heatmapColor(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value === 0) return '#edf0f4';
  const stops = value > 0
    ? [[241, 246, 241], [188, 216, 194], [122, 177, 133], [57, 130, 75]]
    : [[250, 241, 242], [234, 194, 197], [214, 133, 140], [194, 48, 55]];
  const levels = [0, 2, 5, 10], magnitude = Math.min(Math.abs(value), 10);
  const index = levels.findIndex((level, i) => i < 3 && magnitude <= levels[i + 1]);
  const ratio = (magnitude - levels[index]) / (levels[index + 1] - levels[index]);
  return `rgb(${stops[index].map((start, channel) => Math.round(start + (stops[index + 1][channel] - start) * ratio)).join(', ')})`;
}

export function sentimentColor(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '#65728a';
  return value <= 25 ? MARKET_COLORS.down : value <= 46 ? '#ba684c' : value <= 54 ? '#927526' : MARKET_COLORS.up;
}
