"use client";
import { Component, ReactNode } from "react";

/** Keeps one broken widget (e.g. a wallet extension misbehaving in an in-app browser) from taking down the page. */
export default class SafeBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error("Recovered from widget error:", e);
  }
  render() {
    return this.state.failed ? this.props.fallback ?? null : this.props.children;
  }
}
