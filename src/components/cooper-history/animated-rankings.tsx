"use client";

import { Component, createRef, type ReactNode } from "react";
import { mobileLayoutQuery } from "@/components/ui/use-mobile-layout";

type Props = { children: ReactNode; className: string };
type Position = { left: number; top: number; transform: string; opacity: string };
type Snapshot = Map<HTMLElement, Position>;

const timing = { duration: 280, easing: "cubic-bezier(.2,.75,.25,1)" };

export class AnimatedRankings extends Component<Props, object, Snapshot | null> {
  private list = createRef<HTMLOListElement>();
  private motionPreference: MediaQueryList | null = null;

  private items() {
    return Array.from(this.list.current?.children ?? []) as HTMLElement[];
  }

  private cancelMotion = () => {
    for (const item of this.items()) {
      for (const animation of item.getAnimations()) animation.cancel();
    }
  };

  componentDidMount() {
    this.motionPreference = window.matchMedia(`(prefers-reduced-motion: reduce), ${mobileLayoutQuery}`);
    this.motionPreference.addEventListener("change", this.cancelMotion);
    window.addEventListener("resize", this.cancelMotion);
  }

  componentWillUnmount() {
    this.motionPreference?.removeEventListener("change", this.cancelMotion);
    window.removeEventListener("resize", this.cancelMotion);
  }

  // React calls this immediately before it reorders the existing list nodes.
  getSnapshotBeforeUpdate(): Snapshot | null {
    if (this.motionPreference?.matches) return null;
    const positions: Snapshot = new Map();
    for (const item of this.items()) {
      const style = getComputedStyle(item);
      positions.set(item, {
        left: item.offsetLeft,
        top: item.offsetTop,
        transform: style.transform,
        opacity: style.opacity,
      });
    }
    return positions;
  }

  componentDidUpdate(_props: Props, _state: object, before: Snapshot | null) {
    if (!before) return;
    const moves = this.items().map((item) => ({
      item, previous: before.get(item), left: item.offsetLeft, top: item.offsetTop,
    }));
    for (const { item, previous, left, top } of moves) {
      if (!previous) {
        item.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], timing);
        continue;
      }
      if (previous.left === left && previous.top === top) continue;

      // Include the current translation so a second move starts where the eye sees the card.
      const translation = new DOMMatrixReadOnly(previous.transform === "none" ? undefined : previous.transform);
      const x = previous.left - left + translation.m41;
      const y = previous.top - top + translation.m42;
      for (const animation of item.getAnimations()) animation.cancel();
      item.animate([
        { transform: `translate(${x}px, ${y}px)`, opacity: previous.opacity },
        { transform: "none", opacity: 1 },
      ], timing);
    }
  }

  render() {
    return (
      <ol ref={this.list} className={this.props.className} aria-label="Teams ranked by average Elo">
        {this.props.children}
      </ol>
    );
  }
}
