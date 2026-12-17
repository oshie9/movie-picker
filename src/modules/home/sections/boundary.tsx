import { Component, type ReactNode } from 'react';

/**
 * Each Discover section sits in its own boundary: if one throws, it quietly disappears and the
 * rest of the page keeps working.
 */
export class SectionBoundary extends Component<{ id: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.warn(`Discover section "${this.props.id}" failed`, error); }
  render() { return this.state.failed ? null : this.props.children; }
}
