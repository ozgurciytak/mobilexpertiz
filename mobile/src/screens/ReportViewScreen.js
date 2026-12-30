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
import { WebView } from 'react-native-webview';
import apiClient, { getFileToken } from '../api/client';
import { useAuth } from '../context/AuthContext';

const getStatusColor = (status) => {
  const text = String(status || '');
  if (text.includes('Orijinal')) return '#22c55e';
  if (text.includes('Değişen')) return '#ef4444';
  if (text.includes('Boyalı')) return '#f59e0b';
  return '#94a3b8';
};

const ReportViewScreen = ({ route, navigation }) => {
  const { requestId, isVerification } = route.params;
  const { user } = useAuth();
  const [pdfUrl, setPdfUrl] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [activeTab, setActiveTab] = useState('summary'); // 'summary' | 'pdf'
  const [deciding, setDeciding] = useState(false);
  const [detailedBusy, setDetailedBusy] = useState(false);

  useEffect(() => {
    loadReport();
    const unsubscribe = navigation.addListener('focus', () => {
      loadReport();
    });
    return unsubscribe;
  }, [requestId, navigation]);

  const handleBuyerDecision = (approved) => {
    Alert.alert(
      approved ? 'Raporu Onayla' : 'Raporu Reddet',
      approved
        ? 'Raporu okuduktan sonra onaylıyor musunuz? Onayınız ekspertiz firmasına ve yönetime bildirilir.'
        : 'Raporu reddetmek istediğinize emin misiniz? Kararınız ekspertiz firmasına ve yönetime bildirilir.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: approved ? 'Evet, Onayla' : 'Evet, Reddet',
          style: approved ? 'default' : 'destructive',
          onPress: async () => {
            setDeciding(true);
            try {
              await apiClient.post(`/reports/request/${requestId}/decision`, { approved });
              Alert.alert('Kaydedildi', approved ? 'Raporu onayladınız.' : 'Raporu reddettiniz.');
              await loadReport();
            } catch (error) {
              Alert.alert('Hata', error.response?.data?.error || 'Kararınız kaydedilemedi.');
            } finally {
              setDeciding(false);
            }
          }
        }
      ]
    );
  };

  const handleCreateDetailed = async (acceptOffer) => {
    setDetailedBusy(true);
    try {
      const response = await apiClient.post(`/requests/${requestId}/detailed`, acceptOffer ? { acceptOffer: true } : {});
      const detailed = response.data?.request;
      if (detailed?.id) {
        navigation.navigate('Payment', { requestId: detailed.id });
      } else {
        await loadReport();
      }
    } catch (error) {
      if (error.response?.status === 409 && error.response?.data?.request?.id) {
        const existing = error.response.data.request;
        if (existing.isPaid) {
          navigation.navigate('RequestDetail', { requestId: existing.id });
        } else {
          navigation.navigate('Payment', { requestId: existing.id });
        }
      } else {
        Alert.alert('Hata', error.response?.data?.error || 'Detaylı ekspertiz talebi oluşturulamadı.');
      }
    } finally {
      setDetailedBusy(false);
    }
  };

  const handleRejectOffer = () => {
    Alert.alert(
      'Öneriyi Reddet',
      'Detaylı ekspertiz önerisini reddetmek istediğinize emin misiniz? Dilerseniz daha sonra kendiniz detaylı ekspertiz talebi oluşturabilirsiniz.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        {
          text: 'Evet, Reddet',
          style: 'destructive',
          onPress: async () => {
            setDetailedBusy(true);
            try {
              await apiClient.put(`/requests/${requestId}/detailed-offer/reject`);
              Alert.alert('Kaydedildi', 'Detaylı ekspertiz önerisi reddedildi.');
              await loadReport();
            } catch (error) {
              Alert.alert('Hata', error.response?.data?.error || 'Öneri reddedilemedi.');
            } finally {
              setDetailedBusy(false);
            }
          }
        }
      ]
    );
  };

  const loadReport = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      // PDF bağlantısı için kısa ömürlü dosya token'ı kullanılır (oturum token'ı URL'e yazılmaz)
      const token = await getFileToken();
      const timestamp = new Date().getTime();
      const url = `${apiClient.defaults.baseURL}/reports/request/${requestId}/pdf?token=${token}&t=${timestamp}`;
      setPdfUrl(url);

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

  const isOwner = Boolean(report?.request?.userId && user?.id === report.request.userId);
  const isExpertOwner = Boolean(user?.id && report?.expertId && user.id === report.expertId);
  const isDetailedReport = report?.request?.requestType === 'DETAILED';
  const firmName = report?.expert?.companyName || report?.expert?.name || 'Ekspertiz Firması';
  const signAuthorized = report?.authorizedName || report?.expert?.name || 'Firma Yetkilisi';
  const detailedChildren = (report?.request?.detailedRequests || []).filter((d) => d.status !== 'CANCELLED');
  const existingDetailed = detailedChildren[0];
  const offerStatus = report?.detailedOfferStatus || 'NONE';
  const canRequestDetailed = isOwner && !isVerification && !isDetailedReport && report?.request?.status === 'COMPLETED' && !existingDetailed;
  const ownerReview = report?.request?.review;
  const canRateFirm = isOwner && !isVerification && report?.request?.status === 'COMPLETED';
  const canEditReport = isExpertOwner && !isVerification && report?.request?.status === 'COMPLETED' && !report?.buyerApprovedAt;
  const expertRatingCount = Number(report?.expert?.ratingCount) || 0;
  const expertRatingAvg = report?.expert?.ratingAvg;
  const expertRatingStars = (() => {
    if (!expertRatingCount || expertRatingAvg === null || expertRatingAvg === undefined) return null;
    const rounded = Math.min(5, Math.max(1, Math.round(Number(expertRatingAvg))));
    return { filled: rounded, text: '★'.repeat(rounded) + '☆'.repeat(5 - rounded) };
  })();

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

              <View style={styles.letterheadCard}>
                <Text style={styles.letterheadFirm}>{firmName}</Text>
                {report?.expert?.city ? (
                  <Text style={styles.letterheadSub}>{report.expert.city}</Text>
                ) : null}
                {expertRatingStars ? (
                  <Text style={styles.letterheadRating}>
                    <Text style={styles.letterheadStars}>{expertRatingStars.text}</Text> {Number(expertRatingAvg).toFixed(1)} ({expertRatingCount} değerlendirme)
                  </Text>
                ) : null}
                <View style={styles.letterheadDivider} />
                <Text style={styles.letterheadReportTitle}>
                  {isDetailedReport ? 'Detaylı Ekspertiz Raporu' : 'Ön Ekspertiz Raporu'}
                </Text>
              </View>

              <View style={styles.card}>
                <View style={styles.cardTitleRow}>
                  <Text style={styles.cardTitle}>{report?.request?.title || 'Ekspertiz Raporu'}</Text>
                  <View style={styles.typeBadge}>
                    <Text style={styles.typeBadgeText}>{isDetailedReport ? 'DETAYLI' : 'ÖN EKSPERTİZ'}</Text>
                  </View>
                </View>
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
                {report?.request?.vehicleUrl ? (
                  <TouchableOpacity onPress={() => Linking.openURL(report.request.vehicleUrl).catch(() => Alert.alert('Hata', 'İlan linki açılamadı.'))}>
                    <Text style={[styles.metaText, { color: '#38bdf8', textDecorationLine: 'underline' }]} numberOfLines={2}>
                      🔗 İlan Linki: {report.request.vehicleUrl}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {isOwner && !isVerification && (
                <View style={styles.card}>
                  <Text style={styles.sectionTitle}>Rapor Onay Kararınız</Text>
                  {report?.buyerApprovedAt ? (
                    <View style={styles.decisionApproved}>
                      <Text style={styles.decisionApprovedText}>✅ Raporu onayladınız</Text>
                      <Text style={styles.decisionDateText}>{new Date(report.buyerApprovedAt).toLocaleString('tr-TR')}</Text>
                    </View>
                  ) : report?.buyerRejectedAt ? (
                    <View style={styles.decisionRejected}>
                      <Text style={styles.decisionRejectedText}>❌ Raporu reddettiniz</Text>
                      <Text style={styles.decisionDateText}>{new Date(report.buyerRejectedAt).toLocaleString('tr-TR')}</Text>
                      {report?.buyerNote ? <Text style={styles.decisionDateText}>Not: {report.buyerNote}</Text> : null}
                    </View>
                  ) : (
                    <>
                      <Text style={styles.metaText}>
                        Raporu okuduktan sonra onaylayabilir veya reddedebilirsiniz. Kararınız ekspertiz firmasına ve yönetime bildirilir.
                      </Text>
                      <View style={styles.decisionRow}>
                        <TouchableOpacity
                          style={[styles.approveBtn, deciding && { opacity: 0.6 }]}
                          onPress={() => handleBuyerDecision(true)}
                          disabled={deciding}
                        >
                          <Text style={styles.approveBtnText}>✅ Raporu Onayla</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.rejectBtn, deciding && { opacity: 0.6 }]}
                          onPress={() => handleBuyerDecision(false)}
                          disabled={deciding}
                        >
                          <Text style={styles.rejectBtnText}>❌ Raporu Reddet</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  )}
                </View>
              )}

              {canRateFirm && (
                <View style={[styles.card, { borderColor: '#eab308' }]}>
                  <Text style={styles.sectionTitle}>⭐ Firmayı Değerlendir</Text>
                  {ownerReview ? (
                    <>
                      <Text style={styles.reviewStars}>
                        {'★'.repeat(Math.min(5, Math.max(0, Number(ownerReview.rating) || 0)))}
                        {'☆'.repeat(5 - Math.min(5, Math.max(0, Number(ownerReview.rating) || 0)))}
                      </Text>
                      <Text style={styles.reviewScore}>{ownerReview.rating} / 5</Text>
                      {ownerReview.comment ? (
                        <Text style={[styles.bodyText, { marginTop: 8 }]}>"{ownerReview.comment}"</Text>
                      ) : null}
                    </>
                  ) : (
                    <>
                      <Text style={styles.metaText}>
                        Aldığınız ekspertiz hizmetini 1-5 yıldız arasında puanlayarak diğer araç sahiplerine yardımcı olun.
                      </Text>
                      <TouchableOpacity
                        style={styles.detailedBtn}
                        onPress={() => navigation.navigate('ReviewCreate', {
                          requestId: report?.request?.id || requestId,
                          expertName: firmName,
                        })}
                      >
                        <Text style={styles.detailedBtnText}>⭐ Yıldız Ver (1-5)</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              )}

              {canEditReport && (
                <View style={[styles.card, { borderColor: report?.buyerRejectedAt ? '#ef4444' : '#f59e0b' }]}>
                  <Text style={styles.sectionTitle}>
                    {report?.buyerRejectedAt ? '⚠️ Alıcı Raporu Reddetti' : '✏️ Raporu Düzenle'}
                  </Text>
                  <Text style={styles.metaText}>
                    {report?.buyerRejectedAt
                      ? 'Alıcı raporu reddetti. Raporunuzu güncelleyip yeniden gönderdiğinizde alıcı tekrar inceleyebilir.'
                      : 'Alıcı onaylamadan önce raporunuzu düzenleyebilirsiniz.'}
                  </Text>
                  {report?.buyerNote ? (
                    <Text style={[styles.metaText, { color: '#fca5a5', marginTop: 6 }]}>Alıcı notu: {report.buyerNote}</Text>
                  ) : null}
                  <TouchableOpacity
                    style={styles.detailedBtn}
                    onPress={() => navigation.navigate('ReportCreate', {
                      requestId: report?.request?.id || requestId,
                      requestTitle: report?.request?.title,
                      plate: report?.request?.plate,
                      chassisNumber: report?.request?.chassisNumber,
                      requestType: report?.request?.requestType,
                      vehicleInfo: report?.request?.vehicleInfo,
                      vehicleUrl: report?.request?.vehicleUrl,
                      description: report?.request?.description,
                      companyName: report?.expert?.companyName || '',
                      editReport: report,
                    })}
                  >
                    <Text style={styles.detailedBtnText}>✏️ Raporu Düzenle</Text>
                  </TouchableOpacity>
                </View>
              )}

              {isOwner && !isVerification && !isDetailedReport && existingDetailed && (
                <View style={[styles.card, { borderColor: '#38bdf8' }]}>
                  <Text style={styles.sectionTitle}>🔍 Detaylı Ekspertiz Talebi</Text>
                  <Text style={styles.metaText}>
                    Durum: {existingDetailed.isPaid ? '✅ Ödeme onaylandı — firma işleme aldı' : '⏳ Ödeme bekliyor'}
                  </Text>
                  {existingDetailed.price ? (
                    <Text style={styles.metaText}>Ücret: {existingDetailed.price} ₺</Text>
                  ) : null}
                  <TouchableOpacity
                    style={styles.detailedBtn}
                    onPress={() => navigation.navigate(existingDetailed.isPaid ? 'RequestDetail' : 'Payment', { requestId: existingDetailed.id })}
                  >
                    <Text style={styles.detailedBtnText}>
                      {existingDetailed.isPaid ? 'Detaylı Talep Detayına Git' : 'Detaylı Ekspertiz Ödemesine Git'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {canRequestDetailed && offerStatus === 'PROPOSED' && (
                <View style={[styles.card, { borderColor: '#f59e0b' }]}>
                  <Text style={styles.sectionTitle}>📌 Firma Detaylı Ekspertiz Öneriyor</Text>
                  {report?.detailedOfferNote ? (
                    <Text style={styles.bodyText}>{report.detailedOfferNote}</Text>
                  ) : null}
                  {report?.detailedOfferLink ? (
                    <TouchableOpacity onPress={() => Linking.openURL(report.detailedOfferLink).catch(() => Alert.alert('Hata', 'Bağlantı açılamadı.'))}>
                      <Text style={[styles.linkText, { marginTop: 8 }]}>🔗 {report.detailedOfferLink}</Text>
                    </TouchableOpacity>
                  ) : null}
                  <Text style={[styles.metaText, { marginTop: 10 }]}>
                    Detaylı ekspertiz talebi oluşturmak için platforma ayrıca detaylı ekspertiz ücretini ödemeniz gerekir. Öneriyi onaylayabilir veya reddedebilirsiniz.
                  </Text>
                  <View style={styles.decisionRow}>
                    <TouchableOpacity
                      style={[styles.approveBtn, detailedBusy && { opacity: 0.6 }]}
                      onPress={() => handleCreateDetailed(true)}
                      disabled={detailedBusy}
                    >
                      <Text style={styles.approveBtnText}>✅ Onayla ve Talep Oluştur</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.rejectBtn, detailedBusy && { opacity: 0.6 }]}
                      onPress={handleRejectOffer}
                      disabled={detailedBusy}
                    >
                      <Text style={styles.rejectBtnText}>❌ Reddet</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {canRequestDetailed && offerStatus !== 'PROPOSED' && (
                <View style={[styles.card, { borderColor: '#334155' }]}>
                  <Text style={styles.sectionTitle}>🔍 Detaylı Ekspertiz İstiyorum</Text>
                  {offerStatus === 'REJECTED' && (
                    <Text style={styles.metaText}>Firmanın detaylı ekspertiz önerisini reddettiniz. Dilerseniz kendiniz detaylı ekspertiz talebi oluşturabilirsiniz.</Text>
                  )}
                  <Text style={styles.metaText}>
                    Detaylı ekspertiz, ön ekspertizden farklı ayrı bir hizmettir ve ayrıca ücretlendirilir. Talep oluşturduktan sonra ödeme yapmanız gerekir; ödeme onaylandığında talep firma tarafından işleme alınır.
                  </Text>
                  <TouchableOpacity
                    style={[styles.detailedBtn, detailedBusy && { opacity: 0.6 }]}
                    onPress={() => handleCreateDetailed(false)}
                    disabled={detailedBusy}
                  >
                    <Text style={styles.detailedBtnText}>
                      {detailedBusy ? 'Oluşturuluyor...' : 'Detaylı Ekspertiz Talebi Oluştur'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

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
                  <Text style={styles.sectionTitle}>
                    {isDetailedReport ? `Parça Durumları (${parsedParts.length})` : `Görünen Yerler — Kaporta (${parsedParts.length})`}
                  </Text>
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
                  <Text style={styles.sectionTitle}>Rapor Fotoğrafları / Ek Belgeler</Text>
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

              <View style={styles.signatureBlock}>
                <Text style={styles.signatureBye}>Saygılarımızla,</Text>
                <Text style={styles.signatureName}>{signAuthorized}</Text>
                <Text style={styles.signatureFirm}>{firmName}</Text>
                <Text style={styles.signatureNote}>
                  {isDetailedReport ? 'Detaylı Ekspertiz Raporu' : 'Ön Ekspertiz Raporu'} • {firmName} sorumluluğunda düzenlenmiştir.
                </Text>
              </View>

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
  cardTitle: { color: '#fff', fontSize: 19, fontWeight: 'bold', marginBottom: 10, flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 4 },
  typeBadge: {
    backgroundColor: '#0c2440',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#38bdf8',
    marginLeft: 8,
  },
  typeBadgeText: { color: '#38bdf8', fontSize: 10, fontWeight: 'bold' },
  letterheadCard: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  letterheadFirm: { color: '#fff', fontSize: 21, fontWeight: 'bold' },
  letterheadSub: { color: '#94a3b8', fontSize: 12, marginTop: 2 },
  letterheadDivider: { height: 1, backgroundColor: '#334155', marginVertical: 10 },
  letterheadReportTitle: { color: '#38bdf8', fontSize: 15, fontWeight: 'bold' },
  letterheadRating: { color: '#e2e8f0', fontSize: 13, fontWeight: '600', marginTop: 8 },
  letterheadStars: { color: '#eab308' },
  reviewStars: { color: '#eab308', fontSize: 26 },
  reviewScore: { color: '#fde047', fontSize: 15, fontWeight: 'bold', marginTop: 4 },
  decisionRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  approveBtn: {
    flex: 1,
    backgroundColor: '#16a34a',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  approveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  rejectBtn: {
    flex: 1,
    backgroundColor: '#7f1d1d',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  rejectBtnText: { color: '#fecaca', fontWeight: 'bold', fontSize: 13 },
  decisionApproved: {
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#22c55e',
  },
  decisionApprovedText: { color: '#4ade80', fontWeight: 'bold', fontSize: 15 },
  decisionRejected: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  decisionRejectedText: { color: '#f87171', fontWeight: 'bold', fontSize: 15 },
  decisionDateText: { color: '#94a3b8', fontSize: 12, marginTop: 4 },
  detailedBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  detailedBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  signatureBlock: {
    backgroundColor: '#1e293b',
    borderRadius: 16,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'flex-end',
  },
  signatureBye: { color: '#94a3b8', fontSize: 13 },
  signatureName: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginTop: 2 },
  signatureFirm: { color: '#cbd5e1', fontSize: 13, marginTop: 2 },
  signatureNote: { color: '#64748b', fontSize: 11, marginTop: 8, textAlign: 'right' },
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
