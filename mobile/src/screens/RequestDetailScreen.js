import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  TextInput, 
  TouchableOpacity, 
  SafeAreaView, 
  ActivityIndicator,
  Alert,
  Platform,
  Linking
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { useAuth } from '../context/AuthContext';
import apiClient, { getFileToken } from '../api/client';

const getStars = (rating) => {
  const value = Math.min(5, Math.max(0, Math.round(Number(rating) || 0)));
  return '★'.repeat(value) + '☆'.repeat(5 - value);
};

const renderFirmRating = (expert) => {
  const count = Number(expert?.ratingCount) || 0;
  const avg = expert?.ratingAvg;
  if (!count || avg === null || avg === undefined) return null;
  return (
    <Text style={styles.firmRatingText}>
      <Text style={styles.firmRatingStars}>{getStars(avg)}</Text> {Number(avg).toFixed(1)} ({count} değerlendirme)
    </Text>
  );
};

const RequestDetailScreen = ({ route, navigation }) => {  const { requestId } = route.params;
  const { user } = useAuth(); // Auth context eklendi
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [price, setPrice] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchRequestDetail();
    const unsubscribe = navigation.addListener('focus', () => {
      fetchRequestDetail();
    });
    return unsubscribe;
  }, [navigation]);

  const handleDownloadPDF = async () => {
    try {
      const token = await getFileToken();
      const url = `${apiClient.defaults.baseURL}/requests/${requestId}/pdf?token=${token}`;
      Linking.openURL(url).catch(err => {
        Alert.alert('Hata', 'PDF indirilemedi.');
      });
    } catch (error) {
      Alert.alert('Hata', 'Yetkilendirme hatası.');
    }
  };

  const handleCancelRequest = () => {
    Alert.alert(
      'Talebi İptal Et',
      'Bu ekspertiz talebini iptal etmek istediğinize emin misiniz? Verilen teklifler reddedilecektir.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Evet, İptal Et',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.put(`/requests/${requestId}/cancel`);
              Alert.alert('Başarılı', 'Talebiniz iptal edildi.', [
                { text: 'Tamam', onPress: () => navigation.goBack() }
              ]);
            } catch (error) {
              Alert.alert('Hata', error.response?.data?.error || 'Talep iptal edilemedi.');
            }
          }
        }
      ]
    );
  };

  const fetchRequestDetail = async () => {
    try {
      const response = await apiClient.get(`/requests/${requestId}`);
      setRequest(response.data);
    } catch (error) {
      console.error('Fetch detail error', error);
      Alert.alert('Hata', 'Talep detayları alınamadı.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const handleSendQuote = async () => {
    if (!price) {
      Alert.alert('Hata', 'Lütfen teklif fiyatınızı girin.');
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post('/quotes', {
        requestId,
        price: parseFloat(price),
        message
      });
      Alert.alert('Başarılı', 'Teklifiniz başarıyla gönderildi.', [
        { text: 'Tamam', onPress: () => navigation.goBack() }
      ]);
    } catch (error) {
      console.error('Quote error', error);
      Alert.alert('Hata', error.response?.data?.error || 'Teklif gönderilirken bir hata oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptQuote = async (quoteId) => {
    Alert.alert(
      'Teklifi Kabul Et',
      'Bu uzman ile eşleşmeyi onaylıyor musunuz?',
      [
        { text: 'İptal', style: 'cancel' },
        { 
          text: 'Onayla', 
          onPress: async () => {
            try {
              await apiClient.put(`/quotes/${quoteId}/accept`);
              Alert.alert('Başarılı', 'Teklif kabul edildi. Uzman ile iletişime geçebilirsiniz.', [
                { text: 'Tamam', onPress: () => fetchRequestDetail() }
              ]);
            } catch (error) {
              Alert.alert('Hata', error.response?.data?.error || 'Teklif kabul edilirken bir hata oluştu.');
            }
          }
        }
      ]
    );
  };

  const openWhatsApp = (phone) => {
    const formattedPhone = phone.replace(/[^0-9]/g, '');
    const url = `whatsapp://send?phone=${formattedPhone}&text=Merhaba, Mobil Expertiz uygulaması üzerinden ekspertiz talebim için yazıyorum.`;
    
    Linking.canOpenURL(url).then(supported => {
      if (supported) {
        Linking.openURL(url);
      } else {
        Alert.alert('Hata', 'WhatsApp cihazınızda yüklü değil.');
      }
    });
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#38bdf8" />
      </View>
    );
  }

  const isOwner = user?.id === request?.userId;

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAwareScrollView 
        contentContainerStyle={styles.scrollContent}
        enableOnAndroid={true}
        extraScrollHeight={Platform.OS === 'ios' ? 80 : 120}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Text style={styles.backText}>← Geri</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Talep Detayı</Text>
          </View>

          <View style={styles.detailCard}>
            <Text style={styles.title}>{request.title}</Text>
            <View style={styles.infoRow}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{request.location}</Text>
              </View>
              <Text style={styles.dateText}>{new Date(request.createdAt).toLocaleDateString('tr-TR')}</Text>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Araç Bilgisi</Text>
              <Text style={styles.sectionContent}>{request.vehicleInfo || 'Belirtilmedi'}</Text>
            </View>

            {request.vehicleUrl ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>İlan Linki</Text>
                <TouchableOpacity onPress={() => Linking.openURL(request.vehicleUrl).catch(() => Alert.alert('Hata', 'Link açılamadı.'))}>
                  <Text style={styles.vehicleUrlText} numberOfLines={2}>{request.vehicleUrl}</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Talep Türü</Text>
              <Text style={styles.sectionContent}>{request.requestType === 'DETAILED' ? 'Detaylı Ekspertiz' : 'Ön Ekspertiz'}</Text>
            </View>

            {(request.district || request.appointmentDate || request.inspector) ? (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Randevu & Yetkili Bilgileri</Text>
                {request.district ? (
                  <Text style={styles.sectionContent}>📍 Bölge: {request.city || 'İstanbul'} / {request.district}</Text>
                ) : null}
                {request.appointmentDate ? (
                  <Text style={styles.sectionContent}>
                    📅 Randevu: {request.appointmentDate.split('-').reverse().join('.')}{request.appointmentSlot ? ` • ⏰ ${request.appointmentSlot}` : ''}
                  </Text>
                ) : null}
                <Text style={styles.sectionContent}>
                  👨‍🔧 Ön Ekspertiz Yetkilisi: {request.inspector?.name || 'Burhan Fidan'}
                </Text>
              </View>
            ) : null}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Açıklama</Text>
              <Text style={styles.sectionContent}>{request.description}</Text>
            </View>

            {user?.role === 'ADMIN' && (
              <View style={styles.adminSection}>
                <Text style={styles.sectionTitle}>Yönetici Bilgi Paneli</Text>
                
                <View style={styles.adminInfoBox}>
                  <Text style={styles.adminInfoLabel}>Müşteri Bilgileri:</Text>
                  <Text style={styles.adminInfoText}>{request.user?.name || 'Bilinmiyor'}</Text>
                  <Text style={styles.adminInfoSubText}>📞 {request.user?.phone || 'Telefon yok'}</Text>
                  <Text style={styles.adminInfoSubText}>✉️ {request.user?.email || 'Email yok'}</Text>
                  <Text style={styles.adminInfoSubText}>🆔 TC: {request.user?.tcNo || 'Belirtilmedi'}</Text>
                </View>

                {request.selectedExpert ? (
                  <View style={styles.adminInfoBox}>
                    <Text style={styles.adminInfoLabel}>Atanan Uzman:</Text>
                    <Text style={styles.adminInfoText}>{request.selectedExpert.name}</Text>
                    <Text style={styles.adminInfoSubText}>📞 {request.selectedExpert.phone || 'Telefon yok'}</Text>
                    <Text style={styles.adminInfoSubText}>✉️ {request.selectedExpert.email || 'Email yok'}</Text>
                    <Text style={styles.adminInfoSubText}>🆔 TC: {request.selectedExpert.tcNo || 'Belirtilmedi'}</Text>
                  </View>
                ) : (
                  <View style={styles.adminInfoBox}>
                    <Text style={styles.adminInfoLabel}>Uzman:</Text>
                    <Text style={styles.adminInfoStatus}>Henüz bir uzman atanmadı.</Text>
                  </View>
                )}

                <TouchableOpacity 
                  style={styles.smallPdfButton}
                  onPress={handleDownloadPDF}
                >
                  <Text style={styles.smallPdfButtonText}>📄 Detayları PDF Olarak İndir</Text>
                </TouchableOpacity>
              </View>
            )}

            {user?.role === 'EXPERT' && request.selectedExpertId === user?.id && (
              <TouchableOpacity 
                style={styles.smallPdfButton}
                onPress={handleDownloadPDF}
              >
                <Text style={styles.smallPdfButtonText}>📄 Detayları PDF Olarak İndir</Text>
              </TouchableOpacity>
            )}
          </View>

          {request.isRedirected && (
            <View style={[styles.detailCard, { borderLeftWidth: 5, borderLeftColor: '#8b5cf6' }]}>
              <Text style={styles.sectionTitle}>➡️ Yönlendirme Bilgisi</Text>
              <Text style={styles.sectionContent}><Text style={{ fontWeight: 'bold' }}>Yönlendirilen Yer:</Text> {request.redirectedTo}</Text>
              {request.partnerBranch ? (
                <>
                  <Text style={[styles.sectionContent, { marginTop: 4 }]}><Text style={{ fontWeight: 'bold' }}>Şube Adresi:</Text> {request.partnerBranch.address}</Text>
                  {request.partnerBranch.phone ? (
                    <Text style={[styles.sectionContent, { marginTop: 4 }]}><Text style={{ fontWeight: 'bold' }}>Telefon:</Text> {request.partnerBranch.phone}</Text>
                  ) : null}
                </>
              ) : null}
              {request.redirectReason ? (
                <Text style={[styles.sectionContent, { marginTop: 6 }]}><Text style={{ fontWeight: 'bold' }}>Neden:</Text> {request.redirectReason}</Text>
              ) : null}
            </View>
          )}

          {isOwner && request.selectedExpertId && !request.isPaid && request.status !== 'CANCELLED' && (
            <View style={[styles.detailCard, { borderLeftWidth: 5, borderLeftColor: '#eab308' }]}>
              <Text style={styles.sectionTitle}>💳 Ekspertiz Ücreti Ödemesi</Text>
              <Text style={styles.sectionContent}>
                Firma: {request.selectedExpert?.companyName || request.selectedExpert?.name}
              </Text>
              <Text style={[styles.sectionContent, { fontWeight: 'bold', color: '#38bdf8', fontSize: 20, marginTop: 6 }]}>
                {request.price ? `${request.price} ₺` : 'Ücret belirtilmedi'}
              </Text>
              {request.payments && request.payments[0] ? (
                <Text style={{ color: request.payments[0].status === 'PENDING' ? '#eab308' : request.payments[0].status === 'REJECTED' ? '#ef4444' : '#22c55e', marginTop: 8, fontWeight: 'bold' }}>
                  {request.payments[0].status === 'PENDING'
                    ? '⏳ Dekontunuz yönetici onayı bekliyor. Onaydan sonra talep firmaya iletilecek.'
                    : request.payments[0].status === 'REJECTED'
                      ? '❌ Dekontunuz reddedildi. Lütfen yeni dekont gönderin.'
                      : '✅ Ödeme onaylandı.'}
                </Text>
              ) : (
                <Text style={{ color: '#94a3b8', marginTop: 8 }}>
                  Talep firmaya iletilmeden önce ödeme bildirimi göndermeniz gerekiyor.
                </Text>
              )}
              <TouchableOpacity
                style={[styles.prepareReportButton, { marginTop: 16, marginBottom: 0 }]}
                onPress={() => navigation.navigate('Payment', { requestId: request.id })}
              >
                <Text style={styles.prepareReportButtonText}>
                  {request.payments && request.payments[0]?.status === 'PENDING' ? 'Ödeme Durumunu Gör' : 'Ödeme Yap / Dekont Gönder'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {isOwner && (request.status === 'PENDING' || request.status === 'QUOTED') && (
            <TouchableOpacity style={styles.cancelRequestButton} onPress={handleCancelRequest}>
              <Text style={styles.cancelRequestButtonText}>Talebi İptal Et</Text>
            </TouchableOpacity>
          )}

          {(isOwner || user?.role === 'ADMIN') && (request.status === 'PENDING' || request.status === 'QUOTED') && !request.selectedExpertId && (
            <View style={styles.quotesSection}>
              <Text style={styles.sectionTitle}>Gelen Teklifler ({request.quotes?.length || 0})</Text>
              {request.quotes && request.quotes.length > 0 ? (
                request.quotes.map((quote) => (
                  <View key={quote.id} style={styles.quoteCard}>
                    <View style={styles.quoteHeader}>
                      <Text style={styles.expertName}>{quote.expert?.name}</Text>
                      <Text style={styles.quotePrice}>{quote.price} ₺</Text>
                    </View>
                    {quote.message ? (
                      <View style={styles.messageBox}>
                        <Text style={styles.messageLabel}>Uzman Notu:</Text>
                        <Text style={styles.quoteMessage}>{quote.message}</Text>
                      </View>
                    ) : null}
                    {isOwner && (
                      <TouchableOpacity 
                        style={styles.acceptButton}
                        onPress={() => handleAcceptQuote(quote.id)}
                      >
                        <Text style={styles.acceptButtonText}>Kabul Et</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ))
              ) : (
                <Text style={styles.noQuotesText}>Henüz teklif gelmedi.</Text>
              )}
            </View>
          )}

          {isOwner && request.status === 'ACCEPTED' && (
            <View style={styles.assignedCard}>
              <Text style={styles.assignedTitle}>Anlaşılan Uzman</Text>
              <Text style={styles.expertNameLarge}>{request.selectedExpert?.companyName || request.selectedExpert?.name}</Text>
              {request.selectedExpert?.companyName ? (
                <Text style={[styles.expertPhone, { color: '#a7f3d0' }]}>{request.selectedExpert?.name}</Text>
              ) : null}
              <Text style={styles.expertPhone}>📞 {request.selectedExpert?.phone || 'Telefon belirtilmedi'}</Text>
              {renderFirmRating(request.selectedExpert)}
              
              {request.selectedExpert?.phone && (
                <TouchableOpacity 
                  style={styles.whatsappButton}
                  onPress={() => openWhatsApp(request.selectedExpert.phone)}
                >
                  <Text style={styles.whatsappButtonText}>💬 WhatsApp'tan Yaz</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {user?.role === 'EXPERT' && (request.status === 'ACCEPTED' || request.status === 'COMPLETED' || request.status === 'REDIRECTED') && request.selectedExpertId === user?.id && (
          <View style={styles.assignedCard}>
            <Text style={styles.assignedTitle}>Müşteri Bilgileri</Text>
            <Text style={styles.expertNameLarge}>{request.user?.name}</Text>
            <Text style={styles.expertPhone}>📞 {request.user?.phone || 'Telefon belirtilmedi'}</Text>
            
            {request.user?.phone && request.user?.phone !== 'Gizli' && (
              <TouchableOpacity 
                style={styles.whatsappButton}
                onPress={() => openWhatsApp(request.user.phone)}
              >
                <Text style={styles.whatsappButtonText}>💬 WhatsApp'tan Yaz</Text>
              </TouchableOpacity>
            )}

            {request.status === 'ACCEPTED' && (
              <View style={{ marginTop: 12 }}>
                <TouchableOpacity 
                  style={styles.prepareReportButton}
                  onPress={() => navigation.navigate('ReportCreate', {
                    requestId: request.id,
                    requestTitle: request.title,
                    plate: request.plate,
                    chassisNumber: request.chassisNumber,
                    requestType: request.requestType,
                    vehicleInfo: request.vehicleInfo,
                    vehicleUrl: request.vehicleUrl,
                    description: request.description,
                    companyName: request.selectedExpert?.companyName || '',
                    inspectorName: request.inspector?.name || 'Burhan Fidan',
                  })}
                >
                  <Text style={styles.prepareReportButtonText}>
                    📝 {request.requestType === 'DETAILED' ? 'Detaylı Ekspertiz Raporunu Hazırla' : 'Ön Ekspertiz Raporunu Hazırla'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

          {(request.status === 'COMPLETED' || request.status === 'REDIRECTED') && (
            <View style={{ marginBottom: 24 }}>
              <TouchableOpacity 
                style={styles.viewReportButton}
                onPress={() => navigation.navigate('ReportView', { requestId: request.id })}
              >
                <Text style={styles.viewReportButtonText}>📄 Ekspertiz Raporunu Görüntüle</Text>
              </TouchableOpacity>

              {isOwner && request.status === 'COMPLETED' && !request.review && (
                <TouchableOpacity 
                  style={styles.reviewButton}
                  onPress={() => navigation.navigate('ReviewCreate', { 
                    requestId: request.id, 
                    expertName: request.selectedExpert?.companyName || request.selectedExpert?.name 
                  })}
                >
                  <Text style={styles.reviewButtonText}>⭐ Hizmeti Değerlendir (1-5 Yıldız)</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {(isOwner || user?.role === 'ADMIN' || (user?.role === 'EXPERT' && request.selectedExpertId === user?.id)) && request.review && (
            <View style={styles.reviewCard}>
              <Text style={styles.sectionTitle}>⭐ {isOwner ? 'Değerlendirmeniz' : 'Alıcı Değerlendirmesi'}</Text>
              <View style={styles.reviewScoreRow}>
                <Text style={styles.reviewStars}>{getStars(request.review.rating)}</Text>
                <Text style={styles.reviewScore}>{request.review.rating} / 5</Text>
              </View>
              {request.review.comment ? (
                <Text style={styles.reviewComment}>"{request.review.comment}"</Text>
              ) : null}
              <Text style={styles.reviewDate}>
                {request.review.createdAt ? new Date(request.review.createdAt).toLocaleDateString('tr-TR') : ''}
              </Text>
            </View>
          )}

          {user?.role === 'EXPERT' && request.status === 'PENDING' && !request.selectedExpertId && (
            <View style={styles.quoteForm}>
              <Text style={styles.formTitle}>Teklif Ver</Text>
              
              <Text style={styles.label}>Hizmet Bedeli (₺)</Text>
              <TextInput
                style={styles.input}
                placeholder="Örn: 1500"
                placeholderTextColor="#999"
                value={price}
                onChangeText={setPrice}
                keyboardType="numeric"
              />

              <Text style={styles.label}>Mesajınız (Opsiyonel)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                placeholder="Kullanıcıya iletmek istediğiniz not..."
                placeholderTextColor="#999"
                value={message}
                onChangeText={setMessage}
                multiline
              />

              <TouchableOpacity 
                style={styles.submitButton} 
                onPress={handleSendQuote}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitButtonText}>Teklifi Gönder</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  cancelRequestButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#ef4444',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    marginBottom: 20,
  },
  cancelRequestButtonText: {
    color: '#ef4444',
    fontWeight: 'bold',
    fontSize: 14,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f172a',
  },
  scrollContent: {
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  backButton: {
    marginRight: 16,
  },
  backText: {
    color: '#38bdf8',
    fontSize: 16,
    fontWeight: '600',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  detailCard: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#334155',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  badge: {
    backgroundColor: '#0369a1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  badgeText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  dateText: {
    color: '#64748b',
    fontSize: 12,
  },
  vehicleUrlText: {
    color: '#38bdf8',
    fontSize: 14,
    textDecorationLine: 'underline',
  },
  section: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#94a3b8',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  sectionContent: {
    fontSize: 16,
    color: '#e2e8f0',
    lineHeight: 24,
  },
  quoteForm: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  formTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    color: '#e2e8f0',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    padding: 16,
    color: '#fff',
    fontSize: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  submitButton: {
    backgroundColor: '#38bdf8',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  submitButtonText: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: 'bold',
  },
  quotesSection: {
    marginTop: 8,
    marginBottom: 32,
  },
  quoteCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  quoteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  expertName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  quotePrice: {
    color: '#38bdf8',
    fontSize: 18,
    fontWeight: 'bold',
  },
  quoteMessage: {
    color: '#94a3b8',
    fontSize: 14,
    marginBottom: 16,
  },
  acceptButton: {
    backgroundColor: '#22c55e',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  acceptButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  noQuotesText: {
    color: '#64748b',
    fontStyle: 'italic',
    textAlign: 'center',
    marginTop: 10,
  },
  assignedCard: {
    backgroundColor: '#064e3b',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#059669',
  },
  assignedTitle: {
    color: '#34d399',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  expertNameLarge: {
    color: '#fff',
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  expertPhone: {
    color: '#34d399',
    fontSize: 16,
    marginBottom: 16,
  },
  whatsappButton: {
    backgroundColor: '#22c55e',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  whatsappButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  prepareReportButton: {
    backgroundColor: '#0284c7',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 24,
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  prepareReportButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  viewReportButton: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  viewReportButtonText: {
    color: '#38bdf8',
    fontSize: 18,
    fontWeight: 'bold',
  },
  reviewButton: {
    backgroundColor: '#eab308',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginTop: 12,
  },
  reviewButtonText: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: 'bold',
  },
  firmRatingText: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 8,
  },
  firmRatingStars: {
    color: '#eab308',
  },
  reviewCard: {
    backgroundColor: '#1e293b',
    borderRadius: 20,
    padding: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: '#eab308',
  },
  reviewScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  reviewStars: {
    color: '#eab308',
    fontSize: 24,
  },
  reviewScore: {
    color: '#fde047',
    fontSize: 16,
    fontWeight: 'bold',
  },
  reviewComment: {
    color: '#e2e8f0',
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  reviewDate: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 10,
  },
  smallPdfButton: {
    marginTop: 16,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38bdf8',
    alignItems: 'center',
  },
  smallPdfButtonText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  adminSection: {
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  adminInfoBox: {
    backgroundColor: '#0f172a',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  adminInfoLabel: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  adminInfoText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  adminInfoSubText: {
    color: '#94a3b8',
    fontSize: 14,
    marginTop: 2,
  },
  adminInfoStatus: {
    color: '#64748b',
    fontSize: 14,
    fontStyle: 'italic',
  },
  messageBox: {
    backgroundColor: '#0f172a',
    padding: 12,
    borderRadius: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  messageLabel: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 4,
  },
});

export default RequestDetailScreen;
