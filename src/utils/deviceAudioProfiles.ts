export interface DeviceAudioProfile {
  key: string;
  outputRoute: string;
  deviceName: string;
  displayName: string;
  loudnessNormalization: boolean;
  /** Strictly clamped between -6 dB and 0 dB (never positive gain above 0 dB). */
  headroomTrimDb: number;
  pauseOnDisconnect: boolean;
  updatedAt: string;
}

export interface DeviceAudioProfilePatch {
  loudnessNormalization?: boolean;
  headroomTrimDb?: number;
  pauseOnDisconnect?: boolean;
}

const STORAGE_KEY = 'kafal_device_audio_profiles_v1';
const MAX_STORED_DEVICES = 40;

export function clampHeadroomTrimDb(value: number | undefined | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const clamped = Math.max(-6, Math.min(0, value));
  return Math.round(clamped * 2) / 2;
}

export function headroomDbToLinear(db: number): number {
  const clamped = clampHeadroomTrimDb(db);
  if (clamped >= 0) return 1;
  return Math.max(0.01, Math.min(1, Math.pow(10, clamped / 20)));
}

function normalizeSegment(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function buildDeviceProfileKey(
  outputRoute: string,
  deviceName: string
): string {
  const routePart = normalizeSegment(outputRoute || 'unknown') || 'unknown';
  const devicePart = normalizeSegment(deviceName || 'default') || 'default';
  return `${routePart}::${devicePart}`;
}

export function buildDeviceDisplayName(
  outputRoute: string,
  deviceName: string
): string {
  const route = (outputRoute || 'Unknown Route').trim();
  const device = (deviceName || '').trim();
  if (!device || device.toLowerCase() === route.toLowerCase()) {
    return route;
  }
  return `${device} · ${route}`;
}

function readAllProfilesMap(): Record<string, DeviceAudioProfile> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, DeviceAudioProfile>;
  } catch {
    return {};
  }
}

function writeAllProfilesMap(map: Record<string, DeviceAudioProfile>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const entries = Object.entries(map);
    if (entries.length > MAX_STORED_DEVICES) {
      entries.sort((a, b) => Date.parse(b[1].updatedAt || '') - Date.parse(a[1].updatedAt || ''));
      const trimmed: Record<string, DeviceAudioProfile> = {};
      for (const [k, v] of entries.slice(0, MAX_STORED_DEVICES)) {
        trimmed[k] = v;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota or restricted WebView errors
  }
}

export function hasStoredDeviceProfile(
  outputRoute: string,
  deviceName: string
): boolean {
  const key = buildDeviceProfileKey(outputRoute, deviceName);
  const map = readAllProfilesMap();
  return Object.prototype.hasOwnProperty.call(map, key) && Boolean(map[key]);
}

export function createDefaultDeviceProfile(
  outputRoute: string,
  deviceName: string
): DeviceAudioProfile {
  const safeRoute = (outputRoute || 'Web / Browser Output').trim();
  const safeDevice = (deviceName || 'System Default').trim();
  return {
    key: buildDeviceProfileKey(safeRoute, safeDevice),
    outputRoute: safeRoute,
    deviceName: safeDevice,
    displayName: buildDeviceDisplayName(safeRoute, safeDevice),
    loudnessNormalization: false,
    headroomTrimDb: 0,
    pauseOnDisconnect: true,
    updatedAt: new Date().toISOString(),
  };
}

export function getDeviceAudioProfile(
  outputRoute: string,
  deviceName: string
): DeviceAudioProfile {
  const fallback = createDefaultDeviceProfile(outputRoute, deviceName);
  const map = readAllProfilesMap();
  const existing = map[fallback.key];
  if (!existing || typeof existing !== 'object') {
    return fallback;
  }
  return {
    key: fallback.key,
    outputRoute: fallback.outputRoute,
    deviceName: fallback.deviceName,
    displayName: fallback.displayName,
    loudnessNormalization:
      typeof existing.loudnessNormalization === 'boolean'
        ? existing.loudnessNormalization
        : false,
    headroomTrimDb: clampHeadroomTrimDb(existing.headroomTrimDb),
    pauseOnDisconnect:
      typeof existing.pauseOnDisconnect === 'boolean'
        ? existing.pauseOnDisconnect
        : true,
    updatedAt:
      typeof existing.updatedAt === 'string'
        ? existing.updatedAt
        : fallback.updatedAt,
  };
}

export function saveDeviceAudioProfile(
  outputRoute: string,
  deviceName: string,
  patch: DeviceAudioProfilePatch
): DeviceAudioProfile {
  const current = getDeviceAudioProfile(outputRoute, deviceName);
  const next: DeviceAudioProfile = {
    ...current,
    ...(typeof patch.loudnessNormalization === 'boolean'
      ? { loudnessNormalization: patch.loudnessNormalization }
      : {}),
    ...(patch.headroomTrimDb !== undefined
      ? { headroomTrimDb: clampHeadroomTrimDb(patch.headroomTrimDb) }
      : {}),
    ...(typeof patch.pauseOnDisconnect === 'boolean'
      ? { pauseOnDisconnect: patch.pauseOnDisconnect }
      : {}),
    updatedAt: new Date().toISOString(),
  };
  const map = readAllProfilesMap();
  map[next.key] = next;
  writeAllProfilesMap(map);
  return next;
}

export function resetDeviceAudioProfile(
  outputRoute: string,
  deviceName: string
): DeviceAudioProfile {
  const defaults = createDefaultDeviceProfile(outputRoute, deviceName);
  const map = readAllProfilesMap();
  if (defaults.key in map) {
    delete map[defaults.key];
    writeAllProfilesMap(map);
  }
  return defaults;
}
