import React, { useState, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  FlatList,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import apiClient from '../api/client';
import { getStoredNotifications, markAllNotificationsRead } from '../services/notificationService';

const formatTimeAgo = (isoDate) => {
  const date = new Date(isoDate);
  if (isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Az önce';
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} saat önce`;
  const days = Math.floor(hours / 24);
  return `${days} gün önce`;
};

const NotificationsScreen = ({ navigation }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiClient.get('/notifications');
      const serverItems = Array.isArray(response.data) ? response.data : [];
      setNotifications(serverItems);
      // Ekran açıldığında sunucudaki tüm bildirimleri okundu işaretle
      apiClient.put('/notifications/read-all').catch(() => {});
      markAllNotificationsRead().catch(() => {});
    } catch (error) {
      console.error('Load notifications error', error);
      // Sunucuya erişilemezse yerel bildirimlere düş
      const stored = await getStoredNotifications();
      setNotifications(stored);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadNotifications();
    }, [loadNotifications])
  );

  const handlePress = (item) => {
    const data = item?.data || {};
    if (data.tab) {
      navigation.navigate('AdminDashboard', { initialTab: data.tab });
    } else if (data.requestId) {
      navigation.navigate('RequestDetail', { requestId: data.requestId });
    }
  };

  const renderItem = ({ item }) => {
    const data = item?.data || {};
    const clickable = Boolean(data.requestId || data.tab);
    return (
      <TouchableOpacity
        style={[styles.notificationCard, !item.read && styles.unreadCard]}
        onPress={() => handlePress(item)}
        activeOpacity={clickable ? 0.8 : 1}
        disabled={!clickable}
      >
        <View style={styles.iconContainer}>
          <Text style={styles.typeIcon}>🔔</Text>
        </View>
        <View style={styles.textContainer}>
          <View style={styles.row}>
            <Text style={styles.notifTitle}>{item.title}</Text>
            <Text style={styles.timeText}>{formatTimeAgo(item.createdAt || item.receivedAt)}</Text>
          </View>
          <Text style={styles.messageText}>{item.body}</Text>
          {data.tab ? (
            <Text style={styles.detailHint}>Yönetim panelinde görüntülemek için dokunun →</Text>
          ) : data.requestId ? (
            <Text style={styles.detailHint}>Detayı görüntülemek için dokunun →</Text>
          ) : null}
        </View>
        {!item.read && <View style={styles.unreadDot} />}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>← Geri</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Bildirimler</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#38bdf8" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item, index) => String(item.id ?? index)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); loadNotifications(); }}
              tintColor="#38bdf8"
            />
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>Henüz bildiriminiz yok.</Text>
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 24,
  },
  backText: {
    color: '#38bdf8',
    fontSize: 16,
    marginRight: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  listContent: {
    padding: 24,
  },
  notificationCard: {
    flexDirection: 'row',
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  unreadCard: {
    borderColor: '#38bdf8',
    backgroundColor: '#1e293b',
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0f172a',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  typeIcon: {
    fontSize: 24,
  },
  textContainer: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  notifTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
    marginRight: 8,
  },
  timeText: {
    fontSize: 12,
    color: '#64748b',
  },
  messageText: {
    fontSize: 14,
    color: '#94a3b8',
    lineHeight: 20,
  },
  detailHint: {
    fontSize: 12,
    color: '#38bdf8',
    marginTop: 6,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#38bdf8',
    marginLeft: 8,
  },
  emptyText: {
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 40,
    fontSize: 16,
  },
});

export default NotificationsScreen;
