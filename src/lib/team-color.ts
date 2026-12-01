export const TEAM_COLOR_HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function normalizeTeamColor(value: string | null | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) {
    return undefined;
  }

  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (!TEAM_COLOR_HEX_PATTERN.test(withHash)) {
    return undefined;
  }

  return withHash.toUpperCase();
}

function teamColorChannels(value: string | null | undefined) {
  const color = normalizeTeamColor(value) ?? "#516875";
  const linear = [1, 3, 5].map((offset) => {
    const channel = parseInt(color.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  return { color, linear, luminance };
}

export function teamColorFill(value: string | null | undefined) {
  const { color, luminance } = teamColorChannels(value);
  const contrastWithBlack = (luminance + 0.05) / 0.05;
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  return { backgroundColor: color, color: contrastWithBlack >= contrastWithWhite ? "#000000" : "#FFFFFF" };
}

// Keep the school's hue while giving outlines and small labels enough contrast on ivory.
export function teamColorInk(value: string | null | undefined) {
  const { color, linear, luminance } = teamColorChannels(value);
  const maxLuminance = 0.13;
  if (luminance <= maxLuminance) return color;

  const channels = linear.map((channel) => {
    const darker = channel * maxLuminance / luminance;
    const encoded = darker <= 0.0031308 ? 12.92 * darker : 1.055 * darker ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255).toString(16).padStart(2, "0");
  });
  return `#${channels.join("").toUpperCase()}`;
}
