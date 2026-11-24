export const UNIT_TEST_DEFAULT_LOCALE = "en-US";
export const UNIT_TEST_DEFAULT_TIMEZONE = "UTC";

const LOCALE_SHIM_APPLIED = Symbol.for("paseo.thor.unitDefaultLocalePinned");

const INTL_CONSTRUCTORS = [
  "DateTimeFormat",
  "NumberFormat",
  "Collator",
  "PluralRules",
  "RelativeTimeFormat",
  "ListFormat",
  "DisplayNames",
  "Segmenter",
] as const;

type UnknownFunction = (...args: unknown[]) => unknown;
type UnknownConstructor = new (...args: unknown[]) => object;

function resolveDefaultLocaleArg(locale: unknown): unknown {
  if (locale === undefined) return UNIT_TEST_DEFAULT_LOCALE;
  if (Array.isArray(locale) && locale.length === 0) return UNIT_TEST_DEFAULT_LOCALE;
  return locale;
}

function withDefaultLocaleArg(args: readonly unknown[], localeIndex: number): unknown[] {
  const next = [...args];
  if (next.length <= localeIndex) {
    while (next.length < localeIndex) next.push(undefined);
    next.push(UNIT_TEST_DEFAULT_LOCALE);
    return next;
  }
  next[localeIndex] = resolveDefaultLocaleArg(next[localeIndex]);
  return next;
}

function wrapIntlConstructor<T extends object>(Constructor: T): T {
  const proxied: T = new Proxy(Constructor, {
    apply(target, thisArg, argArray) {
      return Reflect.apply(target as UnknownFunction, thisArg, withDefaultLocaleArg(argArray, 0));
    },
    construct(target, argArray, newTarget) {
      const ctor = target as UnknownConstructor;
      return Reflect.construct(
        ctor,
        withDefaultLocaleArg(argArray, 0),
        newTarget === proxied ? ctor : newTarget,
      );
    },
  });
  const proto = (Constructor as { prototype?: unknown }).prototype;
  if (typeof proto === "object" && proto !== null) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, "constructor");
    if (descriptor && "value" in descriptor && (descriptor.configurable || descriptor.writable)) {
      Object.defineProperty(proto, "constructor", {
        value: proxied,
        writable: descriptor.writable,
        enumerable: descriptor.enumerable,
        configurable: descriptor.configurable,
      });
    }
  }
  return proxied;
}

function wrapPrototypeLocaleMethod(proto: object, methodName: string, localeIndex: number): void {
  const record = proto as Record<string, unknown>;
  const original = record[methodName];
  if (typeof original !== "function") return;
  const wrapped = function (this: unknown, ...args: unknown[]): unknown {
    return Reflect.apply(original, this, withDefaultLocaleArg(args, localeIndex));
  };
  Object.defineProperty(wrapped, "name", { value: methodName });
  Object.defineProperty(proto, methodName, {
    value: wrapped,
    writable: true,
    configurable: true,
    enumerable: false,
  });
}

function pinDefaultLocaleOnce(): void {
  const globalRecord = globalThis as Record<PropertyKey, unknown>;
  if (globalRecord[LOCALE_SHIM_APPLIED]) return;

  const intlRecord = Intl as unknown as Record<string, unknown>;
  for (const name of INTL_CONSTRUCTORS) {
    const ctor = intlRecord[name];
    if (typeof ctor === "function") {
      intlRecord[name] = wrapIntlConstructor(ctor);
    }
  }

  // Date/Number/BigInt/String.prototype.toLocale* bind directly to ECMA-402 intrinsics in V8,
  // bypassing globalThis.Intl.*, so wrap the prototype entry points as well.
  for (const methodName of ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]) {
    wrapPrototypeLocaleMethod(Date.prototype, methodName, 0);
  }
  wrapPrototypeLocaleMethod(Number.prototype, "toLocaleString", 0);
  wrapPrototypeLocaleMethod(BigInt.prototype, "toLocaleString", 0);
  wrapPrototypeLocaleMethod(String.prototype, "localeCompare", 1);
  wrapPrototypeLocaleMethod(String.prototype, "toLocaleLowerCase", 0);
  wrapPrototypeLocaleMethod(String.prototype, "toLocaleUpperCase", 0);

  globalRecord[LOCALE_SHIM_APPLIED] = true;
}

/**
 * Isolate unit test workers from host OS locale, timezone, and external Thor build flags.
 *
 * On Windows, Node/ICU ignores POSIX `LC_ALL`/`LANG` and queries Win32 `GetUserDefaultLocaleName`,
 * so default-locale isolation must happen at the JS Intl / prototype layer rather than via env.
 * `process.env.TZ` is honored on both POSIX and Windows in Node 22 (and also passed via Vitest
 * `test.env` before forked workers start); assigning it here also normalizes mixed-case Windows
 * env keys and prevents cross-file drift inside reused fork workers.
 */
export function applyUnitTestEnvIsolation(): void {
  process.env.TZ = UNIT_TEST_DEFAULT_TIMEZONE;
  process.env.EXPO_PUBLIC_THOR_DUAL = "";
  pinDefaultLocaleOnce();
}
