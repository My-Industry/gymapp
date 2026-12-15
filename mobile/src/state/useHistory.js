import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { useMembers } from '@/state/members';

/** The monthly records, read again when this screen is opened after something changed. */
export function useHistory() {
  const { history, loadHistory } = useMembers();
  useFocusEffect(useCallback(() => {
    if (history.stale) loadHistory();
  }, [history.stale, loadHistory]));
  return { ...history, reload: loadHistory };
}
