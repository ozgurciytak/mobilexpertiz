import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Alert,
  Linking,
  Image,
  ActivityIndicator,
  SafeAreaView,
  Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WebView } from 'react-native-webview';
import apiClient from '../api/client';

const getStatusColor = (status) => {
  if (status === 'Orijinal') return '#22c55e';
  if (status === 'Değişen') return '#ef4444';
  if (status === 'Boyalı' || status === 'Lokal Boyalı') return '#f59e0b';
  return '#94a3b8';
};

const ReportViewScreen = ({ route, navigation }) => {
  const { requestId, isVerification } = route.params;
  const [pdfUrl, setPdfUrl] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [activeTab, setActiveTab] = useState('summary'); // 'summary' | 'pdf'

  useEffect(() => {
    loadReport();
  }, [requestId]);

  const loadReport = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await AsyncStorage.getItem('userToken');
      if (token) {
        const timestamp = new Date().getTime();
        const url = `${apiClient.defaults.baseURL}/reports/request/${requestId}/pdf?token=${token}&t=${timestamp}`;
        setPdfUrl(url);
      }

      const response = await apiClient.get(`/reports/request/${requestId}`);
      setReport(response.data);
    } catch (error) {
      console.error('Fetch report error', error);
      const status = error.response?.status;
      if (status === 403) {
        setErrorMsg('Bu raporu görüntüleme yetkiniz yok.');
      } else if (status === 404) {
        setErrorMsg('Bu talep için henüz bir rapor oluşturulmamış.');
      } else {
        setErrorMsg('Rapor yüklenirken bir hata oluştu.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOpenPDF = () => {
    if (!pdfUrl) {
      Alert.alert('Hata', 'PDF bağlantısı hazırlanamadı.');
      return;
    }
    Linking.openURL(pdfUrl).catch(() => {
      Alert.alert('Hata', 'PDF açılamadı. Lütfen tekrar deneyin.');
    });
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#38bdf8" />
        <Text style={styles.loadingText}>Rapor yükleniyor...</Text>
      </View>
    );
  }

  const parsedParts = (() => {
    if (!report?.vehicleParts) return [];
    try {
      const raw = typeof report.vehicleParts === 'string'
        ? JSON.parse(report.vehicleParts)
        : report.vehicleParts;
      return Object.entries(raw).filter(([_, val]) => {
        const status = typeof val === 'object' && val !== null ? val.status : val;
        return status !== null && status !== undefined;
      });
    } catch {
      return [];
    }
  })();

  const attachments = report?.documentUrls
    ? String(report.documentUrls).split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  const apiOrigin = (apiClient.defaults.baseURL || '').replace(/\/api\/?$/, '');
  const resolveUrl = (url) => {
    if (!url) return null;
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${apiOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const webViewUri = pdfUrl
    ? Platform.OS === 'android'
      ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(pdfUrl)}`
      : pdfUrl
    : null;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>← Geri</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isVerification ? 'Rapor Doğrulama' : 'Rapor Önizleme'}
        </Text>
      </View>

      {errorMsg ? (
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={loadReport}>
            <Text style={styles.retryButtonText}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.tabBar}>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'summary' && styles.tabActive]}
              onPress={() => setActiveTab('summary')}
            >
              <Text style={[styles.tabText, activeTab === 'summary' && styles.tabTextActive]}>
                📋 Rapor Özeti
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, activeTab === 'pdf' && styles.tabActive]}
              onPress={() => setActiveTab('pdf')}
            >
              <Text style={[styles.tabText, activeTab === 'pdf' && styles.tabTextActive]}>
                📄 PDF Önizleme
              </Text>
            </TouchableOpacity>
          </View>

          {activeTab === 'summary' ? (
            <ScrollView contentContainerStyle={styles.scrollContent}>
              {isVerification && (
                <View style={styles.verifiedBadge}>
                  <Text style={styles.verifiedText}>✅ Doğrulanmış Dijital Ekspertiz Raporu</Text>
                </View>
              )}

              <View style={styles.card}>
                <Text style={styles.cardTitle}>{report?.request?.title || 'Ekspertiz Raporu'}</Text>
                <Text style={styles.metaText}>
                  📅 Tarih: {report?.createdAt ? new Date(report.createdAt).toLocaleDateString('tr-TR') : '-'}
                </Text>
                {report?.request?.plate && (
                  <Text style={styles.metaText}>🚗 Plaka: {report.request.plate}</Text>
                )}
                {report?.request?.chassisNumber && (
                  <Text style={styles.metaText}>🔖 Şase No: {report.request.chassisNumber}</Text>
                )}
                <Text style={styles.metaText}>
                  👨‍🔧 Uzman: {report?.expert?.name || 'Bilinmiyor'}
                  {report?.expert?.companyName ? ` (${report.expert.companyName})` : ''}
                </Text>
                {report?.expert?.phone && (
                  <Text style={styles.metaText}>📞 Tel: {report.expert.phone}</Text>
                )}
              </View>

              {report?.request?.isRedirected && (
                <View style={[styles.card, { borderColor: '#8b5cf6' }]}>
                  <Text style={[styles.sectionTitle, { color: '#c4b5fd' }]}>➡️ Yönlendirme Bilgisi</Text>
                  <Text style={styles.bodyText}>Yönlendirilen Yer: {report.request.redirectedTo}</Text>
                  {report.request.redirectReason ? (
                    <Text style={styles.metaText}>Neden: {report.request.redirectReason}</Text>
                  ) : null}
                </View>
              )}

              <View style={styles.card}>
                <Text style={styles.sectionTitle}>Ekspertiz Değerlendirmesi</Text>
                <Text style={styles.bodyText}>{report?.content || 'Değerlendirme girilmedi.'}</Text>
              </View>

              {parsedParts.length > 0 && (
                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>Parça Durumları ({parsedParts.length})</Text>
                  {parsedParts.map(([part, val]) => {
                    const status = typeof val === 'object' && val !== null ? val.status : val;
                    const notes = typeof val === 'object' && val !== null ? val.notes : '';
                    const imageUrl = typeof val === 'object' && val !== null ? resolveUrl(val.imageUrl) : null;
                    return (
                      <View key={part} style={styles.partItem}>
                        <View style={styles.partHeader}>
                          <Text style={styles.partName}>{part}</Text>
                          <Text style={[styles.partStatus, { color: getStatusColor(status) }]}>
                            {status}
                          </Text>
                        </View>
                        {notes ? <Text style={styles.partNotes}>{notes}</Text> : null}
                        {imageUrl ? (
                          <Image source={{ uri: imageUrl }} style={styles.partImage} resizeMode="cover" />
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}

              {attachments.length > 0 && (
                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>Genel Görseller / Ek Belgeler</Text>
                  {attachments.map((rawUrl, idx) => {
                    const url = resolveUrl(rawUrl);
                    const isImg = /\.(jpe?g|png|webp)(\?.*)?$/i.test(rawUrl) || rawUrl.includes('res.cloudinary.com');
                    return isImg ? (
                      <Image key={idx} source={{ uri: url }} style={styles.attachmentImage} resizeMode="cover" />
                    ) : (
                      <TouchableOpacity key={idx} onPress={() => Linking.openURL(url)}>
                        <Text style={styles.linkText}>🔗 {rawUrl}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              <View style={{ height: 90 }} />
            </ScrollView>
          ) : (
            <View style={styles.webViewContainer}>
              {webViewUri ? (
                Platform.OS === 'web' ? (
                  <iframe
                    src={pdfUrl}
                    style={{ width: '100%', height: '100%', border: 'none' }}
                    title="PDF Report"
                  />
                ) : (
                  <WebView
                    source={{ uri: webViewUri }}
                    style={styles.webView}
                    originWhitelist={['*']}
                    scalesPageToFit={true}
                    mixedContentMode="always"
                    startInLoadingState={true}
                    javaScriptEnabled={true}
                    domStorageEnabled={true}
                    renderLoading={() => (
                      <ActivityIndicator color="#38bdf8" style={styles.loader} />
                    )}
                    onError={() => {
                      Alert.alert(
                        'Önizleme Hatası',
                        'PDF uygulama içinde görüntülenemedi. "PDF İndir" butonuna basarak açabilirsiniz.'
                      );
                    }}
                  />
                )
              ) : (
                <Text style={styles.errorText}>PDF bağlantısı oluşturulamadı.</Text>
              )}
            </View>
          )}

          {pdfUrl && (
            <TouchableOpacity style={styles.downloadFloatingButton} onPress={handleOpenPDF}>
              <Text style={styles.downloadFloatingText}>⬇️ PDF İndir / Aç</Text>
            </TouchableOpacity>
          )}
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    padding: 24,
  },
  loadingText: { color: '#94a3b8', marginTop: 12, fontSize: 15 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    backgroundColor: '#1e293b',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  backButton: { marginRight: 16 },
  backText: { color: '#38bdf8', fontSize: 16, fontWeight: '600' },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: '#fff' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#1e293b',
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 10,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  tabActive: {
    backgroundColor: '#0284c7',
    borderColor: '#38bdf8',
  },
  tabText: { color: '#94a3b8', fontWeight: '600', fontSize: 14 },
  tabTextActive: { color: '#fff' },
  scrollContent: { padding: 16 },
  verifiedBadge: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderWidth: 1,
    borderColor: '#22c55e',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  verifiedText: { color: '#4ade80', fontWeight: 'bold', textAlign: 'center' },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardTitle: { color: '#fff', fontSize: 19, fontWeight: 'bold', marginBottom: 10 },
  sectionTitle: {
    color: '#38bdf8',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  metaText: { color: '#cbd5e1', fontSize: 14, marginBottom: 4 },
  bodyText: { color: '#f1f5f9', fontSize: 15, lineHeight: 22 },
  partItem: {
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingTop: 12,
    marginTop: 10,
  },
  partHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  partName: { color: '#fff', fontSize: 15, fontWeight: '600' },
  partStatus: { fontSize: 14, fontWeight: 'bold' },
  partNotes: { color: '#94a3b8', fontSize: 13, marginTop: 4 },
  partImage: { width: '100%', height: 180, borderRadius: 10, marginTop: 8 },
  attachmentImage: { width: '100%', height: 200, borderRadius: 10, marginBottom: 10 },
  linkText: { color: '#38bdf8', fontSize: 14, marginBottom: 8 },
  webViewContainer: { flex: 1 },
  webView: { flex: 1, backgroundColor: '#0f172a' },
  loader: { position: 'absolute', top: '50%', left: '50%', marginLeft: -10 },
  errorText: { color: '#ef4444', textAlign: 'center', fontSize: 16, marginBottom: 16 },
  retryButton: {
    backgroundColor: '#38bdf8',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  retryButtonText: { color: '#0f172a', fontWeight: 'bold' },
  downloadFloatingButton: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    backgroundColor: '#22c55e',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 8,
  },
  downloadFloatingText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
});

export default ReportViewScreen;
