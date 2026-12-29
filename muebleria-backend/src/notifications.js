import { find, insert } from './db.js';

export async function notifyAdmins(session, notification) {
  const admins = await find('users', { role: 'admin', active: true }, { session });
  for (const admin of admins) {
    await insert('notifications', {
      user_id: admin.id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      href: notification.href,
      data: notification.data ?? {},
      read_at: null,
      created_at: new Date(),
    }, session);
  }
}
