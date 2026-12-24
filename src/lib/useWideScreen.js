import { useSyncExternalStore } from 'react';

const QUERY = '(min-width: 721px)'; // the same point where styles.css switches to the phone layout

const subscribe = (changed) => {
  const list = window.matchMedia(QUERY);
  list.addEventListener('change', changed);
  return () => list.removeEventListener('change', changed);
};

/** True on a tablet, laptop or desktop sized window. */
export const useWideScreen = () => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches);
