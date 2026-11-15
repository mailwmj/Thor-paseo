import React from "react";
import type { ReactNode } from "react";

interface Vector2D {
  x: number;
  y: number;
}

function unwrapSkiaValue(input: unknown): unknown {
  if (typeof input === "object" && input !== null && !Array.isArray(input) && "value" in input) {
    return (input as { value: unknown }).value;
  }
  return input;
}

function serializeAttr(input: unknown): string | undefined {
  const resolved = unwrapSkiaValue(input);
  if (resolved === undefined || resolved === null) return undefined;
  if (
    typeof resolved === "string" ||
    typeof resolved === "number" ||
    typeof resolved === "boolean"
  ) {
    return String(resolved);
  }
  return JSON.stringify(resolved);
}

function flattenStyle(style: unknown): React.CSSProperties | undefined {
  if (!style) return undefined;
  if (Array.isArray(style)) {
    const merged: Record<string, unknown> = {};
    for (const item of style) {
      const flat = flattenStyle(item);
      if (flat) Object.assign(merged, flat);
    }
    return merged as React.CSSProperties;
  }
  if (typeof style === "object") {
    return style as React.CSSProperties;
  }
  return undefined;
}

export function vec(x: number, y: number): Vector2D {
  return { x, y };
}

export function useCanvasRef() {
  return { current: null };
}

export function Canvas(props: Record<string, unknown>) {
  return React.createElement(
    "div",
    {
      "data-skia": "Canvas",
      "data-testid": props.testID,
      "data-pointer-events": serializeAttr(props.pointerEvents),
      style: flattenStyle(props.style),
    },
    props.children as ReactNode,
  );
}

export function Group(props: Record<string, unknown>) {
  return React.createElement(
    "div",
    {
      "data-skia": "Group",
      "data-opacity": serializeAttr(props.opacity),
      "data-transform": serializeAttr(props.transform),
      "data-origin": serializeAttr(props.origin),
    },
    props.children as ReactNode,
  );
}

export function Circle(props: Record<string, unknown>) {
  return React.createElement(
    "div",
    {
      "data-skia": "Circle",
      "data-cx": serializeAttr(props.cx),
      "data-cy": serializeAttr(props.cy),
      "data-r": serializeAttr(props.r),
      "data-opacity": serializeAttr(props.opacity),
      "data-color": serializeAttr(props.color),
    },
    props.children as ReactNode,
  );
}

export function Rect(props: Record<string, unknown>) {
  return React.createElement(
    "div",
    {
      "data-skia": "Rect",
      "data-x": serializeAttr(props.x),
      "data-y": serializeAttr(props.y),
      "data-width": serializeAttr(props.width),
      "data-height": serializeAttr(props.height),
      "data-opacity": serializeAttr(props.opacity),
      "data-color": serializeAttr(props.color),
    },
    props.children as ReactNode,
  );
}

export function RoundedRect(props: Record<string, unknown>) {
  return React.createElement(
    "div",
    {
      "data-skia": "RoundedRect",
      "data-x": serializeAttr(props.x),
      "data-y": serializeAttr(props.y),
      "data-width": serializeAttr(props.width),
      "data-height": serializeAttr(props.height),
      "data-r": serializeAttr(props.r),
      "data-opacity": serializeAttr(props.opacity),
      "data-color": serializeAttr(props.color),
    },
    props.children as ReactNode,
  );
}

export function Oval(props: Record<string, unknown>) {
  return React.createElement(
    "div",
    {
      "data-skia": "Oval",
      "data-x": serializeAttr(props.x),
      "data-y": serializeAttr(props.y),
      "data-width": serializeAttr(props.width),
      "data-height": serializeAttr(props.height),
      "data-opacity": serializeAttr(props.opacity),
      "data-color": serializeAttr(props.color),
    },
    props.children as ReactNode,
  );
}

export function RadialGradient(props: Record<string, unknown>) {
  return React.createElement("div", {
    "data-skia": "RadialGradient",
    "data-c": serializeAttr(props.c),
    "data-r": serializeAttr(props.r),
    "data-colors": serializeAttr(props.colors),
    "data-positions": serializeAttr(props.positions),
  });
}

export function LinearGradient(props: Record<string, unknown>) {
  return React.createElement("div", {
    "data-skia": "LinearGradient",
    "data-start": serializeAttr(props.start),
    "data-end": serializeAttr(props.end),
    "data-colors": serializeAttr(props.colors),
    "data-positions": serializeAttr(props.positions),
  });
}

export function Picture() {
  return null;
}
