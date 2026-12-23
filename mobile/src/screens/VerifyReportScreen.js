import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
} from 'react-native';
import apiClient from '../api/client';

const getStatusLabel = (status) => {
  switch (status) {
    case 'PENDING': return 'Bekliyor';
    case 'QUOTED': return 'Teklif Verildi';
    case 'ACCEPTED': return 'Onaylandı / İşlemde';
    case 'ASSIGNED': return 'Atandı';
    case 'COMPLETED': return 'Tamamlandı';
    case 'CANCELLED': return 'İptal Edildi';
    case 'REDIRECTED': return 'Yönlendirildi';
    default: return status || '-';
  }
};

const VerifyReportScreen = ({ route, navigation }) => {
  const { requestId } = route.params;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);

  const verify = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await apiClient.get(`/verify-report/${requestId}`);
      setData(response.data);
    } catch (error) {
      const status = error.response?.status;
      if (status === 404) {
        setErrorMsg('Bu numaraya ait bir ekspertiz raporu sistemde kayıtlı değildir.');
      } else if (status === 400) {
        setErrorMsg('QR kod geçerli bir rapor numarası içermiyor.');
      } else {
        setErrorMsg('Doğrulama sırasında bir hata oluştu. Lütfen tekrar deneyin.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    verify();
  }, [requestId]);

  const renderRow = (label, value) => (
    <View style={styles.row} key={label}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value || '-'}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>← Geri</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Rapor Doğrulama</Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#38bdf8" />
          <Text style={styles.loadingText}>Rapor doğrulanıyor...</Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.center}>
          <View style={styles.errorBadge}>
            <Text style={styles.errorBadgeText}>DOĞRULANAMADI</Text>
          </View>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={verify}>
            <Text style={styles.retryButtonText}>Tekrar Dene</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.successBadge}>
            <Text style={styles.successBadgeText}>✓ DOĞRULANDI</Text>
          </View>
          <Text style={styles.cardTitle}>Bu rapor Mobil Expertiz sisteminde doğrulanmıştır</Text>

          <View style={styles.card}>
            {renderRow('Rapor No', `#${data.reportId}`)}
            {renderRow('Talep', data.request?.title)}
            {renderRow('Araç', data.request?.vehicleInfo)}
            {renderRow('Plaka', data.request?.plate)}
            {renderRow('Şasi No', data.request?.chassisNumber)}
            {renderRow('Eksper', data.expert?.companyName || data.expert?.name)}
            {renderRow('Rapor Tarihi', data.createdAt ? new Date(data.createdAt).toLocaleString('tr-TR') : '-')}
            {data.request?.isRedirected && data.request?.redirectedTo
              ? renderRow('Yönlendirme', data.request.redirectedTo)
              : null}
            {renderRow('Durum', getStatusLabel(data.request?.status))}
          </View>

          <Text style={styles.sectionTitle}>Uzman Görüşü</Text>
          <View style={styles.contentBox}>
            <Text style={styles.contentText}>{data.content || '-'}</Text>
          </View>

          <Text style={styles.footNote}>
            Bu ekran yalnızca raporun geçerliliğini doğrular; müşteriye ait kişisel bilgiler paylaşılmaz.
          </Text>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 24,
  },
  backButton: { marginRight: 16 },
  backText: { color: '#38bdf8', fontSize: 16 },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: '#fff' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  loadingText: { color: '#94a3b8', marginTop: 12 },
  content: { padding: 24, paddingBottom: 60 },
  successBadge: {
    alignSelf: 'center',
    backgroundColor: '#065f46',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 16,
  },
  successBadgeText: { color: '#a7f3d0', fontWeight: 'bold', fontSize: 13 },
  errorBadge: {
    backgroundColor: '#7f1d1d',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    marginBottom: 16,
  },
  errorBadgeText: { color: '#fecaca', fontWeight: 'bold', fontSize: 13 },
  errorText: { color: '#e2e8f0', fontSize: 15, textAlign: 'center', lineHeight: 22 },
  cardTitle: { color: '#fff', fontSize: 17, fontWeight: 'bold', textAlign: 'center', marginBottom: 20 },
  card: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  rowLabel: { color: '#94a3b8', fontSize: 13 },
  rowValue: { color: '#fff', fontSize: 13, fontWeight: 'bold', textAlign: 'right', flex: 1 },
  sectionTitle: { color: '#94a3b8', fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 10 },
  contentBox: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  contentText: { color: '#e2e8f0', fontSize: 14, lineHeight: 22 },
  footNote: { color: '#64748b', fontSize: 12, textAlign: 'center', marginTop: 20, lineHeight: 18 },
  retryButton: {
    marginTop: 20,
    backgroundColor: '#38bdf8',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  retryButtonText: { color: '#0f172a', fontWeight: 'bold' },
});

export default VerifyReportScreen;
