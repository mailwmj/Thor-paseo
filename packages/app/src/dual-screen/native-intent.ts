const HTTP_ORIGIN_PREFIX = /^https?:\/\/[^/?#]*/i;
const CUSTOM_SCHEME_PREFIX = /^[^/?#:]+:\/\//;
const QUERY_OR_HASH_SUFFIX = /[?#][\s\S]*$/;
const EDGE_SLASHES = /^\/+|\/+$/g;

function stripSchemeOrOrigin(value: string): string {
  if (HTTP_ORIGIN_PREFIX.test(value)) {
    return value.replace(HTTP_ORIGIN_PREFIX, "");
  }
  return value.replace(CUSTOM_SCHEME_PREFIX, "");
}

function extractRoutePath(rawPath: string): string {
  const withoutOrigin = stripSchemeOrOrigin(rawPath.trim());
  const pathname = withoutOrigin.replace(QUERY_OR_HASH_SUFFIX, "");
  return pathname.replace(EDGE_SLASHES, "");
}

export interface ResolveThorSystemPathInput {
  path: string;
  isDualEnabled: boolean;
}

export function resolveThorSystemPath(input: ResolveThorSystemPathInput): string {
  if (!input.isDualEnabled) {
    return input.path;
  }
  if (extractRoutePath(input.path).toLowerCase() === "pair") {
    return "/";
  }
  return input.path;
}
