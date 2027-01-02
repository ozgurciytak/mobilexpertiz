import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  FlatList, 
  TouchableOpacity, 
  SafeAreaView, 
  ActivityIndicator, 
  Alert, 
  RefreshControl, 
  TextInput, 
  Linking, 
  Image,
  Platform 
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { StatusBar } from 'expo-status-bar';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  BUYER_DECLARATION_TITLE,
  BUYER_DECLARATION_TEXT,
  EXPERT_DECLARATION_TITLE,
  EXPERT_DECLARATION_TEXT
} from '../utils/declarations';

const AdminDashboardScreen = ({ route, navigation }) => {
  const { user } = useAuth();
  const initialTab = route.params?.initialTab || 'EXPERTS';
  const [tab, setTab] = useState(initialTab); 
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [expertUsers, setExpertUsers] = useState([]);
  const [normalUsers, setNormalUsers] = useState([]);
  const [expertiseRequests, setExpertiseRequests] = useState([]);
  const [supportRequests, setSupportRequests] = useState([]);
  const [vehicleResults, setVehicleResults] = useState([]);
  const [payments, setPayments] = useState([]);
  const [balances, setBalances] = useState([]);
  const [balanceFilter, setBalanceFilter] = useState('PENDING');
  const [payEditId, setPayEditId] = useState(null);
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [settings, setSettings] = useState({
      subscription_fee: '1500',
      pre_expertise_fee: '2000',
      detailed_expertise_fee: '5000',
      expert_payout_pre: '1500',
      expert_payout_detailed: '3500',
      bank_iban: '',
      bank_title: 'Mobil Expertiz Ltd. Şti.'
  });
  const [declarations, setDeclarations] = useState({
      buyerTitle: BUYER_DECLARATION_TITLE,
      buyerText: BUYER_DECLARATION_TEXT,
      expertTitle: EXPERT_DECLARATION_TITLE,
      expertText: EXPERT_DECLARATION_TEXT,
      version: 'v1'
  });
  const [savingDeclarations, setSavingDeclarations] = useState(false);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [vehicleSearchQuery, setVehicleSearchQuery] = useState('');

  // İl / ilçe fiyatları, yetkili ve firma atamaları
  const [districts, setDistricts] = useState([]);
  const [districtFilter, setDistrictFilter] = useState('');
  const [districtDrafts, setDistrictDrafts] = useState({});
  const [districtInspectorDrafts, setDistrictInspectorDrafts] = useState({});
  const [districtBranchDrafts, setDistrictBranchDrafts] = useState({});
  const [expandedDistrictId, setExpandedDistrictId] = useState(null);
  const [newDistrictCity, setNewDistrictCity] = useState('');
  const [newDistrictName, setNewDistrictName] = useState('');
  const [newDistrictPrice, setNewDistrictPrice] = useState('2000');
  const [newDistrictInspectorId, setNewDistrictInspectorId] = useState(null);
  const [newDistrictBranchId, setNewDistrictBranchId] = useState(null);

  // Kapalı hafta sonu günleri
  const [closedDates, setClosedDates] = useState([]);
  const [upcomingWeekends, setUpcomingWeekends] = useState([]);
  const [newClosedDate, setNewClosedDate] = useState('');
  const [newClosedReason, setNewClosedReason] = useState('');

  // Ön ekspertiz yetkilileri
  const [inspectors, setInspectors] = useState([]);
  const [newInspectorName, setNewInspectorName] = useState('');
  const [newInspectorPhone, setNewInspectorPhone] = useState('');

  // Anlaşmalı full ekspertiz şubeleri
  const [branches, setBranches] = useState([]);
  const [editingBranchId, setEditingBranchId] = useState(null);
  const [branchForm, setBranchForm] = useState({
    title: '',
    city: 'İstanbul',
    district: '',
    address: '',
    phone: ''
  });

  const getStatusLabel = (status) => {
    switch (status) {
      case 'PENDING': return 'Bekliyor';
      case 'QUOTED': return 'Teklif Verildi';
      case 'ACCEPTED': return 'İşleniyor';
      case 'ASSIGNED': return 'Atandı';
      case 'COMPLETED': return 'Tamamlandı';
      case 'CANCELLED': return 'İptal Edildi';
      case 'REDIRECTED': return 'Yönlendirildi';
      case 'APPROVED': return 'Onaylandı';
      case 'REJECTED': return 'Reddedildi';
      case 'OPEN': return 'Açık / İşlemde';
      case 'IN_PROGRESS': return 'İşlemde';
      case 'CLOSED': return 'Kapalı / Çözüldü';
      default: return status;
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'PENDING': return '#eab308';
      case 'QUOTED': return '#0ea5e9';
      case 'ACCEPTED': return '#38bdf8';
      case 'COMPLETED': return '#22c55e';
      case 'APPROVED': return '#22c55e';
      case 'OPEN': return '#38bdf8';
      case 'CANCELLED': return '#ef4444';
      case 'REJECTED': return '#ef4444';
      case 'CLOSED': return '#64748b';
      default: return '#94a3b8';
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      if (tab === 'EXPERTS') {
        const response = await apiClient.get('/users?role=EXPERT');
        setExpertUsers(response.data);
      } else if (tab === 'USERS') {
        const response = await apiClient.get('/users?role=USER');
        setNormalUsers(response.data);
      } else if (tab === 'SUPPORT') {
        const response = await apiClient.get('/support');
        setSupportRequests(response.data);
      } else if (tab === 'REQUESTS') {
        const response = await apiClient.get(`/admin/records?q=${searchQuery}`);
        setExpertiseRequests(response.data.requests);
      } else if (tab === 'VEHICLE_SEARCH') {
        if (vehicleSearchQuery) {
            const response = await apiClient.get(`/admin/vehicles/search?q=${vehicleSearchQuery}`);
            setVehicleResults(response.data);
        }
      } else if (tab === 'PAYMENTS') {
        const response = await apiClient.get('/admin/payments');
        setPayments(response.data);
      } else if (tab === 'BALANCES') {
        const response = await apiClient.get(`/admin/balances?status=${balanceFilter}`);
        setBalances(response.data);
      } else if (tab === 'SETTINGS') {
        const [settingsRes, declarationsRes] = await Promise.allSettled([
          apiClient.get('/admin/settings'),
          apiClient.get('/admin/declarations')
        ]);
        if (settingsRes.status === 'fulfilled') {
          const settingsMap = settingsRes.value.data.reduce((acc, s) => ({ ...acc, [s.key]: s.value }), {});
          setSettings(prev => ({ ...prev, ...settingsMap }));
        }
        if (declarationsRes.status === 'fulfilled' && declarationsRes.value.data) {
          setDeclarations(prev => ({ ...prev, ...declarationsRes.value.data }));
        }
      } else if (tab === 'DISTRICTS') {
        const [distRes, inspRes, branchRes] = await Promise.allSettled([
          apiClient.get('/admin/districts'),
          apiClient.get('/admin/inspectors'),
          apiClient.get('/admin/branches')
        ]);
        if (distRes.status === 'fulfilled') {
          const list = Array.isArray(distRes.value.data) ? distRes.value.data : [];
          setDistricts(list);
          const drafts = {};
          const inspDrafts = {};
          const branchDrafts = {};
          list.forEach((d) => {
            drafts[d.id] = String(d.price);
            inspDrafts[d.id] = d.inspectorId ?? null;
            branchDrafts[d.id] = d.partnerBranchId ?? null;
          });
          setDistrictDrafts(drafts);
          setDistrictInspectorDrafts(inspDrafts);
          setDistrictBranchDrafts(branchDrafts);
        }
        if (inspRes.status === 'fulfilled') {
          setInspectors(Array.isArray(inspRes.value.data) ? inspRes.value.data : []);
        }
        if (branchRes.status === 'fulfilled') {
          setBranches(Array.isArray(branchRes.value.data) ? branchRes.value.data : []);
        }
      } else if (tab === 'CLOSED_DATES') {
        const [closedRes, availRes] = await Promise.allSettled([
          apiClient.get('/admin/closed-dates'),
          apiClient.get('/settings/availability', { params: { days: 60 } })
        ]);
        if (closedRes.status === 'fulfilled') {
          setClosedDates(Array.isArray(closedRes.value.data) ? closedRes.value.data : []);
        }
        if (availRes.status === 'fulfilled') {
          setUpcomingWeekends(availRes.value.data?.days || []);
        }
      } else if (tab === 'INSPECTORS') {
        const response = await apiClient.get('/admin/inspectors');
        setInspectors(Array.isArray(response.data) ? response.data : []);
      } else if (tab === 'BRANCHES') {
        const response = await apiClient.get('/admin/branches');
        setBranches(Array.isArray(response.data) ? response.data : []);
      }
    } catch (error) {
      console.error('Admin Fetch error', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [tab, balanceFilter]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const getPurposeLabel = (purpose) => {
    switch (purpose) {
      case 'PRE_EXPERTISE': return 'Ön Ekspertiz';
      case 'DETAILED_EXPERTISE': return 'Detaylı Ekspertiz';
      default: return 'Uzman Abonelik';
    }
  };

  const approvePayment = (payment) => {
      const isSubscription = !payment.purpose || payment.purpose === 'SUBSCRIPTION';
      const message = isSubscription
        ? 'Bu havaleyi onaylayıp uzmanlık süresini 30 gün uzatmak istiyor musunuz?'
        : `Bu ${getPurposeLabel(payment.purpose).toLowerCase()} ödemesini onaylayıp talebi ("${payment.request?.title || ''}") firmaya iletmek istiyor musunuz?`;
      Alert.alert('Ödeme Onayı', message, [
          { text: 'Vazgeç' },
          { text: 'Onayla', onPress: async () => {
              try {
                  await apiClient.put(`/admin/payments/${payment.id}/approve`, { status: 'APPROVED' });
                  fetchData();
                  Alert.alert('Başarılı', isSubscription ? 'Ödeme onaylandı ve süre uzatıldı.' : 'Ödeme onaylandı; talep firmaya iletildi.');
              } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'İşlem yapılamadı.'); }
          }}
      ]);
  };

  const rejectPayment = (payment) => {
      Alert.alert('Ödemeyi Reddet', 'Bu ödeme bildirimini reddetmek istediğinize emin misiniz?', [
          { text: 'Vazgeç' },
          { text: 'Reddet', style: 'destructive', onPress: async () => {
              try {
                  await apiClient.put(`/admin/payments/${payment.id}/approve`, { status: 'REJECTED' });
                  fetchData();
                  Alert.alert('Başarılı', 'Ödeme bildirimi reddedildi.');
              } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'İşlem yapılamadı.'); }
          }}
      ]);
  };

  const startPayBalance = (balance) => {
      setPayEditId(balance.id);
      setPayAmount(String(balance.amount ?? ''));
      setPayNote('');
  };

  const submitPayBalance = async (balance) => {
      try {
          await apiClient.put(`/admin/balances/${balance.id}/pay`, { amount: payAmount, note: payNote });
          setPayEditId(null);
          setPayAmount('');
          setPayNote('');
          Alert.alert('Başarılı', 'Bakiye ödendi olarak işaretlendi ve Bakiyesi Ödenenler listesine taşındı.');
          fetchData();
      } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'İşlem yapılamadı.'); }
  };

  const updateSetting = async (key, value) => {
      try {
          await apiClient.put('/admin/settings', { key, value });
          Alert.alert('Başarılı', 'Ayar güncellendi.');
          fetchData();
      } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Güncellenemedi.'); }
  };

  const saveDeclarations = async () => {
      if (
          !declarations.buyerTitle.trim() || !declarations.buyerText.trim() ||
          !declarations.expertTitle.trim() || !declarations.expertText.trim()
      ) {
          Alert.alert('Hata', 'Beyan formu başlık ve metinleri boş olamaz.');
          return;
      }
      try {
          setSavingDeclarations(true);
          const response = await apiClient.put('/admin/declarations', {
              buyerTitle: declarations.buyerTitle,
              buyerText: declarations.buyerText,
              expertTitle: declarations.expertTitle,
              expertText: declarations.expertText
          });
          const data = response.data;
          if (data) setDeclarations(prev => ({ ...prev, ...data }));
          Alert.alert(
              'Başarılı',
              data?.changed
                  ? `Beyan formları kaydedildi. Yeni sürüm: ${data.version}`
                  : 'Değişiklik yapılmadı; formlar aynı kaldı.'
          );
      } catch (e) {
          Alert.alert('Hata', e.response?.data?.error || 'Beyan formları kaydedilemedi.');
      } finally {
          setSavingDeclarations(false);
      }
  };

  const renderPaymentItem = ({ item }) => {
    if (!item) return null;
    const purpose = item.purpose || 'SUBSCRIPTION';
    const isRequestPayment = purpose !== 'SUBSCRIPTION';
    const firmName = item.request?.selectedExpert?.companyName || item.request?.selectedExpert?.name;
    return (
        <View style={styles.recordCard}>
            <View style={{ flex: 1 }}>
                <View style={[styles.purposeBadge, { backgroundColor: isRequestPayment ? '#0c2440' : '#1e1b4b', borderColor: isRequestPayment ? '#38bdf8' : '#8b5cf6' }]}>
                    <Text style={[styles.purposeBadgeText, { color: isRequestPayment ? '#38bdf8' : '#c4b5fd' }]}>{getPurposeLabel(purpose)}</Text>
                </View>
                <Text style={styles.recordTitle}>{item.user?.name}</Text>
                <Text style={styles.recordSubText}>{item.amount} TL | {item.method === 'CARD' ? 'Kredi Kartı' : 'Havale'}</Text>
                {item.request ? (
                    <Text style={[styles.recordSubText, { color: '#e2e8f0', marginTop: 4 }]}>
                        Talep: {item.request.title}{firmName ? ` • Firma: ${firmName}` : ''}
                    </Text>
                ) : null}
                <Text style={styles.recordSubText}>{item.notes}</Text>
                {item.receiptUrl && (
                    <TouchableOpacity 
                        style={{ marginTop: 10, alignSelf: 'flex-start' }}
                        onPress={() => {
                            const baseUrl = apiClient.defaults.baseURL.replace('/api', '');
                            const fullUrl = /^https?:\/\//i.test(item.receiptUrl)
                                ? item.receiptUrl
                                : `${baseUrl}${item.receiptUrl.startsWith('/') ? '' : '/'}${item.receiptUrl}`;
                            Linking.openURL(fullUrl).catch(err => {
                                Alert.alert('Hata', 'Dekont açılamadı.');
                            });
                        }}
                    >
                        <Text style={{ color: '#38bdf8', fontWeight: 'bold', fontSize: 13 }}>📄 Dekontu Görüntüle</Text>
                    </TouchableOpacity>
                )}
                <View style={[styles.badge, { backgroundColor: getStatusColor(item.status) + '22', borderColor: getStatusColor(item.status), borderWidth: 1, marginTop: 8, alignSelf: 'flex-start' }]}>
                    <Text style={[styles.badgeText, { color: getStatusColor(item.status) }]}>{getStatusLabel(item.status)}</Text>
                </View>
            </View>
            {item.status === 'PENDING' && item.method === 'TRANSFER' && (
                <View style={{ alignItems: 'center', gap: 8 }}>
                    <TouchableOpacity style={styles.approveBtn} onPress={() => approvePayment(item)}>
                        <Text style={styles.approveBtnText}>ONAYLA</Text>
                    </TouchableOpacity>
                    {isRequestPayment && (
                        <TouchableOpacity style={styles.rejectSmallBtn} onPress={() => rejectPayment(item)}>
                            <Text style={styles.rejectSmallBtnText}>REDDET</Text>
                        </TouchableOpacity>
                    )}
                </View>
            )}
            <View style={{ alignItems: 'flex-end', marginLeft: 6 }}>
                <Text style={styles.dateText}>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('tr-TR') : ''}</Text>
            </View>
        </View>
    );
  };

  const renderBalanceItem = ({ item }) => {
    if (!item) return null;
    const firmName = item.expert?.companyName || item.expert?.name || 'Ekspertiz Firması';
    const isPending = item.status === 'PENDING';
    const editing = payEditId === item.id;
    const buyerApproved = Boolean(item.request?.report?.buyerApprovedAt);
    const buyerRejected = Boolean(item.request?.report?.buyerRejectedAt);
    return (
        <View style={[styles.recordCard, { flexDirection: 'column', alignItems: 'stretch', borderLeftColor: isPending ? '#eab308' : '#22c55e' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.recordTitle}>{firmName}</Text>
                    <Text style={styles.recordSubText}>{item.expert?.city || ''}{item.expert?.phone ? ` • ${item.expert.phone}` : ''}</Text>
                </View>
                <View style={[styles.badge, { backgroundColor: (isPending ? '#eab308' : '#22c55e') + '22', borderColor: isPending ? '#eab308' : '#22c55e', borderWidth: 1 }]}>
                    <Text style={[styles.badgeText, { color: isPending ? '#eab308' : '#22c55e' }]}>{isPending ? 'BAKİYE BEKLİYOR' : 'BAKİYESİ ÖDENDİ'}</Text>
                </View>
            </View>

            <Text style={[styles.recordSubText, { color: '#e2e8f0', marginTop: 8 }]}>
                📋 {item.request?.title} {item.request?.plate ? `(${item.request.plate})` : ''}
            </Text>
            <Text style={styles.recordSubText}>
                Tür: {item.request?.requestType === 'DETAILED' ? 'Detaylı Ekspertiz' : 'Ön Ekspertiz'}
            </Text>
            <Text style={styles.recordSubText}>
                Alıcı kararı: {buyerApproved ? '✅ Onayladı' : buyerRejected ? '❌ Reddetti' : '⏳ Henüz karar vermedi'}
            </Text>
            <Text style={[styles.recordSubText, { color: '#38bdf8', fontWeight: 'bold', fontSize: 16, marginTop: 6 }]}>
                Hakediş: {item.amount} ₺
            </Text>
            {item.expert?.taxNumber ? (
                <Text style={styles.recordSubText}>Vergi: {item.expert?.taxOffice || '-'} / {item.expert?.taxNumber}</Text>
            ) : null}
            <Text style={styles.dateText}>Rapor: {item.createdAt ? new Date(item.createdAt).toLocaleDateString('tr-TR') : '-'}</Text>

            {!isPending && (
                <View style={styles.paidInfoBox}>
                    <Text style={styles.paidInfoText}>
                        Ödenen: {item.paidAmount ?? item.amount} ₺ • {item.paidAt ? new Date(item.paidAt).toLocaleString('tr-TR') : '-'}
                    </Text>
                    {item.paymentNote ? <Text style={styles.paidInfoNote}>Not: {item.paymentNote}</Text> : null}
                </View>
            )}

            {isPending && !editing && (
                <TouchableOpacity
                    style={[styles.payBalanceBtn, !buyerApproved && { backgroundColor: '#475569' }]}
                    onPress={() => startPayBalance(item)}
                >
                    <Text style={styles.payBalanceBtnText}>💰 Havale Ettim, Ödendi İşaretle</Text>
                </TouchableOpacity>
            )}
            {isPending && !buyerApproved && !editing && (
                <Text style={[styles.recordSubText, { marginTop: 6, color: '#f59e0b' }]}>
                    Alıcı raporu henüz onaylamadı. Yine de ödeme yaptıysanız işaretleyebilirsiniz.
                </Text>
            )}

            {isPending && editing && (
                <View style={styles.payEditor}>
                    <Text style={styles.payEditorLabel}>Ödenen Tutar (₺)</Text>
                    <TextInput
                        style={styles.payEditorInput}
                        value={payAmount}
                        onChangeText={setPayAmount}
                        keyboardType="numeric"
                        placeholder="Örn: 1500"
                        placeholderTextColor="#64748b"
                    />
                    <Text style={styles.payEditorLabel}>Ödeme Notu (Opsiyonel)</Text>
                    <TextInput
                        style={styles.payEditorInput}
                        value={payNote}
                        onChangeText={setPayNote}
                        placeholder="Örn: 26.12.2026 tarihli havale"
                        placeholderTextColor="#64748b"
                    />
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                        <TouchableOpacity style={styles.payEditorCancel} onPress={() => setPayEditId(null)}>
                            <Text style={styles.payEditorCancelText}>Vazgeç</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.payEditorConfirm} onPress={() => submitPayBalance(item)}>
                            <Text style={styles.payEditorConfirmText}>Ödendi Onayla</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}
        </View>
    );
  };

  const renderSupportItem = ({ item }) => {
    if (!item) return null;
    return (
        <TouchableOpacity style={styles.recordCard} onPress={() => navigation.navigate('SupportDetail', { ticketId: item.id })}>
          <View style={{ flex: 1 }}>
            <Text style={styles.recordTitle}>{item.subject || 'Konu Yok'}</Text>
            <Text style={styles.recordSubText}>{item.user?.name || 'Anonim'} | {item.user?.email || '-'}</Text>
            <Text style={[styles.recordSubText, { color: '#e2e8f0', marginTop: 4 }]} numberOfLines={1}>{item.message || ''}</Text>
            <View style={styles.badgeRow}>
                <View style={[styles.badge, { backgroundColor: getStatusColor(item.status) + '22', borderColor: getStatusColor(item.status), borderWidth: 1 }]}>
                    <Text style={[styles.badgeText, { color: getStatusColor(item.status) }]}>{getStatusLabel(item.status)}</Text>
                </View>
            </View>
          </View>
          <Text style={styles.dateText}>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('tr-TR') : ''}</Text>
        </TouchableOpacity>
    );
  };

  const renderRequestItem = ({ item }) => {
    if (!item) return null;
    return (
        <TouchableOpacity style={styles.recordCard} onPress={() => navigation.navigate('RequestDetail', { requestId: item.id })}>
          <View style={{ flex: 1 }}>
            <Text style={styles.recordTitle}>{item.title || 'Başlıksız'}</Text>
            <Text style={styles.recordSubText}>{item.plate || '-'} | {item.user?.name || 'Anonim'}</Text>
            <View style={styles.badgeRow}>
                <View style={[styles.badge, { backgroundColor: getStatusColor(item.status) + '22', borderColor: getStatusColor(item.status), borderWidth: 1 }]}>
                    <Text style={[styles.badgeText, { color: getStatusColor(item.status) }]}>{getStatusLabel(item.status)}</Text>
                </View>
                {item.report && (
                    <TouchableOpacity 
                        style={[styles.badge, { backgroundColor: '#8b5cf6', marginLeft: 8 }]}
                        onPress={() => navigation.navigate('ReportView', { requestId: item.id })}
                    >
                        <Text style={styles.badgeText}>Rapor Gözat</Text>
                    </TouchableOpacity>
                )}
            </View>
          </View>
          <Text style={styles.dateText}>{item.createdAt ? new Date(item.createdAt).toLocaleDateString('tr-TR') : ''}</Text>
        </TouchableOpacity>
    );
  };

  const renderUserItem = ({ item }) => {
    if (!item) return null;
    return (
        <View style={styles.recordCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.recordTitle}>{item.name || 'İsimsiz'}</Text>
            <Text style={styles.recordSubText}>{item.email || '-'}</Text>
            <View style={styles.badgeRow}>
                <View style={[styles.badge, { backgroundColor: item.role === 'EXPERT' ? '#8b5cf622' : '#94a3b822', borderColor: item.role === 'EXPERT' ? '#8b5cf6' : '#94a3b8', borderWidth: 1 }]}>
                    <Text style={[styles.badgeText, { color: item.role === 'EXPERT' ? '#8b5cf6' : '#94a3b8' }]}>{item.role === 'EXPERT' ? 'Uzman' : 'Üye'}</Text>
                </View>
                {item.isBlocked && (
                    <View style={[styles.badge, { backgroundColor: '#ef444422', borderColor: '#ef4444', borderWidth: 1, marginLeft: 8 }]}>
                        <Text style={[styles.badgeText, { color: '#ef4444' }]}>ENGELLİ</Text>
                    </View>
                )}
                {item.role === 'EXPERT' && !item.isApproved && (
                    <View style={[styles.badge, { backgroundColor: '#f59e0b22', borderColor: '#f59e0b', borderWidth: 1, marginLeft: 8 }]}>
                        <Text style={[styles.badgeText, { color: '#f59e0b' }]}>ONAY BEKLİYOR</Text>
                    </View>
                )}
            </View>
            {item.role === 'EXPERT' && (
                <Text style={{ color: '#eab308', fontSize: 12, fontWeight: '600', marginTop: 6 }}>
                    {Number(item.ratingCount) > 0 && item.ratingAvg !== null && item.ratingAvg !== undefined
                        ? `⭐ ${Number(item.ratingAvg).toFixed(1)} (${item.ratingCount} değerlendirme)`
                        : '⭐ Henüz değerlendirme yok'}
                </Text>
            )}
    
            <View style={styles.adminActionRow}>
                {item.role === 'EXPERT' && !item.isApproved && (
                    <TouchableOpacity 
                        style={[styles.actionBtn, { backgroundColor: '#3b82f6' }]}
                        onPress={() => {
                            Alert.alert('Onay', 'Bu uzmanı onaylamak istiyor musunuz?', [
                                { text: 'Vazgeç' },
                                { text: 'Onayla', onPress: async () => {
                                    try {
                                        await apiClient.put(`/users/${item.id}/approve`, { isApproved: true });
                                        fetchData();
                                        Alert.alert('Başarılı', 'Uzman hesabı onaylandı.');
                                    } catch (e) {
                                        Alert.alert('Hata', e.response?.data?.error || 'Uzman onaylanamadı.');
                                    }
                                }}
                            ]);
                        }}
                    >
                        <Text style={styles.actionBtnText}>HESABI ONAYLA</Text>
                    </TouchableOpacity>
                )}
    
                <TouchableOpacity 
                    style={[styles.actionBtn, { backgroundColor: item.isBlocked ? '#22c55e' : '#ef4444' }]}
                    onPress={() => {
                        Alert.alert('Blok İşlemi', item.isBlocked ? 'Engeli kaldırmak istiyor musunuz?' : 'Kullanıcıyı engellemek istiyor musunuz?', [
                            { text: 'Vazgeç' },
                            { text: 'Evet', onPress: async () => {
                                try {
                                    await apiClient.put(`/admin/users/${item.id}/block`, { isBlocked: !item.isBlocked });
                                    fetchData();
                                } catch (e) {
                                    Alert.alert('Hata', e.response?.data?.error || 'İşlem yapılamadı.');
                                }
                            }}
                        ]);
                    }}
                >
                    <Text style={styles.actionBtnText}>{item.isBlocked ? 'ENGELİ KALDIR' : 'ENGELLE'}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: '#0ea5e9' }]}
                    onPress={() => navigation.navigate('UserDetail', { userId: item.id })}
                >
                    <Text style={styles.actionBtnText}>DETAY</Text>
                </TouchableOpacity>
            </View>
          </View>
        </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar hidden={true} />
      
      {/* FIXED HEADER WITH TITLE */}
      <View style={styles.stickyHeader}>
          <View style={styles.headerTopRow}>
              <View style={styles.profileSection}>
                  <View style={styles.avatarBox}>
                      <Image source={require('../../assets/logo.png')} style={styles.logoImage} resizeMode="contain" />
                  </View>
                  <View style={styles.welcomeBox}>
                      <Text style={styles.welcomeText}>Yönetici Paneli,</Text>
                      <Text style={styles.userName}>{user?.name}</Text>
                  </View>
              </View>
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                  <Text style={styles.backBtnText}>← Geri</Text>
              </TouchableOpacity>
          </View>

          <View style={styles.headerTitleRow}>
              <Text style={styles.headerTitle}>
                  {tab === 'EXPERTS' ? 'Uzman Yönetimi' :
                   tab === 'USERS' ? 'Üye Listesi' :
                   tab === 'REQUESTS' ? 'Tüm Talepler' :
                   tab === 'SUPPORT' ? 'Destek Masası' :
                   tab === 'PAYMENTS' ? 'Ödeme & Havale' :
                   tab === 'BALANCES' ? 'Bakiye & Hakediş' :
                   tab === 'DISTRICTS' ? 'İl / İlçe & Atamalar' :
                   tab === 'CLOSED_DATES' ? 'Kapalı Muayene Günleri' :
                   tab === 'INSPECTORS' ? 'Ön Ekspertiz Yetkilileri' :
                   tab === 'BRANCHES' ? 'Anlaşmalı Şubeler' :
                   tab === 'SETTINGS' ? 'Sistem Ayarları' : 'Araç Sorgulama'}
              </Text>
          </View>
      </View>

      <View style={{ flex: 1 }}>
        {tab === 'DISTRICTS' ? (
            <KeyboardAwareScrollView
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              enableOnAndroid={true}
              keyboardShouldPersistTaps="handled"
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
            >
              <View style={styles.settingGroup}>
                <Text style={styles.settingGroupTitle}>Yeni İl / İlçe Ekle</Text>
                <Text style={styles.settingHint}>Farklı bir il veya ilçe ekleyip fiyat, ön ekspertiz yetkilisi ve full ekspertiz firması atayabilirsiniz.</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingLabel}>İl *</Text>
                    <TextInput
                      style={styles.payEditorInput}
                      value={newDistrictCity}
                      onChangeText={setNewDistrictCity}
                      placeholder="Örn: Ankara"
                      placeholderTextColor="#64748b"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingLabel}>İlçe *</Text>
                    <TextInput
                      style={styles.payEditorInput}
                      value={newDistrictName}
                      onChangeText={setNewDistrictName}
                      placeholder="Örn: Çankaya"
                      placeholderTextColor="#64748b"
                    />
                  </View>
                </View>
                <Text style={styles.settingLabel}>Ön Ekspertiz Ücreti (TL) *</Text>
                <TextInput
                  style={styles.payEditorInput}
                  value={newDistrictPrice}
                  onChangeText={setNewDistrictPrice}
                  keyboardType="numeric"
                  placeholder="2000"
                  placeholderTextColor="#64748b"
                />
                <Text style={styles.settingLabel}>Atanan Ön Ekspertiz Yetkilisi (Opsiyonel)</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  <TouchableOpacity
                    style={[styles.chipBtn, newDistrictInspectorId === null && styles.chipBtnActive]}
                    onPress={() => setNewDistrictInspectorId(null)}
                  >
                    <Text style={[styles.chipBtnText, newDistrictInspectorId === null && { color: '#0f172a' }]}>Varsayılan</Text>
                  </TouchableOpacity>
                  {inspectors.filter((i) => i.isActive).map((insp) => {
                    const active = newDistrictInspectorId === insp.id;
                    return (
                      <TouchableOpacity
                        key={insp.id}
                        style={[styles.chipBtn, active && styles.chipBtnActive]}
                        onPress={() => setNewDistrictInspectorId(insp.id)}
                      >
                        <Text style={[styles.chipBtnText, active && { color: '#0f172a' }]}>{insp.name}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={styles.settingLabel}>Atanan Full Ekspertiz Firması / Şubesi (Opsiyonel)</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                  <TouchableOpacity
                    style={[styles.chipBtn, newDistrictBranchId === null && styles.chipBtnActive]}
                    onPress={() => setNewDistrictBranchId(null)}
                  >
                    <Text style={[styles.chipBtnText, newDistrictBranchId === null && { color: '#0f172a' }]}>Atama Yok</Text>
                  </TouchableOpacity>
                  {branches.filter((b) => b.isActive).map((br) => {
                    const active = newDistrictBranchId === br.id;
                    return (
                      <TouchableOpacity
                        key={br.id}
                        style={[styles.chipBtn, active && styles.chipBtnActive]}
                        onPress={() => setNewDistrictBranchId(br.id)}
                      >
                        <Text style={[styles.chipBtnText, active && { color: '#0f172a' }]} numberOfLines={1}>
                          {br.title} ({br.city})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TouchableOpacity
                  style={styles.settingSaveBtn}
                  onPress={async () => {
                    if (!newDistrictCity.trim() || !newDistrictName.trim()) {
                      Alert.alert('Hata', 'İl ve ilçe adı zorunludur.');
                      return;
                    }
                    const priceVal = Number(newDistrictPrice);
                    if (!Number.isFinite(priceVal) || priceVal <= 0) {
                      Alert.alert('Hata', 'Geçerli bir fiyat girin.');
                      return;
                    }
                    try {
                      await apiClient.post('/admin/districts', {
                        city: newDistrictCity.trim(),
                        district: newDistrictName.trim(),
                        price: priceVal,
                        inspectorId: newDistrictInspectorId,
                        partnerBranchId: newDistrictBranchId
                      });
                      setNewDistrictCity('');
                      setNewDistrictName('');
                      setNewDistrictPrice('2000');
                      setNewDistrictInspectorId(null);
                      setNewDistrictBranchId(null);
                      Alert.alert('Başarılı', 'İl / ilçe eklendi.');
                      fetchData();
                    } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Eklenemedi.'); }
                  }}
                >
                  <Text style={styles.settingSaveBtnText}>İl / İlçe Ekle</Text>
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.searchInputStandalone}
                placeholder="İl veya ilçe ara... (örn. Ankara, Kadıköy)"
                placeholderTextColor="#94a3b8"
                value={districtFilter}
                onChangeText={setDistrictFilter}
              />
              {loading ? <ActivityIndicator size="large" color="#38bdf8" style={{ marginTop: 30 }} /> : (
                districts
                  .filter((d) => {
                    const q = districtFilter.trim().toLocaleLowerCase('tr-TR');
                    if (!q) return true;
                    return d.district.toLocaleLowerCase('tr-TR').includes(q) || d.city.toLocaleLowerCase('tr-TR').includes(q);
                  })
                  .map((item) => {
                    const expanded = expandedDistrictId === item.id;
                    const draftInspId = districtInspectorDrafts[item.id] ?? null;
                    const draftBranchId = districtBranchDrafts[item.id] ?? null;
                    return (
                    <View key={item.id} style={[styles.recordCard, { flexDirection: 'column', alignItems: 'stretch', borderLeftColor: item.isActive ? '#06b6d4' : '#64748b' }]}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                        <View style={{ flex: 1, marginRight: 8 }}>
                          <Text style={styles.recordTitle}>{item.city} / {item.district}</Text>
                          <Text style={styles.recordSubText}>Mevcut Fiyat: {item.price} ₺</Text>
                          <Text style={[styles.recordSubText, { color: '#a78bfa', marginTop: 3 }]}>
                            👨‍🔧 Yetkili: {item.inspector?.name || 'Genel Varsayılan'}
                          </Text>
                          <Text style={[styles.recordSubText, { color: '#2dd4bf', marginTop: 2 }]}>
                            🏢 Full Ekspertiz: {item.partnerBranch ? `${item.partnerBranch.title} (${item.partnerBranch.district})` : 'Atanmadı'}
                          </Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.badge, { backgroundColor: item.isActive ? '#052e16' : '#450a0a', borderColor: item.isActive ? '#22c55e' : '#ef4444', borderWidth: 1 }]}
                          onPress={async () => {
                            try {
                              await apiClient.put(`/admin/districts/${item.id}`, { isActive: !item.isActive });
                              fetchData();
                            } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Durum güncellenemedi.'); }
                          }}
                        >
                          <Text style={[styles.badgeText, { color: item.isActive ? '#4ade80' : '#f87171' }]}>
                            {item.isActive ? 'AKTİF' : 'PASİF'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                        <TextInput
                          style={[styles.payEditorInput, { flex: 1, marginBottom: 0 }]}
                          value={districtDrafts[item.id] ?? String(item.price)}
                          onChangeText={(v) => setDistrictDrafts((prev) => ({ ...prev, [item.id]: v }))}
                          keyboardType="numeric"
                          placeholder="Fiyat (TL)"
                          placeholderTextColor="#64748b"
                        />
                        <TouchableOpacity
                          style={styles.approveBtn}
                          onPress={async () => {
                            const val = Number(districtDrafts[item.id]);
                            if (!Number.isFinite(val) || val <= 0) {
                              Alert.alert('Hata', 'Geçerli bir fiyat girin.');
                              return;
                            }
                            try {
                              await apiClient.put(`/admin/districts/${item.id}`, {
                                price: val,
                                inspectorId: draftInspId,
                                partnerBranchId: draftBranchId
                              });
                              Alert.alert('Başarılı', `${item.city} / ${item.district} güncellendi.`);
                              fetchData();
                            } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Güncellenemedi.'); }
                          }}
                        >
                          <Text style={styles.approveBtnText}>KAYDET</Text>
                        </TouchableOpacity>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                        <TouchableOpacity
                          style={[styles.actionBtn, { backgroundColor: '#334155' }]}
                          onPress={() => setExpandedDistrictId(expanded ? null : item.id)}
                        >
                          <Text style={styles.actionBtnText}>{expanded ? 'ATAMA GİZLE ▲' : 'YETKİLİ & FİRMA ATA ▼'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.actionBtn, { backgroundColor: '#ef4444', flex: 0.45 }]}
                          onPress={() => Alert.alert('İl / İlçe Sil', `${item.city} / ${item.district} silinsin mi?`, [
                            { text: 'Vazgeç' },
                            { text: 'Sil', style: 'destructive', onPress: async () => {
                              try {
                                await apiClient.delete(`/admin/districts/${item.id}`);
                                fetchData();
                              } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Silinemedi.'); }
                            }}
                          ])}
                        >
                          <Text style={styles.actionBtnText}>SİL</Text>
                        </TouchableOpacity>
                      </View>

                      {expanded && (
                        <View style={styles.payEditor}>
                          <Text style={styles.payEditorLabel}>Ön Ekspertiz Yetkilisi</Text>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                            <TouchableOpacity
                              style={[styles.chipBtn, draftInspId === null && styles.chipBtnActive]}
                              onPress={() => setDistrictInspectorDrafts((p) => ({ ...p, [item.id]: null }))}
                            >
                              <Text style={[styles.chipBtnText, draftInspId === null && { color: '#0f172a' }]}>Genel Varsayılan</Text>
                            </TouchableOpacity>
                            {inspectors.filter((i) => i.isActive).map((insp) => {
                              const active = draftInspId === insp.id;
                              return (
                                <TouchableOpacity
                                  key={insp.id}
                                  style={[styles.chipBtn, active && styles.chipBtnActive]}
                                  onPress={() => setDistrictInspectorDrafts((p) => ({ ...p, [item.id]: insp.id }))}
                                >
                                  <Text style={[styles.chipBtnText, active && { color: '#0f172a' }]}>{insp.name}</Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>

                          <Text style={styles.payEditorLabel}>Full Ekspertiz Firması / Şubesi</Text>
                          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                            <TouchableOpacity
                              style={[styles.chipBtn, draftBranchId === null && styles.chipBtnActive]}
                              onPress={() => setDistrictBranchDrafts((p) => ({ ...p, [item.id]: null }))}
                            >
                              <Text style={[styles.chipBtnText, draftBranchId === null && { color: '#0f172a' }]}>Atama Yok</Text>
                            </TouchableOpacity>
                            {branches.filter((b) => b.isActive).map((br) => {
                              const active = draftBranchId === br.id;
                              return (
                                <TouchableOpacity
                                  key={br.id}
                                  style={[styles.chipBtn, active && styles.chipBtnActive]}
                                  onPress={() => setDistrictBranchDrafts((p) => ({ ...p, [item.id]: br.id }))}
                                >
                                  <Text style={[styles.chipBtnText, active && { color: '#0f172a' }]} numberOfLines={1}>
                                    {br.title} ({br.city})
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>

                          <TouchableOpacity
                            style={styles.settingSaveBtn}
                            onPress={async () => {
                              try {
                                await apiClient.put(`/admin/districts/${item.id}`, {
                                  inspectorId: draftInspId,
                                  partnerBranchId: draftBranchId
                                });
                                Alert.alert('Başarılı', `${item.city} / ${item.district} atamaları kaydedildi.`);
                                setExpandedDistrictId(null);
                                fetchData();
                              } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Kaydedilemedi.'); }
                            }}
                          >
                            <Text style={styles.settingSaveBtnText}>Atamaları Kaydet</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                    );
                  })
              )}
            </KeyboardAwareScrollView>
        ) : tab === 'CLOSED_DATES' ? (
            <KeyboardAwareScrollView
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              enableOnAndroid={true}
              keyboardShouldPersistTaps="handled"
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
            >
              <View style={styles.settingGroup}>
                <Text style={styles.settingGroupTitle}>Acil Durum — Muayene Günü Kapat</Text>
                <Text style={styles.settingHint}>Aşağıdaki hafta sonu günlerinden seçebilir veya YYYY-AA-GG formatında tarih girebilirsiniz.</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                  {upcomingWeekends.slice(0, 12).map((d) => {
                    const selected = newClosedDate === d.date;
                    return (
                      <TouchableOpacity
                        key={d.date}
                        style={[
                          styles.chipBtn,
                          selected && styles.chipBtnActive,
                          d.isClosed && { borderColor: '#ef4444', opacity: 0.7 }
                        ]}
                        onPress={() => setNewClosedDate(d.date)}
                      >
                        <Text style={[styles.chipBtnText, selected && { color: '#0f172a' }]}>
                          {d.date} ({d.dayName.slice(0, 3)})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <Text style={styles.settingLabel}>Tarih (YYYY-AA-GG)</Text>
                <TextInput
                  style={styles.payEditorInput}
                  value={newClosedDate}
                  onChangeText={setNewClosedDate}
                  placeholder="Örn: 2027-01-09"
                  placeholderTextColor="#64748b"
                />
                <Text style={styles.settingLabel}>Kapatma Nedeni (Opsiyonel)</Text>
                <TextInput
                  style={styles.payEditorInput}
                  value={newClosedReason}
                  onChangeText={setNewClosedReason}
                  placeholder="Örn: Acil durum / hava muhalefeti"
                  placeholderTextColor="#64748b"
                />
                <TouchableOpacity
                  style={[styles.settingSaveBtn, { backgroundColor: '#f97316' }]}
                  onPress={async () => {
                    if (!newClosedDate.trim()) {
                      Alert.alert('Hata', 'Lütfen kapatılacak hafta sonu tarihini seçin.');
                      return;
                    }
                    try {
                      await apiClient.post('/admin/closed-dates', { date: newClosedDate.trim(), reason: newClosedReason.trim() });
                      setNewClosedDate('');
                      setNewClosedReason('');
                      Alert.alert('Başarılı', 'Seçilen muayene günü kapatıldı.');
                      fetchData();
                    } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Gün kapatılamadı.'); }
                  }}
                >
                  <Text style={[styles.settingSaveBtnText, { color: '#fff' }]}>Günü Kapat</Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.settingGroupTitle, { marginBottom: 10 }]}>Kapalı Günler ({closedDates.length})</Text>
              {closedDates.length === 0 ? (
                <Text style={styles.emptyBalanceText}>Şu an kapatılmış bir muayene günü yok.</Text>
              ) : (
                closedDates.map((item) => (
                  <View key={item.id} style={[styles.recordCard, { borderLeftColor: '#ef4444' }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.recordTitle}>🚫 {item.date}</Text>
                      <Text style={styles.recordSubText}>{item.reason || 'Acil durum / kapalı'}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.approveBtn}
                      onPress={async () => {
                        try {
                          await apiClient.delete(`/admin/closed-dates/${item.id}`);
                          fetchData();
                        } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'İşlem yapılamadı.'); }
                      }}
                    >
                      <Text style={styles.approveBtnText}>TEKRAR AÇ</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </KeyboardAwareScrollView>
        ) : tab === 'INSPECTORS' ? (
            <KeyboardAwareScrollView
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              enableOnAndroid={true}
              keyboardShouldPersistTaps="handled"
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
            >
              <View style={styles.settingGroup}>
                <Text style={styles.settingGroupTitle}>Yeni Ön Ekspertiz Yetkilisi Ekle</Text>
                <Text style={styles.settingLabel}>Ad Soyad *</Text>
                <TextInput
                  style={styles.payEditorInput}
                  value={newInspectorName}
                  onChangeText={setNewInspectorName}
                  placeholder="Örn: Ahmet Yılmaz"
                  placeholderTextColor="#64748b"
                />
                <Text style={styles.settingLabel}>Telefon (Opsiyonel)</Text>
                <TextInput
                  style={styles.payEditorInput}
                  value={newInspectorPhone}
                  onChangeText={setNewInspectorPhone}
                  placeholder="05XX XXX XX XX"
                  placeholderTextColor="#64748b"
                  keyboardType="phone-pad"
                />
                <TouchableOpacity
                  style={styles.settingSaveBtn}
                  onPress={async () => {
                    if (!newInspectorName.trim()) {
                      Alert.alert('Hata', 'Yetkili adı soyadı zorunludur.');
                      return;
                    }
                    try {
                      await apiClient.post('/admin/inspectors', {
                        name: newInspectorName.trim(),
                        phone: newInspectorPhone.trim() || undefined
                      });
                      setNewInspectorName('');
                      setNewInspectorPhone('');
                      Alert.alert('Başarılı', 'Ön ekspertiz yetkilisi eklendi.');
                      fetchData();
                    } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Eklenemedi.'); }
                  }}
                >
                  <Text style={styles.settingSaveBtnText}>Yetkili Ekle</Text>
                </TouchableOpacity>
              </View>

              {inspectors.map((item) => (
                <View key={item.id} style={[styles.recordCard, { flexDirection: 'column', alignItems: 'stretch', borderLeftColor: item.isDefault ? '#a855f7' : '#38bdf8' }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Text style={styles.recordTitle}>👨‍🔧 {item.name}</Text>
                      <Text style={styles.recordSubText}>{item.phone || 'Telefon belirtilmedi'}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {item.isDefault && (
                        <View style={[styles.badge, { backgroundColor: '#3b0764', borderColor: '#a855f7', borderWidth: 1 }]}>
                          <Text style={[styles.badgeText, { color: '#d8b4fe' }]}>VARSAYILAN</Text>
                        </View>
                      )}
                      <View style={[styles.badge, { backgroundColor: item.isActive ? '#052e16' : '#450a0a', borderColor: item.isActive ? '#22c55e' : '#ef4444', borderWidth: 1 }]}>
                        <Text style={[styles.badgeText, { color: item.isActive ? '#4ade80' : '#f87171' }]}>{item.isActive ? 'AKTİF' : 'PASİF'}</Text>
                      </View>
                    </View>
                  </View>
                  <View style={styles.adminActionRow}>
                    {!item.isDefault && (
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: '#a855f7' }]}
                        onPress={async () => {
                          try {
                            await apiClient.put(`/admin/inspectors/${item.id}`, { isDefault: true, isActive: true });
                            fetchData();
                          } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Güncellenemedi.'); }
                        }}
                      >
                        <Text style={styles.actionBtnText}>VARSAYILAN YAP</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: item.isActive ? '#f59e0b' : '#22c55e' }]}
                      onPress={async () => {
                        try {
                          await apiClient.put(`/admin/inspectors/${item.id}`, { isActive: !item.isActive });
                          fetchData();
                        } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Güncellenemedi.'); }
                      }}
                    >
                      <Text style={styles.actionBtnText}>{item.isActive ? 'PASİFE AL' : 'AKTİF ET'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#ef4444' }]}
                      onPress={() => Alert.alert('Yetkiliyi Sil', `${item.name} silinsin mi?`, [
                        { text: 'Vazgeç' },
                        { text: 'Sil', style: 'destructive', onPress: async () => {
                          try {
                            await apiClient.delete(`/admin/inspectors/${item.id}`);
                            fetchData();
                          } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Silinemedi.'); }
                        }}
                      ])}
                    >
                      <Text style={styles.actionBtnText}>SİL</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </KeyboardAwareScrollView>
        ) : tab === 'BRANCHES' ? (
            <KeyboardAwareScrollView
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              enableOnAndroid={true}
              keyboardShouldPersistTaps="handled"
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
            >
              <View style={styles.settingGroup}>
                <Text style={styles.settingGroupTitle}>
                  {editingBranchId ? 'Anlaşmalı Şubeyi Düzenle' : 'Yeni Anlaşmalı Şube / Firma Ekle'}
                </Text>
                <Text style={styles.settingLabel}>Ünvan *</Text>
                <TextInput
                  style={styles.payEditorInput}
                  value={branchForm.title}
                  onChangeText={(v) => setBranchForm((p) => ({ ...p, title: v }))}
                  placeholder="Örn: Kadıköy Hayrını Gör Oto Ekspertiz"
                  placeholderTextColor="#64748b"
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingLabel}>İl *</Text>
                    <TextInput
                      style={styles.payEditorInput}
                      value={branchForm.city}
                      onChangeText={(v) => setBranchForm((p) => ({ ...p, city: v }))}
                      placeholder="İstanbul"
                      placeholderTextColor="#64748b"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingLabel}>İlçe *</Text>
                    <TextInput
                      style={styles.payEditorInput}
                      value={branchForm.district}
                      onChangeText={(v) => setBranchForm((p) => ({ ...p, district: v }))}
                      placeholder="Örn: Bağcılar"
                      placeholderTextColor="#64748b"
                    />
                  </View>
                </View>
                <Text style={styles.settingLabel}>Adres *</Text>
                <TextInput
                  style={styles.payEditorInput}
                  value={branchForm.address}
                  onChangeText={(v) => setBranchForm((p) => ({ ...p, address: v }))}
                  placeholder="Açık adres..."
                  placeholderTextColor="#64748b"
                  multiline
                />
                <Text style={styles.settingLabel}>Telefon</Text>
                <TextInput
                  style={styles.payEditorInput}
                  value={branchForm.phone}
                  onChangeText={(v) => setBranchForm((p) => ({ ...p, phone: v }))}
                  placeholder="0850 / 05XX..."
                  placeholderTextColor="#64748b"
                  keyboardType="phone-pad"
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {editingBranchId && (
                    <TouchableOpacity
                      style={[styles.payEditorCancel, { flex: 1 }]}
                      onPress={() => {
                        setEditingBranchId(null);
                        setBranchForm({ title: '', city: 'İstanbul', district: '', address: '', phone: '' });
                      }}
                    >
                      <Text style={styles.payEditorCancelText}>Vazgeç</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.settingSaveBtn, { flex: 2 }]}
                    onPress={async () => {
                      if (!branchForm.title.trim() || !branchForm.district.trim() || !branchForm.address.trim()) {
                        Alert.alert('Hata', 'Ünvan, ilçe ve adres zorunludur.');
                        return;
                      }
                      try {
                        if (editingBranchId) {
                          await apiClient.put(`/admin/branches/${editingBranchId}`, branchForm);
                          Alert.alert('Başarılı', 'Şube güncellendi.');
                        } else {
                          await apiClient.post('/admin/branches', branchForm);
                          Alert.alert('Başarılı', 'Anlaşmalı şube eklendi.');
                        }
                        setEditingBranchId(null);
                        setBranchForm({ title: '', city: 'İstanbul', district: '', address: '', phone: '' });
                        fetchData();
                      } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Kaydedilemedi.'); }
                    }}
                  >
                    <Text style={styles.settingSaveBtnText}>{editingBranchId ? 'Güncelle' : 'Şube Ekle'}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <Text style={[styles.settingGroupTitle, { marginBottom: 10 }]}>Kayıtlı Şubeler ({branches.length})</Text>
              {branches.map((item) => (
                <View key={item.id} style={[styles.recordCard, { flexDirection: 'column', alignItems: 'stretch', borderLeftColor: item.isActive ? '#14b8a6' : '#64748b' }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={styles.recordTitle}>🏢 {item.title}</Text>
                      <Text style={[styles.recordSubText, { color: '#38bdf8', fontWeight: 'bold' }]}>{item.city} / {item.district}</Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: item.isActive ? '#052e16' : '#450a0a', borderColor: item.isActive ? '#22c55e' : '#ef4444', borderWidth: 1 }]}>
                      <Text style={[styles.badgeText, { color: item.isActive ? '#4ade80' : '#f87171' }]}>{item.isActive ? 'AKTİF' : 'PASİF'}</Text>
                    </View>
                  </View>
                  <Text style={[styles.recordSubText, { marginTop: 6 }]}>{item.address}</Text>
                  {item.phone ? <Text style={[styles.recordSubText, { color: '#e2e8f0', marginTop: 4 }]}>📞 {item.phone}</Text> : null}
                  <View style={styles.adminActionRow}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#0ea5e9' }]}
                      onPress={() => {
                        setEditingBranchId(item.id);
                        setBranchForm({
                          title: item.title || '',
                          city: item.city || 'İstanbul',
                          district: item.district || '',
                          address: item.address || '',
                          phone: item.phone || ''
                        });
                      }}
                    >
                      <Text style={styles.actionBtnText}>DÜZENLE</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: item.isActive ? '#f59e0b' : '#22c55e' }]}
                      onPress={async () => {
                        try {
                          await apiClient.put(`/admin/branches/${item.id}`, { isActive: !item.isActive });
                          fetchData();
                        } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Güncellenemedi.'); }
                      }}
                    >
                      <Text style={styles.actionBtnText}>{item.isActive ? 'PASİFE AL' : 'AKTİF ET'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#ef4444' }]}
                      onPress={() => Alert.alert('Şubeyi Sil', `${item.title} silinsin mi?`, [
                        { text: 'Vazgeç' },
                        { text: 'Sil', style: 'destructive', onPress: async () => {
                          try {
                            await apiClient.delete(`/admin/branches/${item.id}`);
                            fetchData();
                          } catch (e) { Alert.alert('Hata', e.response?.data?.error || 'Silinemedi.'); }
                        }}
                      ])}
                    >
                      <Text style={styles.actionBtnText}>SİL</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </KeyboardAwareScrollView>
        ) : tab === 'SETTINGS' ? (
            <KeyboardAwareScrollView 
              contentContainerStyle={styles.listContent} 
              showsVerticalScrollIndicator={false}
              enableOnAndroid={true}
              extraScrollHeight={Platform.OS === 'ios' ? 80 : 120}
              keyboardShouldPersistTaps="handled"
            >
                <View style={styles.settingGroup}>
                    <Text style={styles.settingLabel}>Abonelik Ücreti (Uzmanlar için, TL)</Text>
                    <TextInput 
                        style={styles.settingInput} 
                        value={settings.subscription_fee} 
                        onChangeText={(v) => setSettings({...settings, subscription_fee: v})}
                        keyboardType="numeric"
                    />
                    <TouchableOpacity style={styles.settingSaveBtn} onPress={() => updateSetting('subscription_fee', settings.subscription_fee)}>
                        <Text style={styles.settingSaveBtnText}>Güncelle</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.settingGroup}>
                    <Text style={styles.settingLabel}>Ön Ekspertiz Ücreti (Araç Sahibinden Alınır, TL)</Text>
                    <TextInput 
                        style={styles.settingInput} 
                        value={settings.pre_expertise_fee} 
                        onChangeText={(v) => setSettings({...settings, pre_expertise_fee: v})}
                        keyboardType="numeric"
                    />
                    <TouchableOpacity style={styles.settingSaveBtn} onPress={() => updateSetting('pre_expertise_fee', settings.pre_expertise_fee)}>
                        <Text style={styles.settingSaveBtnText}>Güncelle</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.settingGroup}>
                    <Text style={styles.settingLabel}>Detaylı Ekspertiz Ücreti (Araç Sahibinden Alınır, TL)</Text>
                    <TextInput 
                        style={styles.settingInput} 
                        value={settings.detailed_expertise_fee} 
                        onChangeText={(v) => setSettings({...settings, detailed_expertise_fee: v})}
                        keyboardType="numeric"
                    />
                    <TouchableOpacity style={styles.settingSaveBtn} onPress={() => updateSetting('detailed_expertise_fee', settings.detailed_expertise_fee)}>
                        <Text style={styles.settingSaveBtnText}>Güncelle</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.settingGroup}>
                    <Text style={styles.settingLabel}>Ön Ekspertiz Hakedişi (Firmaya Havale Edilen, TL)</Text>
                    <TextInput 
                        style={styles.settingInput} 
                        value={settings.expert_payout_pre} 
                        onChangeText={(v) => setSettings({...settings, expert_payout_pre: v})}
                        keyboardType="numeric"
                    />
                    <TouchableOpacity style={styles.settingSaveBtn} onPress={() => updateSetting('expert_payout_pre', settings.expert_payout_pre)}>
                        <Text style={styles.settingSaveBtnText}>Güncelle</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.settingGroup}>
                    <Text style={styles.settingLabel}>Detaylı Ekspertiz Hakedişi (Firmaya Havale Edilen, TL)</Text>
                    <TextInput 
                        style={styles.settingInput} 
                        value={settings.expert_payout_detailed} 
                        onChangeText={(v) => setSettings({...settings, expert_payout_detailed: v})}
                        keyboardType="numeric"
                    />
                    <TouchableOpacity style={styles.settingSaveBtn} onPress={() => updateSetting('expert_payout_detailed', settings.expert_payout_detailed)}>
                        <Text style={styles.settingSaveBtnText}>Güncelle</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.settingGroup}>
                    <Text style={styles.settingLabel}>Banka Havale Unvanı</Text>
                    <TextInput 
                        style={styles.settingInput} 
                        value={settings.bank_title} 
                        onChangeText={(v) => setSettings({...settings, bank_title: v})}
                    />
                    <TouchableOpacity style={styles.settingSaveBtn} onPress={() => updateSetting('bank_title', settings.bank_title)}>
                        <Text style={styles.settingSaveBtnText}>Güncelle</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.settingGroup}>
                    <Text style={styles.settingLabel}>IBAN Adresi</Text>
                    <TextInput 
                        style={styles.settingInput} 
                        value={settings.bank_iban} 
                        onChangeText={(v) => setSettings({...settings, bank_iban: v})}
                    />
                    <TouchableOpacity style={styles.settingSaveBtn} onPress={() => updateSetting('bank_iban', settings.bank_iban)}>
                        <Text style={styles.settingSaveBtnText}>Güncelle</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.settingGroup}>
                    <Text style={styles.settingGroupTitle}>Kabul ve Beyan Formları (Sürüm: {declarations.version})</Text>
                    <Text style={styles.settingHint}>
                        Form metinlerini düzenleyip kaydettiğinizde sürüm otomatik olarak artar. Yeni kayıt olan kullanıcılar güncel metni görür ve bu sürümü kabul etmiş olarak kaydedilir.
                    </Text>

                    <Text style={styles.settingLabel}>Araç Sahibi Kabul ve Beyan Formu Başlığı</Text>
                    <TextInput
                        style={styles.settingInput}
                        value={declarations.buyerTitle}
                        onChangeText={(v) => setDeclarations({...declarations, buyerTitle: v})}
                    />

                    <Text style={styles.settingLabel}>Araç Sahibi Kabul ve Beyan Formu Metni</Text>
                    <TextInput
                        style={[styles.settingInput, styles.declarationTextInput]}
                        value={declarations.buyerText}
                        onChangeText={(v) => setDeclarations({...declarations, buyerText: v})}
                        multiline
                        textAlignVertical="top"
                    />

                    <Text style={styles.settingLabel}>Ekspertiz Firması Kabul ve Beyan Formu Başlığı</Text>
                    <TextInput
                        style={styles.settingInput}
                        value={declarations.expertTitle}
                        onChangeText={(v) => setDeclarations({...declarations, expertTitle: v})}
                    />

                    <Text style={styles.settingLabel}>Ekspertiz Firması Kabul ve Beyan Formu Metni</Text>
                    <TextInput
                        style={[styles.settingInput, styles.declarationTextInput]}
                        value={declarations.expertText}
                        onChangeText={(v) => setDeclarations({...declarations, expertText: v})}
                        multiline
                        textAlignVertical="top"
                    />

                    <TouchableOpacity
                        style={[styles.settingSaveBtn, savingDeclarations && { opacity: 0.7 }]}
                        onPress={saveDeclarations}
                        disabled={savingDeclarations}
                    >
                        <Text style={styles.settingSaveBtnText}>
                            {savingDeclarations ? 'Kaydediliyor...' : 'Beyan Formlarını Kaydet'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </KeyboardAwareScrollView>
        ) : (
            <>
                {tab === 'BALANCES' && (
                    <View style={styles.filterRow}>
                        <TouchableOpacity
                            style={[styles.filterBtn, balanceFilter === 'PENDING' && styles.filterBtnActive]}
                            onPress={() => { setPayEditId(null); setBalanceFilter('PENDING'); }}
                        >
                            <Text style={[styles.filterBtnText, balanceFilter === 'PENDING' && styles.filterBtnTextActive]}>⏳ Bakiye Bekleyenler</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.filterBtn, balanceFilter === 'PAID' && styles.filterBtnActiveGreen]}
                            onPress={() => { setPayEditId(null); setBalanceFilter('PAID'); }}
                        >
                            <Text style={[styles.filterBtnText, balanceFilter === 'PAID' && styles.filterBtnTextActive]}>✅ Bakiyesi Ödenenler</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {(tab === 'REQUESTS' || tab === 'VEHICLE_SEARCH') && (
                    <View style={styles.searchSection}>
                        <TextInput 
                            style={styles.searchInput}
                            placeholder="Plaka / Şase No / İsim..."
                            placeholderTextColor="#94a3b8"
                            value={tab === 'VEHICLE_SEARCH' ? vehicleSearchQuery : searchQuery}
                            onChangeText={tab === 'VEHICLE_SEARCH' ? setVehicleSearchQuery : setSearchQuery}
                        />
                        <TouchableOpacity style={styles.searchActionBtn} onPress={fetchData}>
                            <Text style={styles.searchActionBtnText}>ARA</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {loading ? <ActivityIndicator size="large" color="#38bdf8" style={{ marginTop: 50 }} /> : (
                    <FlatList
                        data={
                            tab === 'EXPERTS' ? expertUsers : 
                            tab === 'USERS' ? normalUsers : 
                            tab === 'REQUESTS' ? expertiseRequests : 
                            tab === 'SUPPORT' ? supportRequests : 
                            tab === 'PAYMENTS' ? payments : 
                            tab === 'BALANCES' ? balances : vehicleResults
                        }
                        keyExtractor={(item, index) => (item?.id ? item.id.toString() : index.toString())}
                        renderItem={
                            tab === 'PAYMENTS' ? renderPaymentItem : 
                            tab === 'BALANCES' ? renderBalanceItem :
                            (tab === 'SUPPORT' ? renderSupportItem : 
                            (tab === 'REQUESTS' || tab === 'VEHICLE_SEARCH' ? renderRequestItem : renderUserItem))
                        }
                        contentContainerStyle={styles.listContent}
                        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={
                            tab === 'BALANCES' ? (
                                <Text style={styles.emptyBalanceText}>
                                    {balanceFilter === 'PENDING' ? 'Bakiye bekleyen kayıt bulunmuyor.' : 'Henüz ödenmiş bakiye kaydı bulunmuyor.'}
                                </Text>
                            ) : null
                        }
                    />
                )}
            </>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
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
    borderColor: '#8b5cf6', 
    elevation: 8, 
    overflow: 'hidden' 
  },
  logoImage: { width: '85%', height: '85%' },
  welcomeBox: { marginLeft: 16 },
  welcomeText: { color: '#94a3b8', fontSize: 13 },
  userName: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  backBtn: { padding: 10 },
  backBtnText: { color: '#38bdf8', fontWeight: 'bold', fontSize: 15 },
  headerTitleRow: { marginTop: 5 },
  headerTitle: { fontSize: 22, color: '#38bdf8', fontWeight: 'bold' },
  listContent: { padding: 20 },
  recordCard: { backgroundColor: '#1e293b', borderRadius: 16, padding: 16, marginBottom: 12, borderLeftWidth: 4, borderLeftColor: '#38bdf8', flexDirection: 'row', alignItems: 'center' },
  recordTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  recordSubText: { color: '#94a3b8', fontSize: 13 },
  badgeRow: { flexDirection: 'row', marginTop: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  badgeText: { fontWeight: 'bold', fontSize: 11 },
  dateText: { color: '#475569', fontSize: 10 },
  approveBtn: { backgroundColor: '#22c55e', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 10 },
  approveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  searchSection: { flexDirection: 'row', padding: 20, gap: 10 },
  searchInput: { flex: 1, backgroundColor: '#1e293b', borderRadius: 12, paddingHorizontal: 16, color: '#fff', borderWidth: 1, borderColor: '#334155' },
  searchActionBtn: { backgroundColor: '#38bdf8', borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' },
  searchActionBtnText: { color: '#0f172a', fontWeight: 'bold' },
  settingGroup: { backgroundColor: '#1e293b', padding: 20, borderRadius: 20, marginBottom: 16, borderWidth: 1, borderColor: '#334155' },
  settingGroupTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginBottom: 6 },
  settingHint: { color: '#94a3b8', fontSize: 12, lineHeight: 18, marginBottom: 16 },
  declarationTextInput: { fontSize: 13, fontWeight: 'normal', minHeight: 220, lineHeight: 19 },
  settingLabel: { color: '#94a3b8', fontSize: 13, marginBottom: 10, fontWeight: 'bold' },
  settingInput: { backgroundColor: '#0f172a', padding: 15, borderRadius: 12, color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 15 },
  settingSaveBtn: { backgroundColor: '#38bdf8', padding: 15, borderRadius: 12, alignItems: 'center' },
  settingSaveBtnText: { color: '#0f172a', fontWeight: 'bold' },
  adminActionRow: { flexDirection: 'row', gap: 10, marginTop: 15 },
  actionBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center', elevation: 4 },
  actionBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 11 },
  purposeBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, marginBottom: 6 },
  purposeBadgeText: { fontWeight: 'bold', fontSize: 10 },
  rejectSmallBtn: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#ef4444', paddingHorizontal: 15, paddingVertical: 9, borderRadius: 10 },
  rejectSmallBtnText: { color: '#ef4444', fontWeight: 'bold', fontSize: 12 },
  filterRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 },
  filterBtn: { flex: 1, backgroundColor: '#1e293b', borderRadius: 12, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: '#334155' },
  filterBtnActive: { backgroundColor: '#452a00', borderColor: '#eab308' },
  filterBtnActiveGreen: { backgroundColor: '#052e16', borderColor: '#22c55e' },
  filterBtnText: { color: '#94a3b8', fontWeight: 'bold', fontSize: 12 },
  filterBtnTextActive: { color: '#fff' },
  emptyBalanceText: { color: '#64748b', textAlign: 'center', marginTop: 40, fontSize: 14 },
  paidInfoBox: { backgroundColor: '#052e16', borderRadius: 10, padding: 10, marginTop: 10, borderWidth: 1, borderColor: '#22c55e' },
  paidInfoText: { color: '#4ade80', fontSize: 12, fontWeight: 'bold' },
  paidInfoNote: { color: '#86efac', fontSize: 12, marginTop: 4 },
  payBalanceBtn: { backgroundColor: '#22c55e', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 12 },
  payBalanceBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  payEditor: { backgroundColor: '#0f172a', borderRadius: 12, padding: 14, marginTop: 12, borderWidth: 1, borderColor: '#334155' },
  payEditorLabel: { color: '#94a3b8', fontSize: 12, fontWeight: 'bold', marginBottom: 6 },
  payEditorInput: { backgroundColor: '#1e293b', borderRadius: 10, padding: 12, color: '#fff', fontSize: 15, marginBottom: 12, borderWidth: 1, borderColor: '#334155' },
  payEditorCancel: { flex: 1, backgroundColor: '#334155', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  payEditorCancelText: { color: '#e2e8f0', fontWeight: 'bold', fontSize: 13 },
  payEditorConfirm: { flex: 2, backgroundColor: '#22c55e', borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  payEditorConfirmText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  searchInputStandalone: { backgroundColor: '#1e293b', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, color: '#fff', borderWidth: 1, borderColor: '#334155', marginBottom: 14 },
  chipBtn: { backgroundColor: '#0f172a', borderRadius: 10, borderWidth: 1, borderColor: '#334155', paddingHorizontal: 10, paddingVertical: 7 },
  chipBtnActive: { backgroundColor: '#f97316', borderColor: '#f97316' },
  chipBtnText: { color: '#e2e8f0', fontSize: 11, fontWeight: '600' },
});

export default AdminDashboardScreen;
