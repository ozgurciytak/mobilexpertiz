import React, { useState, useEffect } from 'react';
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
  ScrollView
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { StatusBar } from 'expo-status-bar';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';

const RequestCreateScreen = ({ navigation }) => {
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [vehicleUrl, setVehicleUrl] = useState('');
  const [location, setLocation] = useState(user?.city || '');
  const [plate, setPlate] = useState('');
  const [chassisNumber, setChassisNumber] = useState('');
  const [experts, setExperts] = useState([]);
  const [selectedExpertId, setSelectedExpertId] = useState(null);
  const [searched, setSearched] = useState(false);
  const [loadingExperts, setLoadingExperts] = useState(false);
  const [fee, setFee] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchFees = async () => {
      try {
        const response = await apiClient.get('/payments/fees');
        setFee(response.data?.pre_expertise_fee || null);
      } catch (error) {
        console.error('Fetch fees error', error);
      }
    };
    fetchFees();
  }, []);

  const handleListExperts = async () => {
    if (!location.trim()) {
      Alert.alert('Hata', 'Lütfen bölge (il / ilçe) bilgisini girin.');
      return;
    }
    setLoadingExperts(true);
    setSelectedExpertId(null);
    try {
      const response = await apiClient.get('/users/experts', { params: { city: location.trim() } });
      setExperts(Array.isArray(response.data) ? response.data : []);
      setSearched(true);
    } catch (error) {
      console.error('List experts error', error);
      Alert.alert('Hata', error.response?.data?.error || 'Ekspertiz firmaları listelenemedi.');
    } finally {
      setLoadingExperts(false);
    }
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      Alert.alert('Hata', 'Lütfen talep başlığını girin.');
      return;
    }
    if (!vehicleUrl.trim() && !vehicleInfo.trim() && !description.trim()) {
      Alert.alert('Hata', 'Lütfen araç ilan linkini veya araç bilgilerini / açıklamayı girin.');
      return;
    }
    if (!location.trim()) {
      Alert.alert('Hata', 'Lütfen bölge (il / ilçe) bilgisini girin.');
      return;
    }
    if (!selectedExpertId) {
      Alert.alert('Hata', 'Lütfen listeden bir ekspertiz firması seçin.');
      return;
    }

    setLoading(true);
    try {
      const response = await apiClient.post('/requests', {
        title: title.trim(),
        description: description.trim() || vehicleInfo.trim() || title.trim(),
        vehicleInfo: vehicleInfo.trim(),
        vehicleUrl: vehicleUrl.trim(),
        location: location.trim(),
        plate: plate.trim(),
        chassisNumber: chassisNumber.trim(),
        selectedExpertId
      });
      setLoading(false);
      const created = response.data;
      navigation.replace('Payment', { requestId: created.id });
    } catch (error) {
      setLoading(false);
      console.error('Request creation error', error);
      Alert.alert('Hata', error.response?.data?.error || 'Talep oluşturulurken bir hata oluştu.');
    }
  };

  const renderExpertRating = (expert) => {
    const count = Number(expert?.ratingCount) || 0;
    const avg = expert?.ratingAvg;
    if (!count || avg === null || avg === undefined) {
      return <Text style={styles.ratingTextNew}>⭐ Yeni firma — henüz değerlendirme yok</Text>;
    }
    const rounded = Math.min(5, Math.max(1, Math.round(Number(avg))));
    const stars = '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
    return (
      <Text style={styles.ratingText}>
        <Text style={styles.ratingStars}>{stars}</Text> {Number(avg).toFixed(1)} ({count} değerlendirme)
      </Text>
    );
  };

  const selectedExpert = experts.find((e) => e.id === selectedExpertId);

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
      >
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>ℹ️ Bu işlem ÖN EKSPERTİZDİR</Text>
            <Text style={styles.infoText}>
              Aracın ilan linkini veya bilgilerini girip bölgenizdeki ekspertiz firmasını seçin. Ön ekspertiz raporu, ilan linki ve yazdığınız bilgiler üzerinden hazırlanan ön değerlendirmedir. Detaylı ekspertiz ayrıca ücretlendirilir.
            </Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.label}>Araç İlan Linki (Varsa)</Text>
            <TextInput
              style={styles.input}
              placeholder="https://www.sahibinden.com/..."
              placeholderTextColor="#999"
              value={vehicleUrl}
              onChangeText={setVehicleUrl}
              autoCapitalize="none"
              keyboardType="url"
            />

            <Text style={styles.label}>Talep Başlığı</Text>
            <TextInput
              style={styles.input}
              placeholder="Örn: 2022 Model BMW 3.20i Ön Ekspertiz"
              placeholderTextColor="#999"
              value={title}
              onChangeText={setTitle}
            />

            <Text style={styles.label}>Araç Bilgileri (Link yoksa marka/model vb. yazın)</Text>
            <TextInput
              style={styles.input}
              placeholder="Örn: 2019 Mercedes C200 AMG, 85.000 km, hasar kaydı sorgusu"
              placeholderTextColor="#999"
              value={vehicleInfo}
              onChangeText={setVehicleInfo}
            />

            <View style={styles.row}>
              <View style={[styles.field, { marginRight: 8 }]}>
                <Text style={styles.label}>Araç Plakası (Opsiyonel)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="34 ABC 123"
                  placeholderTextColor="#999"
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
                  placeholderTextColor="#999"
                  value={chassisNumber}
                  onChangeText={setChassisNumber}
                  autoCapitalize="characters"
                />
              </View>
            </View>

            <Text style={styles.label}>Bölge (İl / İlçe)</Text>
            <TextInput
              style={styles.input}
              placeholder="Örn: İstanbul / Kadıköy"
              placeholderTextColor="#999"
              value={location}
              onChangeText={setLocation}
            />

            <TouchableOpacity
              style={styles.listButton}
              onPress={handleListExperts}
              disabled={loadingExperts}
            >
              {loadingExperts ? (
                <ActivityIndicator color="#0f172a" />
              ) : (
                <Text style={styles.listButtonText}>🔍 Bölgedeki Expertizleri Listele</Text>
              )}
            </TouchableOpacity>

            {searched && experts.length === 0 && !loadingExperts && (
              <View style={styles.emptyExperts}>
                <Text style={styles.emptyExpertsText}>
                  Bu bölgede kayıtlı ekspertiz firması bulunamadı. Farklı bir il / ilçe yazarak tekrar deneyin (örn. İstanbul, Ankara, İzmir).
                </Text>
              </View>
            )}

            {experts.length > 0 && (
              <View style={styles.expertsBox}>
                <Text style={styles.expertsBoxTitle}>{experts.length} firma listelendi — birini seçin</Text>
                <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} style={{ maxHeight: 320 }}>
                  {experts.map((expert) => {
                    const active = selectedExpertId === expert.id;
                    return (
                      <TouchableOpacity
                        key={expert.id}
                        style={[styles.expertCard, active && styles.expertCardActive]}
                        onPress={() => setSelectedExpertId(expert.id)}
                      >
                        <View style={styles.expertCardHeader}>
                          <Text style={styles.expertName}>{expert.companyName || expert.name}</Text>
                          <View style={[styles.radio, active && styles.radioActive]}>
                            {active && <View style={styles.radioDot} />}
                          </View>
                        </View>
                        <Text style={styles.expertMeta}>
                          {[expert.city, expert.name, expert.phone].filter(Boolean).join(' • ')}
                        </Text>
                        {renderExpertRating(expert)}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {selectedExpert && (
              <View style={styles.selectedBox}>
                <Text style={styles.selectedLabel}>Seçilen Firma</Text>
                <Text style={styles.selectedName}>{selectedExpert.companyName || selectedExpert.name}</Text>
                <Text style={styles.selectedMeta}>{[selectedExpert.city, selectedExpert.phone].filter(Boolean).join(' • ')}</Text>
                {renderExpertRating(selectedExpert)}
              </View>
            )}

            <Text style={styles.label}>Açıklama / Özel Notlar</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Araç hakkında bilinmesini istediğiniz detaylar..."
              placeholderTextColor="#999"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
            />

            <View style={styles.feeBox}>
              <Text style={styles.feeLabel}>Ön Ekspertiz Ücreti</Text>
              <Text style={styles.feeAmount}>{fee ? `${fee} ₺` : '—'}</Text>
              <Text style={styles.feeHint}>
                Talebi oluşturduktan sonra havale/EFT ile ödeme yapıp dekontunuzu yükleyeceksiniz. Yönetici onayından sonra talebiniz seçtiğiniz firmaya iletilir.
              </Text>
            </View>

            <TouchableOpacity 
              style={[styles.submitButton, !selectedExpertId && styles.submitButtonDisabled]} 
              onPress={handleSubmit}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitButtonText}>Talebi Oluştur ve Ödemeye Geç</Text>
              )}
            </TouchableOpacity>
          </View>
          <View style={{ height: 40 }} />
      </KeyboardAwareScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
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
  scrollContent: {
    padding: 24,
  },
  infoBox: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#38bdf8',
    padding: 14,
    marginBottom: 20,
  },
  infoTitle: { color: '#38bdf8', fontWeight: 'bold', fontSize: 13, marginBottom: 6 },
  infoText: { color: '#cbd5e1', fontSize: 12, lineHeight: 18 },
  form: {
    width: '100%',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#e2e8f0',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#1e293b',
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
  row: {
    flexDirection: 'row',
    width: '100%',
  },
  field: {
    flex: 1,
  },
  listButton: {
    backgroundColor: '#38bdf8',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  listButtonText: {
    color: '#0f172a',
    fontWeight: 'bold',
    fontSize: 15,
  },
  emptyExperts: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  emptyExpertsText: {
    color: '#f59e0b',
    fontSize: 13,
    lineHeight: 19,
  },
  expertsBox: {
    backgroundColor: '#111c33',
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#334155',
  },
  expertsBoxTitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  expertCard: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  expertCardActive: {
    borderColor: '#38bdf8',
    backgroundColor: '#0c2440',
  },
  expertCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  expertName: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
    flex: 1,
    marginRight: 8,
  },
  expertMeta: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 4,
  },
  ratingText: {
    color: '#e2e8f0',
    fontSize: 12,
    marginTop: 6,
    fontWeight: '600',
  },
  ratingStars: {
    color: '#eab308',
  },
  ratingTextNew: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 6,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#38bdf8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioActive: {
    borderColor: '#38bdf8',
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#38bdf8',
  },
  selectedBox: {
    backgroundColor: '#0c2440',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  selectedLabel: { color: '#38bdf8', fontSize: 11, fontWeight: 'bold', marginBottom: 4 },
  selectedName: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  selectedMeta: { color: '#94a3b8', fontSize: 12, marginTop: 4 },
  feeBox: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  feeLabel: { color: '#94a3b8', fontSize: 12, fontWeight: 'bold' },
  feeAmount: { color: '#38bdf8', fontSize: 26, fontWeight: 'bold', marginVertical: 6 },
  feeHint: { color: '#64748b', fontSize: 12, lineHeight: 17, textAlign: 'center' },
  submitButton: {
    backgroundColor: '#38bdf8',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#38bdf8',
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#0f172a',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default RequestCreateScreen;
