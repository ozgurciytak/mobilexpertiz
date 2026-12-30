import React, { useState, useEffect, useCallback } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Alert, ActivityIndicator, Platform, Image } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';

const PaymentScreen = ({ navigation, route }) => {
  const { user } = useAuth();
  const requestId = route?.params?.requestId;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [request, setRequest] = useState(null);
  const [bankInfo, setBankInfo] = useState({ title: '', iban: '' });
  const [receiptImage, setReceiptImage] = useState(null);

  const fetchData = useCallback(async () => {
    if (!requestId) return;
    setLoading(true);
    try {
      const [requestRes, feesRes] = await Promise.all([
        apiClient.get(`/requests/${requestId}`),
        apiClient.get('/payments/fees')
      ]);
      setRequest(requestRes.data);
      setBankInfo({
        title: feesRes.data?.bank_title || 'Banka Unvanı Belirtilmemiş',
        iban: feesRes.data?.bank_iban || 'IBAN Belirtilmemiş'
      });
    } catch (error) {
      console.error('Fetch payment screen data error', error);
      Alert.alert('Hata', error.response?.data?.error || 'Talep bilgileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const pickReceipt = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('İzin Gerekli', 'Dekont yüklemek için galeri erişim izni vermeniz gerekmektedir.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled) {
      setReceiptImage(result.assets[0]);
    }
  };

  const uploadReceipt = async (img) => {
    if (!img) return null;
    const formData = new FormData();
    const fileType = img.uri.split('.').pop();
    formData.append('images', {
      uri: Platform.OS === 'ios' ? img.uri.replace('file://', '') : img.uri,
      name: `receipt_${Date.now()}.${fileType}`,
      type: `image/${fileType}`,
    });
    const response = await apiClient.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data.urls[0];
  };

  const handlePay = async () => {
    if (!receiptImage) {
      Alert.alert('Eksik Bilgi', 'Ödeme bildirimi için lütfen dekont görselini ekleyin.');
      return;
    }
    setSubmitting(true);
    try {
      const receiptUrl = await uploadReceipt(receiptImage);
      await apiClient.post('/payments/request', {
        requestId,
        receiptUrl,
        notes: 'Havale Bildirimi'
      });
      setReceiptImage(null);
      Alert.alert(
        'Ödeme Bildirimi Alındı',
        'Dekontunuz yönetici onayına gönderildi. Onaylandığında talebiniz seçtiğiniz ekspertiz firmasına iletilecek.',
        [{ text: 'Tamam', onPress: () => fetchData() }]
      );
    } catch (e) {
      console.error('Request payment error', e);
      Alert.alert('Hata', e.response?.data?.error || 'Ödeme bildirimi gönderilemedi. Lütfen tekrar deneyin.');
      fetchData();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color="#38bdf8" /></View>;
  }

  if (!request) {
    return (
      <View style={styles.center}>
        <Text style={{ color: '#94a3b8' }}>Talep bulunamadı.</Text>
        <TouchableOpacity style={{ marginTop: 16 }} onPress={() => navigation.goBack()}>
          <Text style={{ color: '#38bdf8', fontWeight: 'bold' }}>← Geri Dön</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isPaid = request.isPaid;
  const payments = request.payments || [];
  const latestPayment = payments[0];
  const pendingPayment = payments.find((p) => p.status === 'PENDING');
  const rejectedPayment = !pendingPayment && latestPayment?.status === 'REJECTED' ? latestPayment : null;
  const amount = request.price || 0;
  const firmName = request.selectedExpert?.companyName || request.selectedExpert?.name || 'Ekspertiz Firması';
  const isDetailed = request.requestType === 'DETAILED';

  return (
    <View style={styles.container}>
      <StatusBar hidden={true} />

      <View style={styles.stickyHeader}>
          <View style={styles.headerTopRow}>
              <View style={styles.profileSection}>
                  <View style={styles.avatarBox}>
                      <Image source={require('../../assets/logo.png')} style={styles.logoImage} resizeMode="contain" />
                  </View>
                  <View style={styles.welcomeBox}>
                      <Text style={styles.welcomeText}>Ödeme Adımı,</Text>
                      <Text style={styles.userName}>{user?.name}</Text>
                  </View>
              </View>
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                  <Text style={styles.backBtnText}>← Geri</Text>
              </TouchableOpacity>
          </View>
          <View style={styles.headerTitleRow}>
              <Text style={styles.headerTitle}>{isDetailed ? 'Detaylı Ekspertiz Ödemesi' : 'Ön Ekspertiz Ödemesi'}</Text>
          </View>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={styles.content}
        enableOnAndroid={true}
        extraScrollHeight={Platform.OS === 'ios' ? 80 : 120}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>{isDetailed ? 'DETAYLI EKSPERTİZ TALEBİ' : 'ÖN EKSPERTİZ TALEBİ'}</Text>
          <Text style={styles.summaryTitle}>{request.title}</Text>
          <Text style={styles.summaryMeta}>Firma: {firmName}</Text>
          {request.vehicleInfo ? <Text style={styles.summaryMeta}>Araç: {request.vehicleInfo}</Text> : null}
          <View style={styles.amountRow}>
            <Text style={styles.amountLabel}>Ödenecek Tutar</Text>
            <Text style={styles.amountValue}>{amount} ₺</Text>
          </View>
        </View>

        {isPaid ? (
          <View style={[styles.statusCard, { borderColor: '#22c55e' }]}>
            <Text style={styles.statusTitle}>✅ Ödemeniz Onaylandı</Text>
            <Text style={styles.statusText}>Talebiniz {firmName} firmasına iletildi. Rapor hazır olduğunda bildirim alacaksınız.</Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.replace('RequestDetail', { requestId })}>
              <Text style={styles.primaryBtnText}>Talep Detayına Git</Text>
            </TouchableOpacity>
          </View>
        ) : pendingPayment ? (
          <View style={[styles.statusCard, { borderColor: '#eab308' }]}>
            <Text style={[styles.statusTitle, { color: '#eab308' }]}>⏳ Dekontunuz Onay Bekliyor</Text>
            <Text style={styles.statusText}>
              Ödeme bildiriminiz yönetici onayına gönderildi. Onaylandığında talebiniz {firmName} firmasına iletilecek. Bu süreçte yeni bildirim göndermenize gerek yoktur.
            </Text>
            <TouchableOpacity style={styles.secondaryBtn} onPress={fetchData}>
              <Text style={styles.secondaryBtnText}>Durumu Yenile</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.linkBtn} onPress={() => navigation.replace('RequestDetail', { requestId })}>
              <Text style={styles.linkBtnText}>Talep Detayına Git</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {rejectedPayment && (
              <View style={[styles.statusCard, { borderColor: '#ef4444' }]}>
                <Text style={[styles.statusTitle, { color: '#ef4444' }]}>❌ Önceki Dekontunuz Reddedildi</Text>
                <Text style={styles.statusText}>
                  {rejectedPayment.notes ? `Not: ${rejectedPayment.notes}` : 'Lütfen ödeme dekontunuzu kontrol edip doğru görselle tekrar gönderin.'}
                </Text>
              </View>
            )}

            <Text style={styles.sectionTitle}>HAVALE / EFT BİLGİLERİ</Text>
            <View style={styles.bankBox}>
              <View style={styles.bankInfoField}>
                <Text style={styles.bankValTitle}>{bankInfo.title}</Text>
                <Text style={styles.bankValIban}>{bankInfo.iban}</Text>
              </View>
              <Text style={styles.transferHint}>
                Yukarıdaki hesaba {amount} ₺ havale/EFT yaptıktan sonra dekontunuzu ekleyip bildirim gönderiniz. Ödemeniz yönetici onayından sonra talebiniz {firmName} firmasına iletilir.
              </Text>
            </View>

            <View style={styles.receiptBox}>
              <Text style={styles.bankLabel}>Dekont Ekle</Text>
              {receiptImage ? (
                <View style={styles.receiptPreviewContainer}>
                  <Image source={{ uri: receiptImage.uri }} style={styles.receiptPreview} />
                  <TouchableOpacity style={styles.removeReceiptBtn} onPress={() => setReceiptImage(null)}>
                    <Text style={styles.removeReceiptText}>Kaldır ×</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity style={styles.uploadReceiptBtn} onPress={pickReceipt}>
                  <Text style={styles.uploadReceiptIcon}>📷</Text>
                  <Text style={styles.uploadReceiptText}>Dekont Fotoğrafı Seç / Yükle</Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity style={styles.payBtn} onPress={handlePay} disabled={submitting}>
              {submitting ? <ActivityIndicator color="#0f172a" /> : (
                <Text style={styles.payBtnText}>Havaleyi Yaptım, Bildir</Text>
              )}
            </TouchableOpacity>
          </>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0f172a' },
  stickyHeader: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 24,
    paddingVertical: 15,
    paddingTop: 45,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    zIndex: 10
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15
  },
  profileSection: { flexDirection: 'row', alignItems: 'center' },
  avatarBox: {
    width: 60,
    height: 60,
    borderRadius: 15,
    backgroundColor: '#1e293b',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#38bdf8',
    elevation: 8,
    overflow: 'hidden'
  },
  logoImage: { width: '85%', height: '85%' },
  welcomeBox: { marginLeft: 16 },
  welcomeText: { color: '#94a3b8', fontSize: 13 },
  userName: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  backBtn: { padding: 10 },
  backBtnText: { color: '#38bdf8', fontWeight: 'bold' },
  headerTitleRow: { marginTop: 5 },
  headerTitle: { fontSize: 22, color: '#38bdf8', fontWeight: 'bold' },
  content: { padding: 24, paddingBottom: 100 },
  summaryCard: {
    backgroundColor: '#1e293b',
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 20,
  },
  summaryLabel: { color: '#38bdf8', fontSize: 11, fontWeight: 'bold', letterSpacing: 1 },
  summaryTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginTop: 6 },
  summaryMeta: { color: '#94a3b8', fontSize: 13, marginTop: 4 },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  amountLabel: { color: '#94a3b8', fontSize: 13, fontWeight: 'bold' },
  amountValue: { color: '#38bdf8', fontSize: 24, fontWeight: 'bold' },
  statusCard: {
    backgroundColor: '#1e293b',
    padding: 20,
    borderRadius: 20,
    borderWidth: 2,
    marginBottom: 20,
  },
  statusTitle: { color: '#22c55e', fontSize: 17, fontWeight: 'bold', marginBottom: 8 },
  statusText: { color: '#cbd5e1', fontSize: 13, lineHeight: 19, marginBottom: 14 },
  primaryBtn: {
    backgroundColor: '#38bdf8',
    padding: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#0f172a', fontWeight: 'bold', fontSize: 15 },
  secondaryBtn: {
    backgroundColor: '#0f172a',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  secondaryBtnText: { color: '#38bdf8', fontWeight: 'bold', fontSize: 14 },
  linkBtn: { alignItems: 'center', marginTop: 12, padding: 6 },
  linkBtnText: { color: '#94a3b8', fontSize: 13, fontWeight: 'bold' },
  sectionTitle: { color: '#64748b', fontSize: 11, fontWeight: 'bold', marginBottom: 12, letterSpacing: 1.5 },
  bankBox: { backgroundColor: '#1e293b', padding: 25, borderRadius: 20, borderWidth: 1, borderColor: '#334155', marginBottom: 20 },
  bankLabel: { color: '#64748b', fontSize: 12, marginBottom: 15, textAlign: 'center', fontWeight: 'bold' },
  bankInfoField: { alignItems: 'center' },
  bankValTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold', textAlign: 'center' },
  bankValIban: { color: '#38bdf8', fontSize: 18, fontWeight: 'bold', marginTop: 10, textAlign: 'center' },
  transferHint: { color: '#94a3b8', fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 16 },
  receiptBox: {
    backgroundColor: '#1e293b',
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 30,
    alignItems: 'center',
  },
  uploadReceiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0f172a',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    width: '100%',
    justifyContent: 'center',
    gap: 10,
  },
  uploadReceiptIcon: { fontSize: 20 },
  uploadReceiptText: { color: '#38bdf8', fontWeight: 'bold', fontSize: 14 },
  receiptPreviewContainer: { alignItems: 'center', width: '100%' },
  receiptPreview: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#38bdf8',
    resizeMode: 'contain',
    backgroundColor: '#0f172a',
  },
  removeReceiptBtn: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 12,
  },
  removeReceiptText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  payBtn: {
    backgroundColor: '#38bdf8',
    padding: 20,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#38bdf8',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8
  },
  payBtnText: { color: '#0f172a', fontSize: 16, fontWeight: 'bold' },
});

export default PaymentScreen;
