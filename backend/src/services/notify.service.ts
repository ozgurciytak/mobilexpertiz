import { prisma } from '../lib/prisma';
import { sendPushNotification } from './pushNotification.service';

/**
 * Kullanıcıya kalıcı (veritabanı) bildirim kaydı oluşturur ve mümkünse
 * Expo push bildirimi gönderir. Push gönderimi bloklanmaz.
 */
export const notifyUser = async (
  userId: number | null | undefined,
  title: string,
  body: string,
  data: Record<string, any> = {}
): Promise<void> => {
  if (!userId) return;
  try {
    await prisma.notification.create({
      data: { userId, title, body, data }
    });
  } catch (error) {
    console.error('notifyUser DB error', error);
  }
  sendPushNotification({ toUserId: userId, title, body, data }).catch((err) =>
    console.error('Push notification error:', err)
  );
};

/** Sistemdeki tüm admin hesaplarına bildirim düşer. */
export const notifyAdmins = async (
  title: string,
  body: string,
  data: Record<string, any> = {}
): Promise<void> => {
  try {
    const admins = await prisma.user.findMany({
      where: { role: 'ADMIN', isBlocked: false },
      select: { id: true }
    });
    await Promise.all(admins.map((admin) => notifyUser(admin.id, title, body, data)));
  } catch (error) {
    console.error('notifyAdmins error', error);
  }
};
