import { Component, type ComponentType, type ReactNode } from 'react';

/** Catches a crash in one film page add-on so it disappears instead of taking the page down. */
class SafeBoundary extends Component<{ children: ReactNode; name: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    if (__DEV__) console.warn(`[film page] ${this.props.name} hit an error and was hidden`, error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Wraps an add-on in the safety net. Use on each module's exported component. */
export function withSafety<P extends object>(name: string, Inner: ComponentType<P>) {
  function Safe(props: P) {
    return <SafeBoundary name={name}><Inner {...props} /></SafeBoundary>;
  }
  Safe.displayName = `Safe(${name})`;
  return Safe;
}
