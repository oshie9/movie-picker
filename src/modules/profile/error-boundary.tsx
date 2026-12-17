import { Component, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, colors, size, type } from '@/design';

type State = { error: Error | null };

/** Keeps a crash on a Profile page from blanking it: a short message and Try Again instead. */
class ProfileErrorBoundary extends Component<{ children: ReactNode; title: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`[profile] ${this.props.title} crashed`, error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={styles.wrap}>
        <Text style={type.title3}>{this.props.title} hit a snag</Text>
        <Text style={styles.text}>Your films and trophies are safe. Try again, and if this keeps happening, let us know.</Text>
        <Button title="Try Again" variant="secondary" onPress={() => this.setState({ error: null })} />
      </View>
    );
  }
}

/** Wraps a page in the Profile safety net. */
export function guarded<P extends object>(Screen: ComponentType<P>, title: string) {
  function Guarded(props: P) {
    return <ProfileErrorBoundary title={title}><Screen {...props} /></ProfileErrorBoundary>;
  }
  Guarded.displayName = `Guarded(${title})`;
  return Guarded;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 12, padding: size.gutter },
  text: { ...type.subheadline, textAlign: 'center', marginBottom: 8 },
});
