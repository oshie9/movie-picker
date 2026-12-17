// Person page lives in its own module: src/modules/film-cast.
import { PersonScreen } from '@/modules/film-cast';

export default PersonScreen;

// Safety net: a crash shows Expo Router's retry screen instead of closing the app.
export { ErrorBoundary } from 'expo-router';
