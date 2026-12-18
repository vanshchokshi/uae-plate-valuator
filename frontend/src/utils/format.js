import { EMIRATES_CONFIG } from '../constants/emirates';

export const formatAED = (val) => {
  if (val === undefined || val === null || isNaN(val)) return '0';
  return Number(val).toLocaleString('en-US');
};

export const formatCompactAED = (val) => {
  const num = Number(val);
  if (!num || isNaN(num)) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(num >= 10_000_000 ? 1 : 2)}M`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}K`;
  return num.toLocaleString('en-US');
};

const SORTED_EMIRATE_PREFIXES = [...EMIRATES_CONFIG]
  .map((e) => e.id.toUpperCase())
  .sort((a, b) => b.length - a.length);

/**
 * Parse a plate display string such as:
 * 'DUBAI AA 333', 'ABU DHABI CAT 1 77', 'RAS AL KHAIMAH V 999', 'SHARJAH 786'
 * into { emirate, code, number } suitable for populating the valuation form.
 */
export const parsePlateDisplay = (rawPlate, fallbackEmirate = 'Dubai') => {
  const raw = (rawPlate || '').trim();
  const upper = raw.toUpperCase();

  let matchedEmirate = fallbackEmirate;
  let remainder = raw;

  for (const prefix of SORTED_EMIRATE_PREFIXES) {
    if (upper.startsWith(`${prefix} `)) {
      const cfg = EMIRATES_CONFIG.find((e) => e.id.toUpperCase() === prefix);
      matchedEmirate = cfg ? cfg.label : fallbackEmirate;
      remainder = raw.slice(prefix.length).trim();
      break;
    }
  }

  const tokens = remainder.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return { emirate: matchedEmirate, code: '', number: '' };
  }
  if (tokens.length === 1) {
    return { emirate: matchedEmirate, code: '', number: tokens[0] };
  }

  const number = tokens[tokens.length - 1];
  let code = tokens.slice(0, -1).join(' ');
  // Normalize 'CAT 1' -> '1' for Abu Dhabi numeric input field
  if (matchedEmirate.toLowerCase() === 'abu dhabi' && code.toUpperCase().startsWith('CAT ')) {
    code = code.slice(4).trim();
  }
  return { emirate: matchedEmirate, code, number };
};
