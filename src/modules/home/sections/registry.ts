import type { ComponentType } from 'react';

import { Doors } from '../doors';
import { CuratedListsSection } from './curated-lists';
import { DecadesSection } from './decades';
import { GenresSection } from './genres';
import { DiscoverHeader } from './header';
import { MadeForYouSection } from './made-for-you';
import { MoodsSection } from './moods';
import { MoreToExploreSection } from './more-to-explore';
import { PickOfTheDaySection } from './pick-of-the-day';

export type DiscoverSection = {
  id: string;
  /** Name of its switch in Settings > Discover. */
  title: string;
  component: ComponentType;
  /** On when the person hasn't touched its switch. */
  defaultOn: boolean;
};

/**
 * Discover, top to bottom. Each section is its own folder (component + hook) and draws only itself,
 * inside its own error boundary. To add, move, swap or retire one, change this list; nothing else.
 */
export const DISCOVER_SECTIONS: DiscoverSection[] = [
  { id: 'header', title: 'SeenIt Header', component: DiscoverHeader, defaultOn: true },
  { id: 'moods', title: 'Mood Row', component: MoodsSection, defaultOn: false },
  { id: 'pick-of-the-day', title: 'Pick of the Day', component: PickOfTheDaySection, defaultOn: true },
  { id: 'made-for-you', title: 'Made for You', component: MadeForYouSection, defaultOn: true },
  { id: 'curated-lists', title: 'Curated Lists', component: CuratedListsSection, defaultOn: true },
  { id: 'decades', title: 'Explore by Decade', component: DecadesSection, defaultOn: true },
  { id: 'genres', title: 'Browse Genres', component: GenresSection, defaultOn: true },
  { id: 'more-to-explore', title: 'More to Explore', component: MoreToExploreSection, defaultOn: true },
  // The old "Explore by Decade and Country" doors (PR 71). Off by default: Explore by Decade covers it.
  { id: 'decade-country-doors', title: 'Decade and Country Doors', component: Doors, defaultOn: false },
];

export const isSectionOn = (s: DiscoverSection, switches: Record<string, boolean>) => switches[s.id] ?? s.defaultOn;
