import { MyMoviesErrorBoundary } from './error-boundary';
import { MyMoviesScreen as Screen } from './screen';

/** The My Movies tab, wrapped so an error shows a message instead of a blank page. */
export function MyMoviesScreen() {
  return (
    <MyMoviesErrorBoundary>
      <Screen />
    </MyMoviesErrorBoundary>
  );
}
