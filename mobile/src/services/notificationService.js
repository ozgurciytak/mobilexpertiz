import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import apiClient from '../api/client';
import { navigate } from '../navigation/navigationService';

const STORAGE_KEY = 'appNotifications';
const MAX_NOTIFICATIONS = 50;

let NotificationsModule = undefined;
const getNotifications = () => {
  if (NotificationsModule !== undefined) return NotificationsModule;
  try {
    NotificationsModule = require('expo-notifications');
  } catch (e) {
    // expo-notifications yüklü değilse uygulamayı kilitlemeden devam et
    NotificationsModule = null;
  }
  return NotificationsModule;
};

// Uygulama ön plandayken de bildirimlerin görünmesini sağla
const Notifications = getNotifications();
if (Notifications?.setNotificationHandler) {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch (e) {
    console.log('Notification handler setup skipped:', e?.message);
  }
}

export const getStoredNotifications = async () => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
};

const persistNotification = async (notification) => {
  try {
    const content = notification?.request?.content || {};
    const id = notification?.request?.identifier || `${Date.now()}`;
    const existing = await getStoredNotifications();
    if (existing.some((item) => item.id === id)) {
      return existing.find((item) => item.id === id);
    }
    const item = {
      id,
      title: content.title || 'Bildirim',
      body: content.body || '',
      data: content.data || {},
      receivedAt: notification?.date ? new Date(notification.date).toISOString() : new Date().toISOString(),
      read: false,
    };
    const next = [item, ...existing].slice(0, MAX_NOTIFICATIONS);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return item;
  } catch (e) {
    return null;
  }
};

export const markAllNotificationsRead = async () => {
  try {
    const existing = await getStoredNotifications();
    const next = existing.map((item) => ({ ...item, read: true }));
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch (e) {
    return [];
  }
};

/**
 * Cihazın Expo Push Token'ını alıp sunucuya kaydeder.
 */
export const registerForPushNotificationsAsync = async () => {
  try {
    if (!Notifications?.getPermissionsAsync) {
      return;
    }

    // Fiziksel cihaz kontrolü (emülatörde push token alınamaz)
    try {
      const Device = require('expo-device');
      if (Device && Device.isDevice === false) {
        console.log('Push bildirimleri yalnızca fiziksel cihazlarda desteklenir.');
        return;
      }
    } catch (e) {
      // expo-device yüklü değilse devam et
    }

    if (Notifications.setNotificationChannelAsync) {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance?.MAX ?? 5,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#38bdf8',
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Bildirim izni verilmedi.');
      return;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ||
      Constants?.easConfig?.projectId;

    const tokenData = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    if (tokenData && tokenData.data) {
      await apiClient.post('/users/push-token', { token: tokenData.data });
      console.log('Push token sunucuya iletildi:', tokenData.data);
    }
  } catch (error) {
    console.log('Push notification notice:', error?.message);
  }
};

/**
 * Bildirim dinleyicilerini kurar: gelen bildirimler yerel olarak saklanır,
 * bildirime tıklanınca ilgili talep detayına gidilir.
 */
export const setupNotificationListeners = () => {
  if (!Notifications?.addNotificationReceivedListener) {
    return () => {};
  }

  const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
    persistNotification(notification).catch(() => {});
  });

  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    const notification = response?.notification;
    persistNotification(notification).catch(() => {});
    const data = notification?.request?.content?.data || {};
    if (data.tab) {
      navigate('AdminDashboard', { initialTab: data.tab });
    } else if (data.requestId) {
      navigate('RequestDetail', { requestId: data.requestId });
    }
  });

  return () => {
    try {
      receivedSub?.remove?.();
      responseSub?.remove?.();
    } catch (e) {
      // ignore cleanup errors
    }
  };
};
