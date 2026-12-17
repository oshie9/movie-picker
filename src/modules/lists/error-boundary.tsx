import { Component, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, colors, size, type } from '@/design';

type State = { error: Error | null };

/**
 * Keeps a crash inside Lists (for example after a shared-code change) from blanking the page.
 * Shows a short message and a Try Again button instead of an empty screen.
 */
export class ListsErrorBoundary extends Component<{ children: ReactNode; title?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[lists] page crashed', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={styles.wrap}>
        <Text style={type.title3}>{this.props.title ?? 'This list hit a snag'}</Text>
        <Text style={styles.text}>Your lists are safe. Try again, and if this keeps happening, let us know.</Text>
        <Button title="Try Again" variant="secondary" onPress={() => this.setState({ error: null })} />
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 12, padding: size.gutter },
  text: { ...type.subheadline, textAlign: 'center', marginBottom: 8 },
});
