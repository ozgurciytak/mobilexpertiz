import https from 'https';
import { prisma } from '../lib/prisma';

export interface PushNotificationPayload {
  toUserId: number;
  title: string;
  body: string;
  data?: Record<string, any>;
}

/**
 * Expo Push Notification API üzerinden anlık bildirim gönderir.
 * Token veritabanındaki User.pushToken alanından okunur.
 */
export const sendPushNotification = async ({
  toUserId,
  title,
  body,
  data = {}
}: PushNotificationPayload): Promise<boolean> => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: toUserId },
      select: { pushToken: true, isBlocked: true }
    });
    const pushToken = user?.pushToken;

    if (!pushToken || user?.isBlocked) {
      console.log(`ℹ️ [PUSH NOTIFICATION] Kullanıcı #${toUserId} için aktif push token bulunamadı (çevrimdışı/kayıtsız).`);
      return false;
    }

    // Geçerli bir Expo Push Token mı?
    if (!pushToken.startsWith('ExponentPushToken[') && !pushToken.startsWith('ExpoPushToken[')) {
      console.warn(`⚠️ [PUSH NOTIFICATION] Geçersiz token formatı: ${pushToken}`);
      return false;
    }

    const payload = JSON.stringify({
      to: pushToken,
      sound: 'default',
      title,
      body,
      data,
      priority: 'high'
    });

    return await new Promise<boolean>((resolve) => {
      const options = {
        hostname: 'exp.host',
        path: '/--/api/v2/push/send',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          'Accept': 'application/json',
          'Accept-Encoding': 'gzip, deflate'
        }
      };

      const req = https.request(options, (res) => {
        let responseBody = '';
        res.on('data', (chunk) => {
          responseBody += chunk;
        });
        res.on('end', () => {
          if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
            console.error(`❌ [PUSH NOTIFICATION HATASI] HTTP ${res.statusCode}: ${responseBody}`);
            resolve(false);
            return;
          }
          try {
            const parsed = JSON.parse(responseBody);
            const ticket = Array.isArray(parsed?.data) ? parsed.data[0] : parsed?.data;
            if (ticket?.status === 'ok') {
              console.log(`✅ [PUSH NOTIFICATION GÖNDERİLDİ] #${toUserId} -> "${title}"`);
              resolve(true);
              return;
            }
            console.error(`❌ [PUSH NOTIFICATION HATASI] #${toUserId}:`, ticket?.message || responseBody);
            if (ticket?.details?.error === 'DeviceNotRegistered') {
              prisma.user.update({
                where: { id: toUserId },
                data: { pushToken: null }
              }).catch(() => undefined);
            }
            resolve(false);
          } catch (parseError) {
            console.error(`❌ [PUSH NOTIFICATION] Yanıt ayrıştırılamadı: ${responseBody}`);
            resolve(false);
          }
        });
      });

      req.setTimeout(10000, () => {
        req.destroy(new Error('Push notification request timeout'));
      });

      req.on('error', (err) => {
        console.error('❌ [PUSH NOTIFICATION HATASI]', err.message);
        resolve(false);
      });

      req.write(payload);
      req.end();
    });
  } catch (error: any) {
    console.error('❌ [PUSH NOTIFICATION HATASI]', error?.message || error);
    return false;
  }
};
