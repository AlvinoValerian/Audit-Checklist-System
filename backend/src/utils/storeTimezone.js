const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/**
 * Resolves a store's `time_zone` column into standardized Indonesian timezone metadata
 * (supports WIB / UTC+7, WITA / UTC+8, WIT / UTC+9, and IANA identifiers).
 *
 * @param {string|null|undefined} rawTimeZone
 * @returns {{ abbr: 'WIB'|'WITA'|'WIT', offsetHours: number, offsetString: string, iana: string, label: string }}
 */
const resolveStoreTimezone = (rawTimeZone) => {
  const upper = String(rawTimeZone || '').trim().toUpperCase();

  if (
    upper.includes('WITA') ||
    upper.includes('MAKASSAR') ||
    upper.includes('DENPASAR') ||
    upper.includes('BALI') ||
    upper.includes('+8') ||
    upper.includes('UTC+8') ||
    upper.includes('GMT+8')
  ) {
    return {
      abbr: 'WITA',
      offsetHours: 8,
      offsetString: '+08:00',
      iana: 'Asia/Makassar',
      label: 'WITA (UTC+8)',
    };
  }

  if (
    (upper.includes('WIT') && !upper.includes('WITA')) ||
    upper.includes('JAYAPURA') ||
    upper.includes('PAPUA') ||
    upper.includes('AMBON') ||
    upper.includes('+9') ||
    upper.includes('UTC+9') ||
    upper.includes('GMT+9')
  ) {
    return {
      abbr: 'WIT',
      offsetHours: 9,
      offsetString: '+09:00',
      iana: 'Asia/Jayapura',
      label: 'WIT (UTC+9)',
    };
  }

  return {
    abbr: 'WIB',
    offsetHours: 7,
    offsetString: '+07:00',
    iana: 'Asia/Jakarta',
    label: 'WIB (UTC+7)',
  };
};

/**
 * Returns local calendar & clock parts for a given Date in the target store timezone.
 */
const getStoreDateParts = (date = new Date(), rawTimeZone = 'Asia/Jakarta') => {
  const safeDate = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
  const tz = resolveStoreTimezone(rawTimeZone);
  const shifted = new Date(safeDate.getTime() + tz.offsetHours * 60 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const monthStr = String(month + 1).padStart(2, '0');
  const dayStr = String(day).padStart(2, '0');
  const hours = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const hoursStr = String(hours).padStart(2, '0');
  const minsStr = String(minutes).padStart(2, '0');
  const dayOfWeekShort = SHORT_DAYS_ID[shifted.getUTCDay()];

  return {
    dateStr: `${year}-${monthStr}-${dayStr}`,
    dayOfWeekShort,
    hours,
    minutes,
    wibHours: hours,
    wibMinutes: minutes,
    currentMinutes: hours * 60 + minutes,
    timeStr: `${hoursStr}:${minsStr}`,
    tzAbbr: tz.abbr,
    tzOffsetHours: tz.offsetHours,
    tzOffsetString: tz.offsetString,
    tzIana: tz.iana,
    tzLabel: tz.label,
    formattedDateTime: `${day} ${SHORT_MONTHS_ID[month]} ${year}, ${hoursStr}:${minsStr} ${tz.abbr}`,
    formattedDateLong: safeDate.toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: tz.iana,
    }),
  };
};

/**
 * Formats a wall-clock TIME column (`1970-01-01T...` / `'HH:mm'`) or TIMESTAMPTZ in the store's timezone.
 */
const formatTimeStringInTz = (time, rawTimeZone = 'Asia/Jakarta') => {
  if (!time) return '09:00';
  const tz = resolveStoreTimezone(rawTimeZone);

  if (typeof time === 'string') {
    if (time.includes('T')) {
      const d = new Date(time);
      if (!isNaN(d.getTime()) && d.getFullYear() > 1970) {
        const shifted = new Date(d.getTime() + tz.offsetHours * 60 * 60 * 1000);
        const h = String(shifted.getUTCHours()).padStart(2, '0');
        const m = String(shifted.getUTCMinutes()).padStart(2, '0');
        return `${h}:${m}`;
      }
      const parts = time.split('T')[1].split(':');
      return `${parts[0]}:${parts[1]}`;
    }
    const parts = time.split(':');
    if (parts.length >= 2) {
      return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
    }
    return time.substring(0, 5);
  }

  if (time instanceof Date) {
    if (time.getFullYear() > 1970) {
      const shifted = new Date(time.getTime() + tz.offsetHours * 60 * 60 * 1000);
      const hours = String(shifted.getUTCHours()).padStart(2, '0');
      const minutes = String(shifted.getUTCMinutes()).padStart(2, '0');
      return `${hours}:${minutes}`;
    }
    const hours = String(time.getUTCHours()).padStart(2, '0');
    const minutes = String(time.getUTCMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }

  return '09:00';
};

/**
 * Formats a Date / ISO string as `"YYYY-MM-DD"` in the target store timezone.
 */
const formatDateStringInTz = (date, rawTimeZone = 'Asia/Jakarta') => {
  if (!date) return '';
  const tz = resolveStoreTimezone(rawTimeZone);

  if (typeof date === 'string') {
    if (date.includes('T')) {
      const d = new Date(date);
      if (!isNaN(d.getTime())) {
        const shifted = new Date(d.getTime() + tz.offsetHours * 60 * 60 * 1000);
        const y = shifted.getUTCFullYear();
        const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
        const day = String(shifted.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }
    }
    return date.split('T')[0].substring(0, 10);
  }

  if (date instanceof Date) {
    const shifted = new Date(date.getTime() + tz.offsetHours * 60 * 60 * 1000);
    const y = shifted.getUTCFullYear();
    const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const day = String(shifted.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  return String(date).substring(0, 10);
};

module.exports = {
  resolveStoreTimezone,
  getStoreDateParts,
  formatTimeStringInTz,
  formatDateStringInTz,
};
