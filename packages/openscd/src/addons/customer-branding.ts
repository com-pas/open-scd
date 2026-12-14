export interface CustomerBranding {
  logo?: CustomerLogo;
}

export interface CustomerLogo {
  /** Absolute same-origin URL of the logo image. */
  src: string;
  alt: string;
}

export const customerBrandingUrl = 'conf/customer-branding.json';

export async function loadCustomerBranding(): Promise<CustomerBranding> {
  try {
    const response = await fetch(customerBrandingUrl);
    if (response.status === 404) return {};
    if (!response.ok)
      return invalidBranding(
        `configuration request failed (${response.status})`
      );
    return parseCustomerBranding(await response.json());
  } catch {
    return invalidBranding('configuration could not be loaded or parsed');
  }
}

export function parseCustomerBranding(config: unknown): CustomerBranding {
  if (!isRecord(config)) return invalidBranding('expected a JSON object');
  if (config.logo === undefined) return {};
  const logo = parseLogo(config.logo);
  return logo ? { logo } : invalidBranding('invalid logo configuration');
}

function parseLogo(logo: unknown): CustomerLogo | undefined {
  if (!isRecord(logo) || typeof logo.src !== 'string') return undefined;
  const src = resolveLogoPath(logo.src);
  if (!src) return undefined;
  return { src, alt: typeof logo.alt === 'string' ? logo.alt : '' };
}

function resolveLogoPath(src: string): string | undefined {
  const path = src.trim();
  if (
    !path ||
    path.startsWith('//') ||
    path.includes('\\') ||
    path.split('/')[0].includes(':') ||
    Array.from(src).some(
      character =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127
    )
  )
    return undefined;
  try {
    const url = new URL(path, document.baseURI);
    return url.origin === window.location.origin ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidBranding(reason: string): CustomerBranding {
  console.warn(`Ignoring customer branding: ${reason}.`);
  return {};
}
