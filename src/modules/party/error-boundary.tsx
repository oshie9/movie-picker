import { Component, type ComponentType, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, colors, size, type } from '@/design';

import { leavePartyPage } from './leave';

type State = { error: Error | null };

/**
 * Keeps a crash inside Party (for example after a shared-code change) from blanking the page.
 * A running pass-the-phone party is saved after every swipe, so Try Again picks it back up.
 */
class PartyErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[party] page crashed', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={styles.wrap}>
        <Text style={type.title3}>Party hit a snag</Text>
        <Text style={styles.text}>Everyone’s choices are saved. Try again, and if this keeps happening, let us know.</Text>
        <Button title="Try Again" variant="secondary" onPress={() => this.setState({ error: null })} />
        {/* Never a dead end: the party screen has its swipe-back turned off. */}
        <Button title="Leave" variant="glass" onPress={leavePartyPage} />
      </View>
    );
  }
}

/** Wraps a Party page in the safety net above. */
export function guarded<P extends object>(Screen: ComponentType<P>) {
  function Guarded(props: P) {
    return (
      <PartyErrorBoundary>
        <Screen {...props} />
      </PartyErrorBoundary>
    );
  }
  Guarded.displayName = `Guarded(${Screen.displayName ?? Screen.name})`;
  return Guarded;
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 12, padding: size.gutter },
  text: { ...type.subheadline, textAlign: 'center', marginBottom: 8 },
});
