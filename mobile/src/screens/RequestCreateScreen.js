import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { StatusBar } from 'expo-status-bar';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';

const SUPPORTED_CITY = 'İstanbul';

const formatDisplayDate = (dateStr) => {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
  const [y, m, d] = dateStr.split('-');
  return `${d}.${m}.${y}`;
};

const RequestCreateScreen = ({ navigation }) => {
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [vehicleUrl, setVehicleUrl] = useState('');
  const [plate, setPlate] = useState('');
  const [chassisNumber, setChassisNumber] = useState('');

  // İl / ilçe ve fiyatlar
  const [cities, setCities] = useState([SUPPORTED_CITY]);
  const [selectedCity, setSelectedCity] = useState(SUPPORTED_CITY);
  const [districts, setDistricts] = useState([]);
  const [districtSearch, setDistrictSearch] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState(null);
  const [showDistrictList, setShowDistrictList] = useState(false);

  // Hafta sonu randevu günleri & 2 saatlik slotlar
  const [availabilityDays, setAvailabilityDays] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState(null);

  // Ön ekspertiz yetkilisi (varsayılan: Burhan Fidan)
  const [defaultInspector, setDefaultInspector] = useState(null);

  const [loadingBooking, setLoadingBooking] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadBookingData = async (cityOverride) => {
    const targetCity = cityOverride || selectedCity || SUPPORTED_CITY;
    try {
      const [distRes, availRes, inspRes] = await Promise.allSettled([
        apiClient.get('/settings/districts', { params: { city: targetCity } }),
        apiClient.get('/settings/availability', { params: { days: 42 } }),
        apiClient.get('/settings/inspectors'),
      ]);

      if (distRes.status === 'fulfilled') {
        const apiCities = distRes.value.data?.cities;
        if (Array.isArray(apiCities) && apiCities.length > 0) {
          setCities(apiCities);
        }
        const resolvedCity = distRes.value.data?.city || targetCity;
        setSelectedCity(resolvedCity);
        const list = distRes.value.data?.districts || [];
        setDistricts(list);
      }

      if (availRes.status === 'fulfilled') {
        const days = availRes.value.data?.days || [];
        setAvailabilityDays(days);
        if (selectedDate) {
          const stillValid = days.find((d) => d.date === selectedDate && !d.isClosed && !d.isFull);
          if (!stillValid) {
            setSelectedDate(null);
            setSelectedSlot(null);
          }
        }
      }

      if (inspRes.status === 'fulfilled') {
        const inspectors = Array.isArray(inspRes.value.data) ? inspRes.value.data : [];
        const def = inspectors.find((i) => i.isDefault) || inspectors[0] || null;
        setDefaultInspector(def);
      }
    } catch (error) {
      console.error('loadBookingData error', error);
    } finally {
      setLoadingBooking(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadBookingData();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadBookingData();
  };

  const filteredDistricts = useMemo(() => {
    const q = districtSearch.trim().toLocaleLowerCase('tr-TR');
    if (!q) return districts;
    return districts.filter((d) => d.district.toLocaleLowerCase('tr-TR').includes(q));
  }, [districts, districtSearch]);

  const selectedDayObj = useMemo(
    () => availabilityDays.find((d) => d.date === selectedDate) || null,
    [availabilityDays, selectedDate]
  );

  const handleSelectDate = (day) => {
    if (day.isClosed || day.isFull) return;
    setSelectedDate(day.date);
    setSelectedSlot(null);
  };

  const handleSelectCity = async (city) => {
    if (city === selectedCity) return;
    setSelectedCity(city);
    setSelectedDistrict(null);
    setShowDistrictList(false);
    setDistrictSearch('');
    try {
      const distRes = await apiClient.get('/settings/districts', { params: { city } });
      setDistricts(distRes.data?.districts || []);
    } catch (error) {
      console.error('City district load error', error);
    }
  };

  const activeInspector = selectedDistrict?.inspector || defaultInspector;
  const activePartnerBranch = selectedDistrict?.partnerBranch || null;

  const handleSubmit = async () => {
    if (!title.trim()) {
      Alert.alert('Hata', 'Lütfen talep başlığını girin.');
      return;
    }
    if (!vehicleUrl.trim() && !vehicleInfo.trim() && !description.trim()) {
      Alert.alert('Hata', 'Lütfen araç ilan linkini veya araç bilgilerini / açıklamayı girin.');
      return;
    }
    if (!selectedDistrict) {
      Alert.alert('Hata', `Lütfen ${selectedCity} ilçesini seçin.`);
      return;
    }
    if (!selectedDate) {
      Alert.alert('Hata', 'Lütfen bir hafta sonu randevu günü seçin (Cumartesi veya Pazar).');
      return;
    }
    if (!selectedSlot) {
      Alert.alert('Hata', 'Lütfen bir randevu saat aralığı seçin.');
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.post('/requests', {
        title: title.trim(),
        description: description.trim() || vehicleInfo.trim() || title.trim(),
        vehicleInfo: vehicleInfo.trim(),
        vehicleUrl: vehicleUrl.trim(),
        city: selectedCity,
        district: selectedDistrict.district,
        location: `${selectedCity} / ${selectedDistrict.district}`,
        appointmentDate: selectedDate,
        appointmentSlot: selectedSlot,
        plate: plate.trim(),
        chassisNumber: chassisNumber.trim(),
        inspectorId: activeInspector?.id || undefined,
      });
      setLoading(false);
      const created = response.data?.request || response.data;
      navigation.replace('Payment', { requestId: created.id });
    } catch (error) {
      setLoading(false);
      console.error('Request creation error', error);
      Alert.alert('Hata', error.response?.data?.error || 'Talep oluşturulurken bir hata oluştu.');
      loadBookingData();
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar hidden={true} />

      {/* FIXED STICKY HEADER */}
      <View style={styles.stickyHeader}>
        <View style={styles.headerTopRow}>
          <View style={styles.profileSection}>
            <View style={[styles.avatarBox, { borderColor: '#6366f1' }]}>
              <Image source={require('../../assets/logo.png')} style={styles.logoImage} resizeMode="contain" />
            </View>
            <View style={styles.welcomeBox}>
              <Text style={styles.welcomeText}>Yeni Giriş,</Text>
              <Text style={styles.userName}>{user?.name}</Text>
            </View>
          </View>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Text style={styles.backBtnText}>← Geri</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.headerTitleRow}>
          <Text style={styles.headerTitle}>Ön Ekspertiz Talebi</Text>
        </View>
      </View>

      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        enableOnAndroid={true}
        extraScrollHeight={Platform.OS === 'ios' ? 80 : 120}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
      >
        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>ℹ️ Bu işlem ÖN EKSPERTİZDİR</Text>
          <Text style={styles.infoText}>
            Ön ekspertiz hizmeti{' '}
            <Text style={{ fontWeight: 'bold', color: '#fff' }}>{cities.join(', ')}</Text> illerinde,
            {' '}<Text style={{ fontWeight: 'bold', color: '#fff' }}>Cumartesi ve Pazar</Text> günleri (günde 5 randevu) verilmektedir.
            {'\n'}Yetkili Ön Ekspertiz Uzmanı:{' '}
            <Text style={{ fontWeight: 'bold', color: '#38bdf8' }}>{activeInspector?.name || 'Burhan Fidan'}</Text>.
            {activePartnerBranch
              ? `\nFull Ekspertiz Yönlendirme: ${activePartnerBranch.title} (${activePartnerBranch.district})`
              : '\nDetaylı / full ekspertiz için anlaşmalı şubelerimize yönlendirme yapılır.'}
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>İl</Text>
          {cities.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 18 }} contentContainerStyle={{ gap: 8 }}>
              {cities.map((c) => {
                const active = c === selectedCity;
                return (
                  <TouchableOpacity
                    key={c}
                    style={[styles.cityChip, { marginBottom: 0, paddingVertical: 10 }, !active && { backgroundColor: '#1e293b', borderColor: '#334155' }]}
                    onPress={() => handleSelectCity(c)}
                  >
                    <Text style={[styles.cityChipText, { fontSize: 14 }, !active && { color: '#cbd5e1' }]}>📍 {c}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : (
            <View style={styles.cityChip}>
              <Text style={styles.cityChipText}>📍 {selectedCity}</Text>
              <Text style={styles.cityChipHint}>Aktif il</Text>
            </View>
          )}

          <Text style={styles.label}>İlçe Seçimi ve Ön Ekspertiz Ücreti *</Text>
          <TouchableOpacity
            style={[styles.selectorButton, selectedDistrict && styles.selectorButtonActive]}
            onPress={() => setShowDistrictList((prev) => !prev)}
          >
            <Text style={styles.selectorButtonText}>
              {selectedDistrict
                ? `${selectedDistrict.district} — ${selectedDistrict.price} ₺`
                : `${selectedCity} ilçesi seçin...`}
            </Text>
            <Text style={styles.selectorChevron}>{showDistrictList ? '▲' : '▼'}</Text>
          </TouchableOpacity>

          {showDistrictList && (
            <View style={styles.districtDropdown}>
              <TextInput
                style={styles.districtSearchInput}
                placeholder="İlçe ara... (örn. Kadıköy, Esenyurt)"
                placeholderTextColor="#64748b"
                value={districtSearch}
                onChangeText={setDistrictSearch}
              />
              {loadingBooking ? (
                <ActivityIndicator color="#38bdf8" style={{ paddingVertical: 20 }} />
              ) : (
                <ScrollView nestedScrollEnabled style={{ maxHeight: 240 }} showsVerticalScrollIndicator={true}>
                  {filteredDistricts.map((item) => {
                    const active = selectedDistrict?.id === item.id;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[styles.districtRow, active && styles.districtRowActive]}
                        onPress={() => {
                          setSelectedDistrict(item);
                          setShowDistrictList(false);
                          setDistrictSearch('');
                        }}
                      >
                        <Text style={[styles.districtName, active && { color: '#38bdf8' }]}>
                          {item.district}
                        </Text>
                        <Text style={styles.districtPrice}>{item.price} ₺</Text>
                      </TouchableOpacity>
                    );
                  })}
                  {filteredDistricts.length === 0 && (
                    <Text style={styles.emptyText}>Aramanızla eşleşen ilçe bulunamadı.</Text>
                  )}
                </ScrollView>
              )}
            </View>
          )}

          <Text style={styles.label}>Randevu Günü (Yalnızca Cumartesi / Pazar) *</Text>
          {loadingBooking ? (
            <ActivityIndicator color="#38bdf8" style={{ marginVertical: 16 }} />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.daysScroll}
              contentContainerStyle={{ gap: 10, paddingRight: 10 }}
            >
              {availabilityDays.map((day) => {
                const disabled = day.isClosed || day.isFull;
                const active = selectedDate === day.date;
                return (
                  <TouchableOpacity
                    key={day.date}
                    disabled={disabled}
                    onPress={() => handleSelectDate(day)}
                    style={[
                      styles.dayCard,
                      active && styles.dayCardActive,
                      day.isClosed && styles.dayCardClosed,
                      !day.isClosed && day.isFull && styles.dayCardFull,
                    ]}
                  >
                    <Text style={[styles.dayName, active && styles.dayTextActive]}>
                      {day.dayName}
                    </Text>
                    <Text style={[styles.dayDate, active && styles.dayTextActive]}>
                      {formatDisplayDate(day.date)}
                    </Text>
                    <Text
                      style={[
                        styles.dayQuota,
                        active && { color: '#0f172a' },
                        day.isClosed && { color: '#ef4444' },
                        !day.isClosed && day.isFull && { color: '#f59e0b' },
                      ]}
                    >
                      {day.isClosed ? 'KAPALI' : day.isFull ? 'DOLU (5/5)' : `${day.remaining}/5 müsait`}
                    </Text>
                    {day.isClosed && day.closedReason ? (
                      <Text style={styles.dayReason} numberOfLines={1}>
                        {day.closedReason}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {selectedDayObj && (
            <View style={styles.slotsSection}>
              <Text style={styles.label}>
                Saat Aralığı Seçin ({formatDisplayDate(selectedDayObj.date)} {selectedDayObj.dayName}) *
              </Text>
              <View style={styles.slotsGrid}>
                {selectedDayObj.slots.map((s) => {
                  const active = selectedSlot === s.slot;
                  return (
                    <TouchableOpacity
                      key={s.slot}
                      disabled={!s.available}
                      onPress={() => setSelectedSlot(s.slot)}
                      style={[
                        styles.slotCard,
                        active && styles.slotCardActive,
                        !s.available && styles.slotCardDisabled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.slotTime,
                          active && styles.slotTextActive,
                          !s.available && styles.slotTextDisabled,
                        ]}
                      >
                        {s.slot}
                      </Text>
                      <Text
                        style={[
                          styles.slotStatus,
                          active && { color: '#0f172a' },
                          !s.available && { color: '#ef4444' },
                        ]}
                      >
                        {s.available ? 'Müsait' : 'Dolu'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}

          <Text style={styles.label}>Araç İlan Linki (Varsa)</Text>
          <TextInput
            style={styles.input}
            placeholder="https://www.sahibinden.com/..."
            placeholderTextColor="#64748b"
            value={vehicleUrl}
            onChangeText={setVehicleUrl}
            autoCapitalize="none"
            keyboardType="url"
          />

          <Text style={styles.label}>Talep Başlığı *</Text>
          <TextInput
            style={styles.input}
            placeholder="Örn: 2022 Model BMW 3.20i Ön Ekspertiz"
            placeholderTextColor="#64748b"
            value={title}
            onChangeText={setTitle}
          />

          <Text style={styles.label}>Araç Bilgileri (Link yoksa marka/model vb. yazın)</Text>
          <TextInput
            style={styles.input}
            placeholder="Örn: 2019 Mercedes C200 AMG, 85.000 km"
            placeholderTextColor="#64748b"
            value={vehicleInfo}
            onChangeText={setVehicleInfo}
          />

          <View style={styles.row}>
            <View style={[styles.field, { marginRight: 8 }]}>
              <Text style={styles.label}>Plaka (Opsiyonel)</Text>
              <TextInput
                style={styles.input}
                placeholder="34 ABC 123"
                placeholderTextColor="#64748b"
                value={plate}
                onChangeText={setPlate}
                autoCapitalize="characters"
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Şase No (Opsiyonel)</Text>
              <TextInput
                style={styles.input}
                placeholder="VIN (17 Hane)"
                placeholderTextColor="#64748b"
                value={chassisNumber}
                onChangeText={setChassisNumber}
                autoCapitalize="characters"
              />
            </View>
          </View>

          <Text style={styles.label}>Açıklama / Özel Notlar</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder="Araç hakkında bilinmesini istediğiniz detaylar..."
            placeholderTextColor="#64748b"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
          />

          <View style={styles.feeBox}>
            <Text style={styles.feeLabel}>
              {selectedDistrict ? `${selectedDistrict.district} Ön Ekspertiz Ücreti` : 'Ön Ekspertiz Ücreti'}
            </Text>
            <Text style={styles.feeAmount}>
              {selectedDistrict ? `${selectedDistrict.price} ₺` : 'İlçe Seçiniz'}
            </Text>
            {selectedDate && selectedSlot ? (
              <Text style={styles.feeSummary}>
                📅 {formatDisplayDate(selectedDate)} ({selectedDayObj?.dayName}) • ⏰ {selectedSlot}
              </Text>
            ) : null}
            <Text style={styles.feeSummary}>
              👨‍🔧 Yetkili: {activeInspector?.name || 'Burhan Fidan'}
            </Text>
            {activePartnerBranch ? (
              <Text style={styles.feeSummary}>
                🏢 Full Ekspertiz: {activePartnerBranch.title}
              </Text>
            ) : null}
            <Text style={styles.feeHint}>
              Talebi oluşturduktan sonra havale/EFT ile ödeme yapıp dekontunuzu yükleyeceksiniz. Yönetici onayından sonra randevunuz kesinleşir.
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.submitButton,
              (!selectedDistrict || !selectedDate || !selectedSlot) && styles.submitButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#0f172a" />
            ) : (
              <Text style={styles.submitButtonText}>Randevu Oluştur ve Ödemeye Geç</Text>
            )}
          </TouchableOpacity>
        </View>
        <View style={{ height: 40 }} />
      </KeyboardAwareScrollView>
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
    zIndex: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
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
    elevation: 8,
    overflow: 'hidden',
  },
  logoImage: { width: '85%', height: '85%' },
  welcomeBox: { marginLeft: 16 },
  welcomeText: { color: '#94a3b8', fontSize: 13 },
  userName: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  backBtn: { padding: 10 },
  backBtnText: { color: '#38bdf8', fontWeight: 'bold', fontSize: 15 },
  headerTitleRow: { marginTop: 5 },
  headerTitle: { fontSize: 22, color: '#38bdf8', fontWeight: 'bold' },
  scrollContent: { padding: 24 },
  infoBox: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#38bdf8',
    padding: 14,
    marginBottom: 20,
  },
  infoTitle: { color: '#38bdf8', fontWeight: 'bold', fontSize: 13, marginBottom: 6 },
  infoText: { color: '#cbd5e1', fontSize: 12, lineHeight: 19 },
  form: { width: '100%' },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#e2e8f0',
    marginBottom: 8,
  },
  cityChip: {
    backgroundColor: '#0c2440',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#38bdf8',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  cityChipText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  cityChipHint: { color: '#38bdf8', fontSize: 12, fontWeight: '600' },
  selectorButton: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  selectorButtonActive: { borderColor: '#38bdf8', backgroundColor: '#0c2440' },
  selectorButtonText: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  selectorChevron: { color: '#38bdf8', fontSize: 13, marginLeft: 10 },
  districtDropdown: {
    backgroundColor: '#111c33',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
    padding: 10,
    marginBottom: 20,
  },
  districtSearchInput: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 8,
  },
  districtRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 4,
    backgroundColor: '#1e293b',
  },
  districtRowActive: { backgroundColor: '#0c2440', borderWidth: 1, borderColor: '#38bdf8' },
  districtName: { color: '#e2e8f0', fontSize: 14, fontWeight: '600' },
  districtPrice: { color: '#22c55e', fontSize: 14, fontWeight: 'bold' },
  emptyText: { color: '#94a3b8', textAlign: 'center', paddingVertical: 16, fontSize: 13 },
  daysScroll: { marginBottom: 20 },
  dayCard: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 12,
    paddingHorizontal: 14,
    minWidth: 122,
    alignItems: 'center',
  },
  dayCardActive: { backgroundColor: '#38bdf8', borderColor: '#38bdf8' },
  dayCardClosed: { backgroundColor: '#2a1215', borderColor: '#7f1d1d', opacity: 0.75 },
  dayCardFull: { backgroundColor: '#2a1f0b', borderColor: '#78350f', opacity: 0.8 },
  dayName: { color: '#94a3b8', fontSize: 12, fontWeight: 'bold' },
  dayDate: { color: '#fff', fontSize: 14, fontWeight: 'bold', marginTop: 4 },
  dayQuota: { color: '#22c55e', fontSize: 11, fontWeight: 'bold', marginTop: 6 },
  dayReason: { color: '#fca5a5', fontSize: 10, marginTop: 3, maxWidth: 105 },
  dayTextActive: { color: '#0f172a' },
  slotsSection: { marginBottom: 20 },
  slotsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  slotCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingVertical: 12,
    paddingHorizontal: 14,
    width: '47%',
    alignItems: 'center',
  },
  slotCardActive: { backgroundColor: '#38bdf8', borderColor: '#38bdf8' },
  slotCardDisabled: { backgroundColor: '#1e1b1b', borderColor: '#7f1d1d', opacity: 0.65 },
  slotTime: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
  slotStatus: { color: '#22c55e', fontSize: 11, fontWeight: '600', marginTop: 3 },
  slotTextActive: { color: '#0f172a' },
  slotTextDisabled: { color: '#94a3b8', textDecorationLine: 'line-through' },
  input: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    color: '#fff',
    fontSize: 15,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#334155',
  },
  textArea: { height: 100, textAlignVertical: 'top' },
  row: { flexDirection: 'row', width: '100%' },
  field: { flex: 1 },
  feeBox: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#38bdf8',
    alignItems: 'center',
  },
  feeLabel: { color: '#94a3b8', fontSize: 12, fontWeight: 'bold' },
  feeAmount: { color: '#38bdf8', fontSize: 28, fontWeight: 'bold', marginVertical: 6 },
  feeSummary: { color: '#e2e8f0', fontSize: 12, fontWeight: '600', marginTop: 3 },
  feeHint: { color: '#94a3b8', fontSize: 12, lineHeight: 17, textAlign: 'center', marginTop: 8 },
  submitButton: {
    backgroundColor: '#38bdf8',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginTop: 6,
    elevation: 8,
  },
  submitButtonDisabled: { opacity: 0.55 },
  submitButtonText: { color: '#0f172a', fontSize: 16, fontWeight: 'bold' },
});

export default RequestCreateScreen;
