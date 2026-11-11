/** @vitest-environment jsdom */
import React from "react";
import { View } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { ComposerInputPresentation } from "./presentation";

vi.stubGlobal("React", React);

// Stable nodes and callbacks: the presentation is memoised on them, and the lint rules keep them
// out of the render call.
const SURFACE = <div data-testid="surface" />;
const TOOLBAR = <div data-testid="toolbar" />;
const SEND = <div data-testid="send" />;
const TRAILING = <div data-testid="trailing" />;
const LEADING = <div data-testid="leading" />;
const ATTACHMENTS = <div data-testid="attachments" />;
const INPUT_WRAPPER_REF = React.createRef<React.ComponentRef<typeof View>>();
function noop(): void {}

function draw(singleLine: boolean, trailing?: React.ReactNode, leading?: React.ReactNode) {
  const { container } = render(
    <ComposerInputPresentation
      fullscreen={false}
      controlSizing="touch"
      sendIconSize={20}
      surface={SURFACE}
      toolbar={TOOLBAR}
      send={SEND}
      error={null}
      onExit={noop}
      inputWrapperRef={INPUT_WRAPPER_REF}
      inputWrapperStyle={undefined}
      inputPointerEvents="auto"
      attachmentSlot={ATTACHMENTS}
      inputLeading={null}
      singleLine={singleLine}
      singleLineTrailing={trailing}
      singleLineLeading={leading}
      showFullscreenButton={false}
      onEnter={noop}
      overlay={null}
    />,
  );
  return container;
}

describe("ComposerInputPresentation", () => {
  it("keeps the toolbar row and the attachment slot below the box by default", () => {
    const container = draw(false);
    expect(container.querySelector('[data-testid="toolbar"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="attachments"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="send"]')).toBeNull();
  });

  it("drops the toolbar row and keeps Send inside the box when a card owns the page", () => {
    const container = draw(true);
    expect(container.querySelector('[data-testid="toolbar"]')).toBeNull();
    expect(container.querySelector('[data-testid="attachments"]')).toBeNull();
    expect(container.querySelector('[data-testid="send"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="surface"]')).toBeTruthy();
  });

  // THOR(ux-v2 R-01): the resting dock's trailing disc is whatever the dock ends in — Send, Stop,
  // or the voice disc the toolbar row would carry. The dock picks it; the presentation shows it.
  it("ends the one-line box in the dock's own trailing control when it names one", () => {
    const container = draw(true, TRAILING);
    expect(container.querySelector('[data-testid="trailing"]')).toBeTruthy();
    expect(container.querySelector('[data-testid="send"]')).toBeNull();
  });

  it("keeps the dock's trailing control out of the full layout", () => {
    const container = draw(false, TRAILING);
    expect(container.querySelector('[data-testid="trailing"]')).toBeNull();
    expect(container.querySelector('[data-testid="toolbar"]')).toBeTruthy();
  });

  // THOR(p2-32): the one-line dock hides the toolbar row, so whatever the toolbar would have put
  // ahead of its voice disc has to live in the box to stay reachable.
  it("keeps the one-line dock's leading content ahead of its disc", () => {
    const container = draw(true, TRAILING, LEADING);
    const leading = container.querySelector('[data-testid="leading"]');
    const trailing = container.querySelector('[data-testid="trailing"]');
    expect(leading).toBeTruthy();
    expect(trailing).toBeTruthy();
    expect(
      leading!.compareDocumentPosition(trailing!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("draws nothing ahead of the disc when the dock names no leading content", () => {
    const container = draw(true, TRAILING);
    expect(container.querySelector('[data-testid="leading"]')).toBeNull();
    expect(container.querySelector('[data-testid="trailing"]')).toBeTruthy();
  });

  it("leaves the leading content out of the full layout", () => {
    const container = draw(false, TRAILING, LEADING);
    expect(container.querySelector('[data-testid="leading"]')).toBeNull();
  });
});
