import { networkInterfaces } from 'node:os';

export interface LanAddressInfo {
  interfaceName: string;
  address: string;
  isPreferredWifiOrLan: boolean;
}

const VIRTUAL_ADAPTER_REGEX = /(vethernet|wsl|hyper-v|virtualbox|vmware|docker|loopback|vbox)/i;
const WIFI_ADAPTER_REGEX = /(wi-?fi|wlan|wireless|airport|en0)/i;

/**
 * Discovers all non-internal IPv4 addresses on the host machine, sorting
 * physical Wi-Fi / LAN interfaces ahead of virtual hypervisor interfaces.
 */
export function getLocalLanIpv4Addresses(): LanAddressInfo[] {
  const nets = networkInterfaces();
  const results: LanAddressInfo[] = [];

  for (const [name, records] of Object.entries(nets)) {
    if (!records) continue;
    for (const rec of records) {
      const isIpv4 = rec.family === 'IPv4' || (rec as unknown as { family?: number }).family === 4;
      if (!isIpv4 || rec.internal) continue;
      if (rec.address.startsWith('169.254.')) continue; // skip link-local APIPA

      const isVirtual = VIRTUAL_ADAPTER_REGEX.test(name);
      results.push({
        interfaceName: name,
        address: rec.address,
        isPreferredWifiOrLan: !isVirtual,
      });
    }
  }

  results.sort((a, b) => {
    if (a.isPreferredWifiOrLan !== b.isPreferredWifiOrLan) {
      return a.isPreferredWifiOrLan ? -1 : 1;
    }
    const aWifi = WIFI_ADAPTER_REGEX.test(a.interfaceName);
    const bWifi = WIFI_ADAPTER_REGEX.test(b.interfaceName);
    if (aWifi !== bWifi) return aWifi ? -1 : 1;

    const a192 = a.address.startsWith('192.168.');
    const b192 = b.address.startsWith('192.168.');
    if (a192 !== b192) return a192 ? -1 : 1;

    return a.interfaceName.localeCompare(b.interfaceName);
  });

  return results;
}

const PRIVATE_LAN_ORIGIN_REGEX =
  /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|[a-zA-Z0-9-]+\.local|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(?::\d{1,5})?$/i;

const MOBILE_NATIVE_SCHEME_REGEX = /^(?:capacitor|ionic|exp|tauri|file):\/\//i;

/**
 * Allows:
 * - Native mobile/watch/CLI clients with no browser `Origin` header (or WebView `'null'`)
 * - Explicit origins from `CORS_ORIGINS`
 * - Localhost & private RFC-1918 LAN IPv4 origins (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`)
 * - Native hybrid mobile WebView schemes (`capacitor://`, `ionic://`, `exp://`)
 */
export function isAllowedCorsOrigin(
  origin: string | undefined,
  explicitAllowlist: readonly string[],
): boolean {
  if (!origin || origin === 'null') return true;
  if (explicitAllowlist.includes(origin)) return true;
  if (MOBILE_NATIVE_SCHEME_REGEX.test(origin)) return true;
  if (PRIVATE_LAN_ORIGIN_REGEX.test(origin)) return true;
  return false;
}
