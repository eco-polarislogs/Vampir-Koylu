/**
 * Ajan modu mekân seti (Türkçe). Her mekânda 7 rol; sakin sayısı rolden fazlaysa roller
 * tekrar eder. Statik veri — gizli değil: ajanın ekranındaki liste de buradan gelir.
 * Yeni mekân eklemek = bu listeye bir satır.
 */
export interface SpyLocation {
  id: string;
  name: string;
  roles: readonly string[];
}

export const LOCATIONS: readonly SpyLocation[] = [
  {
    id: 'hospital',
    name: 'Hastane',
    roles: [
      'Cerrah',
      'Hemşire',
      'Hasta',
      'Ziyaretçi',
      'Anestezi uzmanı',
      'Güvenlik görevlisi',
      'Stajyer doktor',
    ],
  },
  {
    id: 'school',
    name: 'Okul',
    roles: ['Öğretmen', 'Müdür', 'Öğrenci', 'Hademe', 'Kantinci', 'Veli', 'Rehber öğretmen'],
  },
  {
    id: 'airport',
    name: 'Havalimanı',
    roles: [
      'Pilot',
      'Kabin memuru',
      'Yolcu',
      'Gümrük memuru',
      'Bagaj görevlisi',
      'Kule kontrolörü',
      'Temizlik görevlisi',
    ],
  },
  {
    id: 'police',
    name: 'Karakol',
    roles: ['Komiser', 'Polis memuru', 'Şüpheli', 'Avukat', 'Muhabir', 'Tanık', 'Dedektif'],
  },
  {
    id: 'restaurant',
    name: 'Restoran',
    roles: [
      'Şef',
      'Garson',
      'Müşteri',
      'Bulaşıkçı',
      'Şarap uzmanı',
      'Restoran sahibi',
      'Yemek eleştirmeni',
    ],
  },
  {
    id: 'cinema',
    name: 'Sinema',
    roles: [
      'Gişe görevlisi',
      'İzleyici',
      'Makinist',
      'Mısırcı',
      'Yönetmen',
      'Güvenlik görevlisi',
      'Film eleştirmeni',
    ],
  },
  {
    id: 'space-station',
    name: 'Uzay istasyonu',
    roles: [
      'Komutan',
      'Mühendis',
      'Bilim insanı',
      'Astronot',
      'Doktor',
      'Uzay turisti',
      'Robot teknisyeni',
    ],
  },
  {
    id: 'pirate-ship',
    name: 'Korsan gemisi',
    roles: ['Kaptan', 'Tayfa', 'Aşçı', 'Esir', 'Gözcü', 'Topçu', 'Papağan bakıcısı'],
  },
  {
    id: 'circus',
    name: 'Sirk',
    roles: [
      'Palyaço',
      'Akrobat',
      'Hayvan terbiyecisi',
      'Sihirbaz',
      'Seyirci',
      'İp cambazı',
      'Bilet satıcısı',
    ],
  },
  {
    id: 'beach',
    name: 'Plaj',
    roles: [
      'Cankurtaran',
      'Dondurmacı',
      'Turist',
      'Sörfçü',
      'Fotoğrafçı',
      'Çocuk',
      'Şezlong kiracısı',
    ],
  },
  {
    id: 'bank',
    name: 'Banka',
    roles: [
      'Veznedar',
      'Şube müdürü',
      'Müşteri',
      'Soyguncu',
      'Güvenlik görevlisi',
      'Kredi danışmanı',
      'Temizlik görevlisi',
    ],
  },
  {
    id: 'hotel',
    name: 'Otel',
    roles: [
      'Resepsiyonist',
      'Kat görevlisi',
      'Bavul taşıyıcı',
      'Misafir',
      'Otel müdürü',
      'Barmen',
      'Aşçıbaşı',
    ],
  },
  {
    id: 'train',
    name: 'Tren',
    roles: [
      'Makinist',
      'Kondüktör',
      'Yolcu',
      'Büfe görevlisi',
      'Bilet kontrolörü',
      'Kaçak yolcu',
      'Turist',
    ],
  },
  {
    id: 'museum',
    name: 'Müze',
    roles: [
      'Rehber',
      'Küratör',
      'Ziyaretçi',
      'Güvenlik görevlisi',
      'Sanat öğrencisi',
      'Restoratör',
      'Hırsız',
    ],
  },
  {
    id: 'stadium',
    name: 'Futbol stadı',
    roles: [
      'Hakem',
      'Teknik direktör',
      'Futbolcu',
      'Taraftar',
      'Spiker',
      'Seyyar satıcı',
      'Kaleci',
    ],
  },
  {
    id: 'library',
    name: 'Kütüphane',
    roles: [
      'Kütüphaneci',
      'Öğrenci',
      'Yazar',
      'Araştırmacı',
      'Emekli okur',
      'Stajyer',
      'Kitap kurdu çocuk',
    ],
  },
  {
    id: 'wedding',
    name: 'Düğün salonu',
    roles: ['Gelin', 'Damat', 'Nikâh memuru', 'Fotoğrafçı', 'Davetli', 'Orkestra şefi', 'Garson'],
  },
  {
    id: 'campsite',
    name: 'Kamp alanı',
    roles: [
      'İzci lideri',
      'Kampçı',
      'Orman bekçisi',
      'Aşçı',
      'Çocuk',
      'Fotoğrafçı',
      'Doğa rehberi',
    ],
  },
  {
    id: 'submarine',
    name: 'Denizaltı',
    roles: [
      'Kaptan',
      'Sonar operatörü',
      'Mühendis',
      'Aşçı',
      'Telsizci',
      'Dalgıç',
      'Torpido uzmanı',
    ],
  },
  {
    id: 'salon',
    name: 'Kuaför',
    roles: [
      'Kuaför',
      'Çırak',
      'Müşteri',
      'Manikürcü',
      'Dükkân sahibi',
      'Gelin adayı',
      'Sıra bekleyen müşteri',
    ],
  },
  {
    id: 'bazaar',
    name: 'Pazar yeri',
    roles: ['Manav', 'Balıkçı', 'Müşteri', 'Zabıta', 'Hamal', 'Simitçi', 'Turist'],
  },
  {
    id: 'hammam',
    name: 'Hamam',
    roles: ['Tellak', 'Natır', 'Müşteri', 'Kasiyer', 'Turist', 'Çaycı', 'Masör'],
  },
  {
    id: 'farm',
    name: 'Çiftlik',
    roles: ['Çiftçi', 'Çoban', 'Veteriner', 'Traktör sürücüsü', 'Arıcı', 'Çocuk', 'Mevsimlik işçi'],
  },
  {
    id: 'tv-studio',
    name: 'Televizyon stüdyosu',
    roles: ['Sunucu', 'Kameraman', 'Yönetmen', 'Konuk', 'Seyirci', 'Makyöz', 'Ses teknisyeni'],
  },
  {
    id: 'castle',
    name: 'Ortaçağ kalesi',
    roles: ['Kral', 'Şövalye', 'Soytarı', 'Muhafız', 'Hizmetçi', 'Büyücü', 'Elçi'],
  },
];

export const locationById = (id: string): SpyLocation | undefined =>
  LOCATIONS.find((l) => l.id === id);
