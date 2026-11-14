import { describe, expect, it, vi } from "vitest";
import type { SpeechHandlers } from "./native-contract";

/**
 * The speech probe, the same shape as the stick's (P2-14): a native module that does not declare the
 * recognizer answers "no speech" instead of throwing at startup, and the JS side stays silent.
 */
const mocks = vi.hoisted(() => ({
  listeners: new Map<string, (event: unknown) => void>(),
  added: [] as string[],
  removed: [] as string[],
  module: {} as Record<string, unknown>,
}));

vi.mock("expo-modules-core", () => ({
  requireNativeModule: () => mocks.module,
}));

function addListener(event: string, handler: (payload: unknown) => void) {
  mocks.added.push(event);
  mocks.listeners.set(event, handler);
  return {
    remove: () => {
      mocks.removed.push(event);
      mocks.listeners.delete(event);
    },
  };
}

function installModule() {
  mocks.listeners.clear();
  mocks.added.length = 0;
  mocks.removed.length = 0;
  // The platform module captures this object at import time, so the fake is mutated in place
  // instead of being replaced: a replaced object would leave the module pointing at the old one.
  for (const key of Object.keys(mocks.module)) delete mocks.module[key];
  Object.assign(mocks.module, {
    addListener,
    startSpeech: vi.fn(async () => true),
    isLingSpeechAvailable: () => true,
    hasLingKey: () => false,
  });
}

function createHandlers() {
  return {
    onPartial: vi.fn(),
    onResult: vi.fn(),
    onError: vi.fn(),
    onEnd: vi.fn(),
  } satisfies SpeechHandlers;
}

/** Imported for every case: the module reads `requireNativeModule` once, so the fake is set first. */
async function loadNative() {
  return import("./native.android");
}

describe("speech native contract", () => {
  it("subscribes to the four speech events and removes them again", async () => {
    installModule();
    const native = await loadNative();
    const handlers = createHandlers();

    expect(native.isSpeechSupported()).toBe(true);
    const unsubscribe = native.subscribeSpeech(handlers);
    expect(mocks.added).toStrictEqual([
      "onSpeechPartial",
      "onSpeechResult",
      "onSpeechError",
      "onSpeechEnd",
    ]);
    mocks.listeners.get("onSpeechPartial")?.({ text: "打开" });
    mocks.listeners.get("onSpeechResult")?.({ text: "打开文件" });
    mocks.listeners.get("onSpeechError")?.({ code: "no-speech" });
    mocks.listeners.get("onSpeechEnd")?.({});
    expect(handlers.onPartial).toHaveBeenCalledWith({ text: "打开" });
    expect(handlers.onResult).toHaveBeenCalledWith({ text: "打开文件" });
    expect(handlers.onError).toHaveBeenCalledWith({ code: "no-speech" });
    expect(handlers.onEnd).toHaveBeenCalledTimes(1);

    unsubscribe();
    expect(mocks.removed).toStrictEqual([
      "onSpeechPartial",
      "onSpeechResult",
      "onSpeechError",
      "onSpeechEnd",
    ]);
  });

  it("passes the locale through and answers whether a session started", async () => {
    installModule();
    const native = await loadNative();
    await expect(native.startSpeech({ locale: "zh-CN" })).resolves.toBe(true);
    expect(mocks.module.startSpeech).toHaveBeenCalledWith({ locale: "zh-CN" });
  });

  it("answers no speech on a phone that has no recognizer", async () => {
    // GATE-G: the build declares the recognizer, the device has none. Starting a session there would
    // only produce a `no-service` toast, so the mic keeps the behaviour it had before the card.
    installModule();
    mocks.module.isLingSpeechAvailable = () => false;
    const native = await loadNative();

    expect(native.isSpeechSupported()).toBe(false);
    expect(native.subscribeSpeech(createHandlers())).toBeInstanceOf(Function);
    expect(mocks.added).toStrictEqual([]);
  });

  it("answers no speech on a native module that predates it", async () => {
    installModule();
    delete mocks.module.startSpeech;
    const native = await loadNative();

    expect(native.isSpeechSupported()).toBe(false);
    expect(native.subscribeSpeech(createHandlers())).toBeInstanceOf(Function);
    expect(mocks.added).toStrictEqual([]);
    await expect(native.startSpeech()).resolves.toBe(false);
    // The release calls must not throw either: native without speech has nothing to stop.
    expect(() => native.stopSpeech()).not.toThrow();
    expect(() => native.cancelSpeech()).not.toThrow();
  });

  it("does not start the old system recognizer on a pre-Ling build", async () => {
    installModule();
    delete mocks.module.isLingSpeechAvailable;
    const native = await loadNative();
    expect(native.isSpeechSupported()).toBe(false);
    await expect(native.startSpeech()).resolves.toBe(false);
    expect(mocks.module.startSpeech).not.toHaveBeenCalled();
  });

  it("subscribes to onSpeechLevel when provided and removes it on cleanup", async () => {
    installModule();
    const native = await loadNative();
    const onLevel = vi.fn();
    const handlers = { ...createHandlers(), onLevel };

    const unsubscribe = native.subscribeSpeech(handlers);
    expect(mocks.added).toContain("onSpeechLevel");
    mocks.listeners.get("onSpeechLevel")?.({ level: 0.42 });
    expect(onLevel).toHaveBeenCalledWith({ level: 0.42 });

    unsubscribe();
    expect(mocks.removed).toContain("onSpeechLevel");
  });

  it("ignores missing onSpeechLevel on an older native build", async () => {
    installModule();
    mocks.module.addListener = (event: string, listener: (payload: unknown) => void) => {
      if (event === "onSpeechLevel") throw new Error("Unknown event onSpeechLevel");
      return addListener(event, listener);
    };
    const native = await loadNative();
    const onLevel = vi.fn();
    const handlers = { ...createHandlers(), onLevel };

    const unsubscribe = native.subscribeSpeech(handlers);
    mocks.listeners.get("onSpeechPartial")?.({ text: "hello" });
    expect(handlers.onPartial).toHaveBeenCalledWith({ text: "hello" });
    expect(onLevel).not.toHaveBeenCalled();

    unsubscribe();
    expect(mocks.removed).not.toContain("onSpeechLevel");
  });
});
