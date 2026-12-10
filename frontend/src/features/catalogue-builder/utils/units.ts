export type LengthUnit = 'mm' | 'cm' | 'in';

const perMm: Record<LengthUnit, number> = { mm: 1, cm: 0.1, in: 1 / 25.4 };

function convert(valueMm: number, unit: LengthUnit) {
  const value = valueMm * perMm[unit];
  const rounded = unit === 'mm' ? Math.round(value) : Math.round(value * 10) / 10;
  return String(rounded);
}

export const asUnit = (value: string): LengthUnit => (value === 'cm' || value === 'in' ? value : 'mm');

/** "1200 x 1800 mm" -> "1200x1800MM" in the chosen unit ("120x180CM", "47.2x70.9IN"). Returns the input when it has no numbers. */
export function sizeInUnit(size: string, unit: LengthUnit): string {
  const parts = size.replace(/mm$/i, '').split(/\s*[x×X]\s*/).map((part) => Number(part.trim()));
  if (!parts.length || parts.some((part) => !Number.isFinite(part) || part <= 0)) return size;
  return `${parts.map((part) => convert(part, unit)).join('x')}${unit.toUpperCase()}`;
}

/** "9" or "9 mm" -> "09 MM" in mm, "0.9 CM" or "0.4 IN" otherwise. Returns '—' when empty or not a number. */
export function thicknessInUnit(thickness: string | undefined, unit: LengthUnit): string {
  const number = Number((thickness ?? '').replace(/\s*mm$/i, '').trim());
  if (!thickness || !Number.isFinite(number) || number <= 0) return '—';
  if (unit === 'mm') return `${number < 10 && Number.isInteger(number) ? `0${number}` : number} MM`;
  return `${convert(number, unit)} ${unit.toUpperCase()}`;
}
