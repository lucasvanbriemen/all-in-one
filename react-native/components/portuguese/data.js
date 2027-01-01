import {useCallback, useEffect, useState} from 'react';

import {api} from '../api';
import {useAppContext} from '../../context/AppContext';

// Loads a Portuguese endpoint and loads it again whenever something changed it (see bump()).
export function usePortuguese(url) {
  const {get} = useAppContext();
  const version = get('portuguese.version') ?? 0;
  const [state, setState] = useState({data: null, error: null});

  const load = useCallback(() => {
    if (!url) return;
    api.getOrThrow(url)
      .then(data => setState({data, error: null}))
      .catch(() => setState(current => ({data: current.data, error: 'Couldn’t reach the server.'})));
  }, [url]);

  useEffect(load, [load, version]);
  return {...state, reload: load};
}

export function useBump() {
  const {set} = useAppContext();
  return useCallback(() => set('portuguese.version', current => (current ?? 0) + 1), [set]);
}

// Moves to another Portuguese tab, optionally opening a lesson or starting the tutor.
export function useGo() {
  const {set} = useAppContext();
  return useCallback((view, extra = {}) => {
    if (extra.unit !== undefined) set('portuguese.unit', extra.unit);
    if (extra.tutor) set('portuguese.tutor', {...extra.tutor, at: Date.now()});
    set('app.activeApp', 'portuguese');
    set('app.activeSidebarItem', view);
  }, [set]);
}

export const post = (url, body) => api.makeRequest('POST', url, body, {}, {throwOnError: true});
