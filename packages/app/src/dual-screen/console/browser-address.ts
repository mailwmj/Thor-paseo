/**
 * THOR(browser): the addresses the lower screen's "open URL" entry accepts, and the recent list it
 * offers (P2-15).
 *
 * The upper screen's browser tab loads whatever this returns, so it is lenient about what a person
 * types (no scheme, a bare `host:port`) and strict about what a WebView can open: only `http:` and
 * `https:`, and never an empty or scheme-less address.
 */

/** How many addresses the lower screen offers back as candidates. */
export const RECENT_ADDRESS_LIMIT = 5;

const HTTP_PROTOCOLS = new Set(["http:", "https:"]);

/** `scheme:` at the start, without the `//`. */
const SCHEME_PATTERN = /^([a-zA-Z][a-zA-Z\d+.-]*):/;

/** A host that only ever answers in clear text: the phone itself and a loopback address. */
const LOOPBACK_HOST = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1])(?::\d+)?(?:[/?#]|$)/i;

/**
 * The address to load, or `null` when this is not something a browser tab can open.
 *
 * Normalizing means picking the scheme the person left out: a loopback host or an explicit port is
 * a development server and gets `http://` (a TLS handshake with it would fail), anything else gets
 * `https://`, and a typed `//host` keeps the https it implies. An explicit scheme survives only when
 * it is http(s) — `mailto:`, `file:` and `javascript:` belong to the system, not to this tab.
 */
export function normalizeBrowserAddress(input: string): string | null {
  const trimmed = input.trim();
  // A URL never contains a space, and a search phrase that does is not an address.
  if (!trimmed || /\s/.test(trimmed)) return null;

  const candidate = withScheme(trimmed);
  if (!candidate) return null;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (!HTTP_PROTOCOLS.has(url.protocol) || !url.hostname) return null;
  return url.href;
}

/** The address with its scheme filled in, or `null` when the person typed a scheme we refuse. */
function withScheme(trimmed: string): string | null {
  const scheme = SCHEME_PATTERN.exec(trimmed)?.[1];
  if (!scheme) {
    return trimmed.startsWith("//") ? `https:${trimmed}` : `${defaultScheme(trimmed)}${trimmed}`;
  }
  if (trimmed.startsWith(`${scheme}://`)) {
    return trimmed;
  }
  // `host:8080` looks like a scheme to the pattern above; a port is digits and a scheme is not.
  if (/^\d+(?:[/?#]|$)/.test(trimmed.slice(scheme.length + 1))) {
    return `${defaultScheme(trimmed)}${trimmed}`;
  }
  return null;
}

function defaultScheme(trimmed: string): "http://" | "https://" {
  const explicitPort = /^[^/?#]+:\d+(?:[/?#]|$)/.test(trimmed);
  return LOOPBACK_HOST.test(trimmed) || explicitPort ? "http://" : "https://";
}

/**
 * The recent list after visiting `address`: newest first, one entry per address, never longer than
 * `RECENT_ADDRESS_LIMIT`. Addresses arrive normalized, so two visits to the same page are the same
 * string and the comparison stays a plain equality.
 */
export function rememberRecentAddress(
  recent: readonly string[],
  address: string,
): readonly string[] {
  return [address, ...recent.filter((entry) => entry !== address)].slice(0, RECENT_ADDRESS_LIMIT);
}
