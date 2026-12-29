export interface TutorialSession {
  id: string;
  customer_id: number;
  customer_name: string;
  product_id: number | null;
  product_name: string | null;
  expires_at: string;
}

const keyFor = (userId: number) => `muebleria:tutorial-session:${userId}`;

export function getTutorialSession(userId: number | undefined): TutorialSession | null {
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

export function storeTutorialSession(userId: number, session: TutorialSession): void {
  sessionStorage.setItem(keyFor(userId), JSON.stringify(session));
}

export function clearTutorialSession(userId: number | undefined): void {
  if (!userId) return;
  sessionStorage.removeItem(keyFor(userId));
}
