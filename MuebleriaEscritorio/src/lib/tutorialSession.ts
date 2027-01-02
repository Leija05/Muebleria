import { useEffect, useState } from 'react';
import { useAuth } from '@lib/auth';

export interface TutorialSession {
  id: string;
  customer_id: number;
  customer_name: string;
  supplier_id?: number | null;
  supplier_name?: string | null;
  product_id: number | null;
  product_name: string | null;
  expires_at: string;
}

const EVENT_NAME = 'nova:tutorial-session-changed';
const keyFor = (userId: number | string) => `muebleria:tutorial-session:${userId}`;

export function getTutorialSession(userId: number | string | undefined): TutorialSession | null {
  if (!userId) return null;
  try {
    const raw = sessionStorage.getItem(keyFor(userId));
    if (!raw) return null;
    const session = JSON.parse(raw) as TutorialSession;
    return session?.id && Number.isFinite(Number(session.customer_id)) ? session : null;
  } catch {
    return null;
  }
}

export function storeTutorialSession(userId: number | string, session: TutorialSession): void {
  sessionStorage.setItem(keyFor(userId), JSON.stringify(session));
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function clearTutorialSession(userId: number | string | undefined): void {
  if (!userId) return;
  sessionStorage.removeItem(keyFor(userId));
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function useTutorialSession(): TutorialSession | null {
  const { user } = useAuth();
  const [session, setSession] = useState<TutorialSession | null>(() => getTutorialSession(user?.id));

  useEffect(() => {
    const sync = () => setSession(getTutorialSession(user?.id));
    sync();
    window.addEventListener(EVENT_NAME, sync);
    return () => window.removeEventListener(EVENT_NAME, sync);
  }, [user?.id]);

  return session;
}
