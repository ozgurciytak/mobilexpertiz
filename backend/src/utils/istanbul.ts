export const SUPPORTED_CITY = 'İstanbul';

export const ISTANBUL_DISTRICTS: string[] = [
  'Adalar',
  'Arnavutköy',
  'Ataşehir',
  'Avcılar',
  'Bağcılar',
  'Bahçelievler',
  'Bakırköy',
  'Başakşehir',
  'Bayrampaşa',
  'Beşiktaş',
  'Beykoz',
  'Beylikdüzü',
  'Beyoğlu',
  'Büyükçekmece',
  'Çatalca',
  'Çekmeköy',
  'Esenler',
  'Esenyurt',
  'Eyüpsultan',
  'Fatih',
  'Gaziosmanpaşa',
  'Güngören',
  'Kadıköy',
  'Kağıthane',
  'Kartal',
  'Küçükçekmece',
  'Maltepe',
  'Pendik',
  'Sancaktepe',
  'Sarıyer',
  'Silivri',
  'Sultanbeyli',
  'Sultangazi',
  'Şile',
  'Şişli',
  'Tuzla',
  'Ümraniye',
  'Üsküdar',
  'Zeytinburnu',
];

export const APPOINTMENT_SLOTS: string[] = [
  '10:00-12:00',
  '12:00-14:00',
  '14:00-16:00',
  '16:00-18:00',
  '18:00-20:00',
];

export const MAX_DAILY_APPOINTMENTS = APPOINTMENT_SLOTS.length; // 5 (her slotta 1 randevu)

export const DEFAULT_DISTRICT_PRICE = 2000;
export const DEFAULT_INSPECTOR_NAME = 'Burhan Fidan';

export const HAYRINIGOR_ISTANBUL_BRANCHES: Array<{
  title: string;
  city: string;
  district: string;
  address: string;
  phone: string;
}> = [
  {
    title: 'İstoç Hayrını Gör Oto Ekspertiz (Genel Merkez)',
    city: 'İstanbul',
    district: 'Bağcılar',
    address: 'Göztepe Mahallesi İstoç Oto Ticaret Merkezi 3. Cad. O Blok No: 4 İç Kapı No: 147, 34218 Bağcılar / İstanbul',
    phone: '0850 309 00 58',
  },
  {
    title: 'Esenyurt Merkez Hayrını Gör Oto Ekspertiz',
    city: 'İstanbul',
    district: 'Esenyurt',
    address: 'Ardıçlı, Doğan Araslı Blv. C1 Blok No: 234/D, Esenyurt / İstanbul',
    phone: '0533 260 98 58',
  },
  {
    title: 'Sancaktepe Otomer Hayrını Gör Oto Ekspertiz',
    city: 'İstanbul',
    district: 'Sancaktepe',
    address: 'Eyüp Sultan Mah., Yadigâr Sok. No: 40 Otomer Galericiler Sitesi B Blok Dükkan: 25, 34785 Sancaktepe / İstanbul',
    phone: '0540 558 52 58',
  },
  {
    title: 'Avcılar Otoport Hayrını Gör Oto Ekspertiz',
    city: 'İstanbul',
    district: 'Avcılar',
    address: 'Turgut Özal Mah., 70. Sk. B Blok İş Merkezi No: 42H/1 İç Kapı No: 6, 34500 Esenyurt / İstanbul',
    phone: '0541 711 94 34',
  },
  {
    title: 'Esenyurt Autopia Hayrını Gör Oto Ekspertiz',
    city: 'İstanbul',
    district: 'Esenyurt',
    address: 'Gökevler Mah., Adnan Kahveci Bulvarı, Autopia 1/4, 34513 Esenyurt / İstanbul',
    phone: '0549 001 52 55',
  },
  {
    title: 'Oto Center Hayrını Gör Oto Ekspertiz',
    city: 'İstanbul',
    district: 'Bağcılar',
    address: '100. Yıl, 2254 Sokak K Blok No: 22 Oto Center, 34218 Bağcılar / İstanbul',
    phone: '0540 310 61 61',
  },
  {
    title: 'Bayrampaşa Hayrını Gör Oto Ekspertiz',
    city: 'İstanbul',
    district: 'Bayrampaşa',
    address: 'Yıldırım, Millet Cd. No: 136/B, 34045 Bayrampaşa / İstanbul',
    phone: '0530 075 64 51',
  },
  {
    title: 'Rami Hayrını Gör Oto Ekspertiz',
    city: 'İstanbul',
    district: 'Eyüpsultan',
    address: 'Topçular, Talimhane Cd. Apek Bilge İş Merkezi, 34055 Eyüpsultan / İstanbul',
    phone: '0535 236 07 28',
  },
];

export const isWeekendDate = (dateStr: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return false;
  }
  const day = dt.getUTCDay(); // 0 = Pazar, 6 = Cumartesi
  return day === 0 || day === 6;
};

export const formatDateTR = (date: Date): string => {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const getTodayIstanbulDateStr = (): string => {
  // Türkiye UTC+3
  const nowTR = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return formatDateTR(nowTR);
};
