import { useEffect, useState } from 'react';
import { authReady, currentUser, onUserChange } from '@/sieges/app/cloud/client';

/** The signed-in user or `null`. */
export function useAuth() {
  const [user, setUser] = useState(currentUser);
  useEffect(() => {
    const stop = onUserChange(() => setUser(currentUser()));
    // It may have changed between the render and now.
    void authReady().then(() => setUser(currentUser()));
    return stop;
  }, []);
  return user;
}
