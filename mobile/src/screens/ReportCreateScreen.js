import React, { useState, useEffect } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ScrollView, 
  TextInput, 
  TouchableOpacity, 
  SafeAreaView, 
  ActivityIndicator,
  Alert,
  Platform,
  Image,
  Linking
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import * as ImagePicker from 'expo-image-picker';
import apiClient from '../api/client';
import { useAuth } from '../context/AuthContext';

const PRE_VISIBLE_PARTS = [
  'Ön Kaput', 'Tavan', 'Bagaj Kapağı',
  'Sol Ön Çamurluk', 'Sol Ön Kapı', 'Sol Arka Kapı', 'Sol Arka Çamurluk',
  'Sağ Ön Çamurluk', 'Sağ Ön Kapı', 'Sağ Arka Kapı', 'Sağ Arka Çamurluk',
  'Ön Tampon', 'Arka Tampon'
];

const VISIBLE_PART_TICKS = [
  { key: 'painted', label: 'Boyalı', color: '#f59e0b' },
  { key: 'changed', label: 'Değişen', color: '#ef4444' },
];

const VEHICLE_PARTS_LIST = [
  'Ön Kaput', 'Tavan', 'Bagaj Kapağı',
  'Sol Ön Çamurluk', 'Sol Ön Kapı', 'Sol Arka Kapı', 'Sol Arka Çamurluk',
  'Sağ Ön Çamurluk', 'Sağ Ön Kapı', 'Sağ Arka Kapı', 'Sağ Arka Çamurluk',
  'Ön Tampon', 'Arka Tampon'
];

const PART_STATUSES = ['Orijinal', 'Değişen', 'Boyalı', 'Lokal Boyalı'];

const parseDocUrls = (raw) =>
  typeof raw === 'string'
    ? raw.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

const buildInitialParts = (rawParts, detailed) => {
  const result = {};
  if (!rawParts || typeof rawParts !== 'object') return result;
  VEHICLE_PARTS_LIST.forEach((part) => {
    const saved = rawParts[part];
    if (!saved) return;
    if (detailed) {
      result[part] = {
        status: saved.status || null,
        notes: saved.notes || '',
        image: saved.imageUrl ? { uri: saved.imageUrl, isRemote: true } : null,
      };
    } else {
      const status = String(saved.status || '');
      result[part] = {
        painted: status.includes('Boyalı'),
        changed: status.includes('Değişen'),
      };
    }
  });
  return result;
};

const ReportCreateScreen = ({ route, navigation }) => {
  const { requestId, requestTitle, requestType, vehicleInfo, vehicleUrl, description, companyName, editReport } = route.params;
  const { user } = useAuth();
  const isDetailed = requestType === 'DETAILED';
  const isEdit = Boolean(editReport);
  const firmTitle = companyName || user?.companyName || 'Firma Ünvanı';
  const [content, setContent] = useState(editReport?.content || '');
  const [documentUrl, setDocumentUrl] = useState('');
  const [images, setImages] = useState([]);
  const [existingDocs, setExistingDocs] = useState(() => parseDocUrls(editReport?.documentUrls));
  const [submitting, setSubmitting] = useState(false);
  const [authorizedName, setAuthorizedName] = useState(editReport?.authorizedName || route.params?.inspectorName || 'Burhan Fidan');
  const [detailedOfferNote, setDetailedOfferNote] = useState(editReport?.detailedOfferNote || '');
  const [detailedOfferLink, setDetailedOfferLink] = useState(editReport?.detailedOfferLink || '');
  const [partnerBranches, setPartnerBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState(null);

  useEffect(() => {
    if (isDetailed) return;
    let mounted = true;
    apiClient.get('/settings/branches', { params: { city: 'İstanbul' } })
      .then((res) => {
        if (mounted && Array.isArray(res.data)) setPartnerBranches(res.data);
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, [isDetailed]);

  // Sadece detaylı ekspertiz raporunda kullanılan parça durumları
  const [vehicleParts, setVehicleParts] = useState(() =>
    isDetailed ? buildInitialParts(editReport?.vehicleParts, true) : {}
  );
  // Ön ekspertiz raporunda yalnızca görünen kaporta parçaları için basit işaretleme
  const [visibleParts, setVisibleParts] = useState(() =>
    !isDetailed ? buildInitialParts(editReport?.vehicleParts, false) : {}
  );

  const removeExistingDoc = (url) => {
    setExistingDocs((prev) => prev.filter((item) => item !== url));
  };

  const toggleVisiblePart = (partName, key) => {
    setVisibleParts(prev => ({
      ...prev,
      [partName]: {
        ...prev[partName],
        [key]: !prev[partName]?.[key]
      }
    }));
  };

  const handlePartStatusSelect = (partName, status) => {
    setVehicleParts(prev => ({
      ...prev,
      [partName]: {
        ...prev[partName],
        status: prev[partName]?.status === status ? null : status
      }
    }));
  };

  const handlePartNotesChange = (partName, notes) => {
    setVehicleParts(prev => ({
      ...prev,
      [partName]: {
        ...prev[partName],
        notes: notes
      }
    }));
  };

  const pickPartImage = async (partName) => {
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.6,
    });

    if (!result.canceled) {
      setVehicleParts(prev => ({
        ...prev,
        [partName]: {
          ...prev[partName],
          image: result.assets[0]
        }
      }));
    }
  };

  const removePartImage = (partName) => {
    setVehicleParts(prev => ({
      ...prev,
      [partName]: {
        ...prev[partName],
        image: null
      }
    }));
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled) {
      setImages([...images, ...result.assets]);
    }
  };

  const pickCameraImage = async () => {
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });

    if (!result.canceled) {
      setImages([...images, ...result.assets]);
    }
  };

  const removeImage = (index) => {
    const newImages = [...images];
    newImages.splice(index, 1);
    setImages(newImages);
  };

  const uploadAllImages = async () => {
    const urlsMap = { general: [], parts: {}, failedCount: 0 };
    
    // 1. Upload General Images
    if (images.length > 0) {
      const formData = new FormData();
      images.forEach((img, index) => {
        const fileType = (img.uri.split('.').pop() || 'jpg').toLowerCase();
        const mimeType = fileType === 'jpg' ? 'jpeg' : fileType;
        formData.append('images', {
          uri: Platform.OS === 'ios' ? img.uri.replace('file://', '') : img.uri,
          name: `general_${index}.${fileType}`,
          type: `image/${mimeType}`,
        });
      });
      
      try {
        const response = await apiClient.post('/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        urlsMap.general = response.data.urls || [];
      } catch (e) {
        console.error('General upload error', e);
        urlsMap.failedCount += images.length;
      }
    }

    // 2. Upload Part Specific Images (yalnızca detaylı ekspertiz raporunda)
    if (isDetailed) {
      for (const part of Object.keys(vehicleParts)) {
        const partData = vehicleParts[part];
        if (partData.image?.isRemote) {
          urlsMap.parts[part] = partData.image.uri;
        } else if (partData.image) {
          const formData = new FormData();
          const fileType = (partData.image.uri.split('.').pop() || 'jpg').toLowerCase();
          const mimeType = fileType === 'jpg' ? 'jpeg' : fileType;
          formData.append('images', {
            uri: Platform.OS === 'ios' ? partData.image.uri.replace('file://', '') : partData.image.uri,
            name: `part_${part.replace(/\s/g, '_')}.${fileType}`,
            type: `image/${mimeType}`,
          });

          try {
            const response = await apiClient.post('/upload', formData, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
            urlsMap.parts[part] = response.data.urls?.[0] || null;
          } catch (e) {
            console.error(`Part upload error: ${part}`, e);
            urlsMap.failedCount += 1;
          }
        }
      }
    }

    return urlsMap;
  };

  const handleSubmit = async () => {
    if (!authorizedName.trim()) {
      Alert.alert('Hata', 'Lütfen rapor sonunda yer alacak firma yetkilisinin adını girin.');
      return;
    }
    if (!content.trim()) {
      Alert.alert('Hata', 'Lütfen rapor içeriğini doldurun.');
      return;
    }

    setSubmitting(true);
    try {
      const { general: uploadedGeneralUrls, parts: uploadedPartUrls, failedCount } = await uploadAllImages();
      if (failedCount > 0) {
        Alert.alert(
          'Görsel Yükleme Uyarısı',
          `${failedCount} adet fotoğraf yüklenemedi. Rapor fotoğrafsız gönderilmesin diye işlem durduruldu. Lütfen bağlantınızı kontrol edip tekrar deneyin.`
        );
        setSubmitting(false);
        return;
      }
      
      const allLinks = [...existingDocs];
      if (documentUrl) allLinks.push(documentUrl);
      uploadedGeneralUrls.forEach(url => allLinks.push(url));
      
      const documentUrlString = allLinks.join(', ');

      const finalVehicleParts = {};
      if (isDetailed) {
        Object.keys(vehicleParts).forEach(part => {
          finalVehicleParts[part] = {
            status: vehicleParts[part].status,
            notes: vehicleParts[part].notes || '',
            imageUrl: uploadedPartUrls[part] || null
          };
        });
      } else {
        PRE_VISIBLE_PARTS.forEach(part => {
          const marks = visibleParts[part] || {};
          const statuses = [];
          if (marks.painted) statuses.push('Boyalı');
          if (marks.changed) statuses.push('Değişen');
          if (statuses.length > 0) {
            finalVehicleParts[part] = { status: statuses.join(' + '), notes: '' };
          }
        });
      }

      const payload = {
        content,
        documentUrls: documentUrlString || null,
        vehicleParts: Object.keys(finalVehicleParts).length > 0 ? finalVehicleParts : null,
        authorizedName: authorizedName.trim(),
        detailedOfferNote: isDetailed ? '' : detailedOfferNote.trim(),
        detailedOfferLink: isDetailed ? '' : detailedOfferLink.trim(),
      };

      if (isEdit) {
        await apiClient.put(`/reports/${editReport.id}`, payload);
        Alert.alert(
          'Rapor Güncellendi',
          `${isDetailed ? 'Detaylı ekspertiz raporunuz' : 'Ön ekspertiz raporunuz'} güncellendi ve alıcıya tekrar incelemesi için gönderildi.`,
          [{ text: 'Tamam', onPress: () => navigation.goBack() }]
        );
        return;
      }

      await apiClient.post('/reports', { requestId, ...payload });

      Alert.alert(
        'Başarılı',
        `${isDetailed ? 'Detaylı ekspertiz raporunuz' : 'Ön ekspertiz raporunuz'} ${firmTitle} başlığıyla sisteme yüklendi ve araç sahibine bildirildi.`,
        [{ text: 'Tamam', onPress: () => navigation.navigate('Home') }]
      );
    } catch (error) {
      console.error('Report creation error', error);
      Alert.alert('Hata', error.response?.data?.error || error.message || 'Rapor gönderilirken bir hata oluştu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAwareScrollView 
        contentContainerStyle={styles.scrollContent}
        enableOnAndroid={true}
        extraScrollHeight={Platform.OS === 'ios' ? 80 : 120}
      >
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Text style={styles.backText}>← Geri</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>
              {isEdit
                ? (isDetailed ? 'Detaylı Raporu Düzenle' : 'Ön Ekspertiz Raporunu Düzenle')
                : (isDetailed ? 'Detaylı Rapor Hazırla' : 'Ön Ekspertiz Raporu Hazırla')}
            </Text>
            <TouchableOpacity 
              onPress={handleSubmit} 
              style={[styles.headerSaveButton, submitting && { opacity: 0.5 }]}
              disabled={submitting}
            >
              <Text style={styles.headerSaveText}>KAYDET</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.letterheadBox}>
            <Text style={styles.letterheadLabel}>RAPOR ANTETİ (FİRMA BAŞLIĞI)</Text>
            <Text style={styles.letterheadFirm}>{firmTitle}</Text>
            <View style={styles.letterheadDivider} />
            <Text style={styles.letterheadReportTitle}>{isDetailed ? 'Detaylı Ekspertiz Raporu' : 'Ön Ekspertiz Raporu'}</Text>
            <Text style={styles.letterheadHint}>
              Rapordaki tüm yazılar {firmTitle} başlığıyla düzenlenecek; rapor sonunda firma yetkilisinin adı sağ altta yer alacaktır.
            </Text>
          </View>

          <View style={styles.sourceInfo}>
            <Text style={styles.sourceLabel}>İlgili Talep:</Text>
            <Text style={styles.sourceTitle}>{requestTitle}</Text>
            {route.params?.plate && (
              <View style={styles.sourceDetailRow}>
                <Text style={styles.sourceDetailLabel}>Plaka: </Text>
                <Text style={styles.sourceDetailValue}>{route.params.plate}</Text>
              </View>
            )}
            {route.params?.chassisNumber && (
              <View style={styles.sourceDetailRow}>
                <Text style={styles.sourceDetailLabel}>Şase No: </Text>
                <Text style={styles.sourceDetailValue}>{route.params.chassisNumber}</Text>
              </View>
            )}
            {vehicleInfo ? (
              <View style={styles.sourceDetailRow}>
                <Text style={styles.sourceDetailLabel}>Araç Bilgisi: </Text>
                <Text style={styles.sourceDetailValue}>{vehicleInfo}</Text>
              </View>
            ) : null}
            {description ? (
              <View style={styles.sourceDetailRow}>
                <Text style={styles.sourceDetailLabel}>Not: </Text>
                <Text style={styles.sourceDetailValue}>{description}</Text>
              </View>
            ) : null}
            {vehicleUrl ? (
              <TouchableOpacity
                style={styles.linkButton}
                onPress={() => Linking.openURL(vehicleUrl).catch(() => Alert.alert('Hata', 'İlan linki açılamadı.'))}
              >
                <Text style={styles.linkButtonText}>🔗 İlan Linkini Aç (Raporu linke göre hazırlayın)</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.form}>
            {!isDetailed && (
              <>
                <Text style={styles.label}>Görünen Yerler — Kaporta Kontrolü</Text>
                <Text style={styles.helperText}>
                  Yalnızca ilan linkinden ve yazıdan görülebilen dış kaporta parçaları içindir. Motor, mekanik veya sökülmeden anlaşılamayacak detaylar bu bölümde yer almaz; bunlar detaylı ekspertiz kapsamındadır. Gördüğünüz durumun yanındaki kutuyu işaretleyin.
                </Text>
                <View style={styles.partsContainer}>
                  {PRE_VISIBLE_PARTS.map((part) => (
                    <View key={part} style={styles.visiblePartRow}>
                      <Text style={styles.visiblePartName}>{part}</Text>
                      <View style={styles.visiblePartChecks}>
                        {VISIBLE_PART_TICKS.map((tick) => {
                          const isChecked = Boolean(visibleParts[part]?.[tick.key]);
                          return (
                            <TouchableOpacity
                              key={tick.key}
                              style={[
                                styles.visibleCheck,
                                isChecked && { backgroundColor: tick.color, borderColor: tick.color },
                              ]}
                              onPress={() => toggleVisiblePart(part, tick.key)}
                            >
                              <Text style={[styles.visibleCheckBox, isChecked && styles.visibleCheckBoxActive]}>
                                {isChecked ? '✓' : ''}
                              </Text>
                              <Text style={[styles.visibleCheckText, isChecked && styles.visibleCheckTextActive]}>
                                {tick.label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              </>
            )}

            {isDetailed && (
              <>
            <Text style={styles.label}>Araç Parça Durumları (Orijinal / Değişen Seçimi)</Text>
            <View style={styles.partsContainer}>
              {VEHICLE_PARTS_LIST.map((part) => (
                <View key={part} style={styles.partRow}>
                  <View style={styles.partHeaderRow}>
                    <Text style={styles.partName}>{part}</Text>
                    {vehicleParts[part]?.image ? (
                      <View style={styles.partImageThumbContainer}>
                        <Image source={{ uri: vehicleParts[part].image.uri }} style={styles.partImageThumb} />
                        <TouchableOpacity style={styles.removePartImageIcon} onPress={() => removePartImage(part)}>
                          <Text style={styles.removePartImageText}>×</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity style={styles.addPartImageButton} onPress={() => pickPartImage(part)}>
                        <Text style={styles.addPartImageButtonText}>📷 Fotoğraf Ekle</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  <View style={styles.partStatusGroup}>
                    {PART_STATUSES.map(status => {
                      const isSelected = vehicleParts[part]?.status === status;
                      
                      // Assign colors based on status
                      let activeColor = '#38bdf8'; // Orijinal (Default Blue)
                      if (status === 'Değişen') activeColor = '#ef4444'; // Red
                      if (status === 'Boyalı') activeColor = '#f59e0b'; // Amber
                      if (status === 'Lokal Boyalı') activeColor = '#eab308'; // Yellow
                      
                      return (
                        <TouchableOpacity
                          key={status}
                          style={[
                            styles.statusButton,
                            isSelected && { backgroundColor: activeColor, borderColor: activeColor },
                            (status === 'Orijinal' || status === 'Değişen') && styles.prominentButton
                          ]}
                          onPress={() => handlePartStatusSelect(part, status)}
                        >
                          <Text style={[
                            styles.statusButtonText,
                            isSelected && styles.statusButtonTextActive,
                            (status === 'Orijinal' || status === 'Değişen') && styles.prominentButtonText
                          ]}>
                            {status}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <TextInput
                    style={styles.partNotesInput}
                    placeholder={`${part} hakkında gözlemleriniz...`}
                    placeholderTextColor="#64748b"
                    value={vehicleParts[part]?.notes || ''}
                    onChangeText={(text) => handlePartNotesChange(part, text)}
                  />
                </View>
              ))}
            </View>
              </>
            )}

            <Text style={styles.label}>Genel Ekspertiz Görüşü</Text>
            {!isDetailed && (
              <Text style={styles.helperText}>
                İlan linki ve yazıdaki bilgilere göre yaptığınız incelemenin sonuçlarını buraya yazın.
              </Text>
            )}
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder={isDetailed
                ? 'Aracın motor, kaporta, şase ve diğer aksamları hakkındaki detaylı son görüşlerinizi buraya yazın...'
                : 'İlan linki ve yazıdaki bilgilere göre yaptığınız ön incelemenin sonuçlarını buraya yazın...'}
              placeholderTextColor="#999"
              value={content}
              onChangeText={setContent}
              multiline
              numberOfLines={6}
            />

            <Text style={styles.label}>{isDetailed ? 'Rapor Fotoğrafları (İsteğe Bağlı)' : 'Rapor Resimleri (İsteğe Bağlı)'}</Text>
            <Text style={styles.helperText}>
              {isDetailed
                ? 'İstediğiniz kadar fotoğraf ekleyebilirsiniz. Eklediğiniz fotoğraflar raporda yer alır.'
                : 'İlan linkine ve yazıya göre baktığınız araca dair istediğiniz kadar resim ekleyebilirsiniz. Eklediğiniz resimler raporda yer alır.'}
            </Text>
            <View style={styles.imageGallery}>
              {existingDocs.map((url, index) => (
                <View key={`existing-${index}`} style={styles.imageWrapper}>
                  <Image source={{ uri: url }} style={styles.previewImage} />
                  <TouchableOpacity 
                    style={styles.removeIcon} 
                    onPress={() => removeExistingDoc(url)}
                  >
                    <Text style={styles.removeIconText}>×</Text>
                  </TouchableOpacity>
                </View>
              ))}
              {images.map((img, index) => (
                <View key={index} style={styles.imageWrapper}>
                  <Image source={{ uri: img.uri }} style={styles.previewImage} />
                  <TouchableOpacity 
                    style={styles.removeIcon} 
                    onPress={() => removeImage(index)}
                  >
                    <Text style={styles.removeIconText}>×</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <TouchableOpacity style={styles.addImageButton} onPress={pickImage}>
                <Text style={styles.addImageText}>+</Text>
                <Text style={styles.addImageSubtext}>Galeriden Ekle</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.addImageButton, styles.addCameraButton]} onPress={pickCameraImage}>
                <Text style={styles.addImageText}>📷</Text>
                <Text style={styles.addImageSubtext}>Fotoğraf Çek</Text>
              </TouchableOpacity>
            </View>

            {isDetailed && (
              <>
                <Text style={styles.label}>Ek Döküman Bağlantıları (Opsiyonel)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Örn: Google Drive veya Dropbox linki"
                  placeholderTextColor="#999"
                  value={documentUrl}
                  onChangeText={setDocumentUrl}
                />
              </>
            )}

            {!isDetailed && (
              <View style={styles.offerSection}>
                <Text style={styles.label}>Detaylı / Full Ekspertiz Yönlendirmesi (Hayrını Gör & Anlaşmalı Şubeler)</Text>
                <Text style={styles.helperText}>
                  Alıcının full ekspertiz yaptırması için anlaşmalı şubelerimizden birini seçerek öneri notuna otomatik ekleyebilirsiniz.
                </Text>
                {partnerBranches.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 8 }}>
                    {partnerBranches.map((branch) => {
                      const active = selectedBranchId === branch.id;
                      return (
                        <TouchableOpacity
                          key={branch.id}
                          style={{
                            backgroundColor: active ? '#0c2440' : '#0f172a',
                            borderWidth: 1,
                            borderColor: active ? '#38bdf8' : '#334155',
                            borderRadius: 10,
                            padding: 10,
                            maxWidth: 220,
                          }}
                          onPress={() => {
                            setSelectedBranchId(branch.id);
                            setDetailedOfferNote(
                              `Full / detaylı ekspertiz için anlaşmalı şubemiz: ${branch.title} (${branch.city} / ${branch.district})\nAdres: ${branch.address}${branch.phone ? `\nTel: ${branch.phone}` : ''}`
                            );
                          }}
                        >
                          <Text style={{ color: active ? '#38bdf8' : '#fff', fontWeight: 'bold', fontSize: 12 }} numberOfLines={1}>
                            {branch.title}
                          </Text>
                          <Text style={{ color: '#94a3b8', fontSize: 11, marginTop: 2 }}>
                            {branch.district}{branch.phone ? ` • ${branch.phone}` : ''}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                )}
                <Text style={styles.subLabel}>Detaylı Ekspertiz Notu</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Örn: Motor ve şase için detaylı inceleme önerilir..."
                  placeholderTextColor="#999"
                  value={detailedOfferNote}
                  onChangeText={setDetailedOfferNote}
                  multiline
                />
                <Text style={styles.subLabel}>Detaylı Ekspertiz Bağlantısı (Opsiyonel)</Text>
                <TextInput
                  style={styles.input}
                  placeholder="https://..."
                  placeholderTextColor="#999"
                  value={detailedOfferLink}
                  onChangeText={setDetailedOfferLink}
                  autoCapitalize="none"
                  keyboardType="url"
                />
              </View>
            )}

            <View style={styles.signatureSection}>
              <Text style={styles.label}>Rapor Sonu — Firma Yetkilisi (Sağ Alt)</Text>
              <Text style={styles.helperText}>
                Bu isim raporun sonunda sağ altta "Saygılarımızla," ibaresinin altında yer alır.
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Yetkilinin adı ve soyadı"
                placeholderTextColor="#999"
                value={authorizedName}
                onChangeText={setAuthorizedName}
              />
              <View style={styles.signaturePreview}>
                <Text style={styles.signaturePreviewText}>Saygılarımızla,</Text>
                <Text style={styles.signaturePreviewName}>{authorizedName || 'Yetkili Adı'}</Text>
                <Text style={styles.signaturePreviewFirm}>{firmTitle}</Text>
              </View>
            </View>

            <TouchableOpacity 
              style={[styles.submitButton, submitting && styles.disabledButton]} 
              onPress={handleSubmit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.submitButtonText}>
                  {isEdit
                    ? (isDetailed ? 'Detaylı Raporu Güncelle ve Gönder' : 'Ön Ekspertiz Raporunu Güncelle ve Gönder')
                    : (isDetailed ? 'Detaylı Ekspertiz Raporunu Kaydet ve Gönder' : 'Ön Ekspertiz Raporunu Kaydet ve Gönder')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 100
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
    flex: 1,
  },
  headerSaveButton: {
    backgroundColor: '#22c55e',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  headerSaveText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  sourceInfo: {
    backgroundColor: '#1e293b',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
    borderLeftWidth: 4,
    borderLeftColor: '#38bdf8',
  },
  sourceLabel: {
    fontSize: 12,
    color: '#94a3b8',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  sourceTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  sourceDetailRow: {
    flexDirection: 'row',
    marginTop: 4,
  },
  sourceDetailLabel: {
    color: '#94a3b8',
    fontSize: 13,
  },
  sourceDetailValue: {
    color: '#38bdf8',
    fontSize: 13,
    fontWeight: 'bold',
  },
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
    height: 150,
    textAlignVertical: 'top',
  },
  partsContainer: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  visiblePartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  visiblePartName: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
  },
  visiblePartChecks: {
    flexDirection: 'row',
    gap: 8,
  },
  visibleCheck: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#475569',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  visibleCheckBox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#94a3b8',
    color: '#fff',
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
    marginRight: 6,
    overflow: 'hidden',
  },
  visibleCheckBoxActive: {
    borderColor: '#fff',
  },
  visibleCheckText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  visibleCheckTextActive: {
    color: '#fff',
  },
  partRow: {
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    paddingBottom: 16,
  },
  partHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  partName: {
    color: '#e2e8f0',
    fontSize: 16,
    fontWeight: 'bold',
  },
  addPartImageButton: {
    backgroundColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#475569',
  },
  addPartImageButtonText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: 'bold',
  },
  partImageThumbContainer: {
    width: 60,
    height: 45,
    borderRadius: 6,
    position: 'relative',
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  partImageThumb: {
    width: '100%',
    height: '100%',
    borderRadius: 5,
  },
  removePartImageIcon: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: '#ef4444',
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removePartImageText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  partStatusGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#475569',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginRight: 8,
    marginBottom: 8,
  },
  statusButtonText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '600',
  },
  statusButtonTextActive: {
    color: '#fff',
  },
  imageGallery: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 20,
  },
  imageWrapper: {
    width: 80,
    height: 80,
    marginRight: 12,
    marginBottom: 12,
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  removeIcon: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: '#ef4444',
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#0f172a',
  },
  removeIconText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    lineHeight: 18,
  },
  addImageButton: {
    width: 80,
    height: 80,
    borderRadius: 12,
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  addImageText: {
    color: '#38bdf8',
    fontSize: 24,
    fontWeight: 'bold',
  },
  addImageSubtext: {
    color: '#38bdf8',
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
  },
  addCameraButton: {
    borderColor: '#38bdf8',
  },
  prominentButton: {
    borderWidth: 2,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  prominentButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  helperText: {
    color: '#94a3b8',
    fontSize: 12,
    marginBottom: 16,
  },
  subLabel: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  submitButton: {
    backgroundColor: '#0284c7',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  disabledButton: {
    opacity: 0.5,
  },
  letterheadBox: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  letterheadLabel: { color: '#64748b', fontSize: 10, fontWeight: 'bold', letterSpacing: 1.2 },
  letterheadFirm: { color: '#fff', fontSize: 20, fontWeight: 'bold', marginTop: 4 },
  letterheadDivider: { height: 1, backgroundColor: '#334155', marginVertical: 10 },
  letterheadReportTitle: { color: '#e2e8f0', fontSize: 15, fontWeight: 'bold' },
  letterheadHint: { color: '#94a3b8', fontSize: 12, lineHeight: 17, marginTop: 6 },
  linkButton: {
    marginTop: 12,
    backgroundColor: '#0ea5e9',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  linkButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  offerSection: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  signatureSection: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#334155',
  },
  signaturePreview: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    padding: 14,
    alignItems: 'flex-end',
    borderWidth: 1,
    borderColor: '#334155',
  },
  signaturePreviewText: { color: '#94a3b8', fontSize: 12 },
  signaturePreviewName: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginTop: 2 },
  signaturePreviewFirm: { color: '#64748b', fontSize: 11, marginTop: 2 },
  partNotesInput: {
    backgroundColor: '#0f172a',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#fff',
    fontSize: 14,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
});

export default ReportCreateScreen;
