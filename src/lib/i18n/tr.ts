/**
 * Turkish Dictionary (Primary Default)
 * Phoem — photo.emre.xyz
 */

import type { Dictionary } from './dictionary';

export const trDictionary: Dictionary = {
  locale: 'tr',
  nav: {
    home: 'Ana Sayfa',
    events: 'Etkinlikler',
    about: 'Hakkında',
    contact: 'İletişim',
    admin: 'Yönetim',
    connect: 'Bağlan',
    disconnect: 'Bağlantıyı Kes',
    createEvent: 'Etkinlik Albümü Oluştur',
  },
  home: {
    heroBadge: 'Açık Kaynak • Nostr Tabanlı • Blossom Medya Depolama',
    heroTitle: 'Etkinlikleriniz İçin',
    heroTitleHighlight: 'Egemen Fotoğraf Albümleri',
    heroDescription:
      'Meetup, konferans ve topluluk etkinlikleriniz için sansürsüz ve merkeziyetsiz fotoğraf galerileri. Katılımcılarınız kendi çektikleri fotoğrafları kriptografik imzalarıyla doğrudan albümünüze eklesin.',
    exploreEvents: 'Etkinlik Albümlerini Keşfet',
    addOrganisation: 'Organizasyon Ekle',
    createEventCta: 'Etkinlik Albümü Oluştur',
    nonNostrTitle: 'Fotoğraf yüklemek veya albüm açmak mı istiyorsunuz?',
    nonNostrDesc:
      'Phoem üzerinde etkinlik albümü oluşturmak veya etkinlik fotoğrafları yüklemek için bir Nostr hesabına ihtiyacınız vardır.',
    nonNostrLearnMore:
      'Nostr açık protokolü hakkında bilgi edinmek ve hemen ücretsiz bir hesap edinmek için nostr.org.tr ve nostr.com adreslerini ziyaret edebilirsiniz.',
    featuredTitle: 'Öne Çıkan Etkinlik Albümleri',
    featuredSubtitle:
      'Topluluklar ve bağımsız organizatörler tarafından paylaşılan en son etkinlik albümleri.',
    searchPlaceholder: 'Etkinlik, şehir veya etiket ara...',
    allEvents: 'Tüm Etkinlikleri Gör',
    communityCalloutTitle: 'Topluluğunuzla Birlikte Albüm Oluşturun',
    communityCalloutDesc:
      'Etkinlik bittiğinde herkesin telefonundaki fotoğrafları toplamak artık dert değil. Katılımcılarınız doğrudan albüm sayfasına girerek kendi çektikleri kareleri katkı olarak yükleyebilir.',
    communityCalloutCta: 'Etkinlikleri İncele',
    emptyEvents: 'Henüz gösterilecek etkinlik albümü bulunamadı.',
  },
  events: {
    title: 'Etkinlik Fotoğraf Albümleri',
    subtitle:
      'Nostr ağı üzerindeki açık topluluklar tarafından düzenlenen etkinlikler ve fotoğraf galerileri.',
    searchPlaceholder: 'Etkinlik adı, şehir veya #etiket ara...',
    filterAll: 'Tümü',
    filterSpeakingClub: 'Speaking Club',
    filterCosplay: 'Cosplay',
    filterCommunity: 'Topluluk',
    filterHackathon: 'Hackathon',
    filterConference: 'Konferans',
    filterMeetup: 'Buluşma',
    photosCount: 'fotoğraf',
    organizedBy: 'Düzenleyen:',
    viewAlbum: 'Albümü İncele',
    emptyResults: 'Aramanıza uygun etkinlik bulunamadı',
    emptyResultsDesc:
      'Farklı bir arama terimi veya filtre deneyebilir ya da yeni bir etkinlik albümü oluşturabilirsiniz.',
    noEventsTitle: 'Henüz Yayınlanmış Etkinlik Albümü Yok',
    noEventsDesc:
      'Nostr ağı üzerinde henüz bir etkinlik albümü bulunmuyor. Topluluğunuz veya organizasyonunuz için ilk albümü siz oluşturun.',
    createEventCta: 'Etkinlik Albümü Oluştur',
    backToAllEvents: 'Tüm Etkinliklere Dön',
  },
  org: {
    verifiedOrg: 'Doğrulanmış Organizasyon',
    aboutTitle: 'Organizasyon Hakkında',
    hostedEvents: 'Düzenlenen Etkinlik Albümleri',
    noEventsYet: 'Bu organizasyona ait henüz yayınlanmış etkinlik albümü yok.',
    contactNip05: 'NIP-05 Doğrulaması',
    lightningTip: 'Lightning Bahşiş / Destek',
    website: 'Web Sitesi',
    copyNpub: 'Npub Kopyala',
    copied: 'Kopyalandı!',
    sendZap: 'Zap Gönder',
    zapModalTitle: 'Organizasyona Zap Gönder',
    zapModalDesc:
      'Bu topluluğu ve etkinlik organizatörünü doğrudan Bitcoin Lightning zapleri ile destekleyin.',
    zapAmountLabel: 'Miktar (Satoshi)',
    zapCustomPlaceholder: 'Özel satoshi miktarı',
    zapMemoLabel: 'Yorum / Not (İsteğe Bağlı)',
    zapMemoPlaceholder: 'Harika etkinlikler ve fotoğraflar! ⚡',
    zapSendBtn: 'Zap Gönder',
    zapSuccessTitle: 'Zap Başarıyla Gönderildi!',
    zapSuccessDesc: 'sat doğrudan organizasyona aktarıldı.',
  },
  about: {
    title: 'Phoem Hakkında',
    subtitle:
      'Topluluklar ve organizasyonlar için açık kaynaklı, bağımsız etkinlik fotoğraf albümü uygulaması.',
    whatIsTitle: 'Bu Uygulama Nedir?',
    whatIsDesc:
      'Phoem, etkinlik düzenleyen toplulukların, konferansların ve bağımsız organizatörlerin fotoğraf albümlerini merkezi bir veri tabanına bağımlı olmadan paylaşmasını sağlayan açık bir platformdur.',
    step1Title: '1. Organizasyonunuzu Ekleyin',
    step1Desc:
      'Topluluğunuz için Nostr üzerinde açık bir profil ve kimlik oluşturun. Logonuzu, açıklamanızı ve sosyal bağlantılarınızı ekleyin.',
    step2Title: '2. Etkinlik Albümleri Oluşturun',
    step2Desc:
      'Düzenlediğiniz hackathon, buluşma veya konferans için tarih, konum ve kapak görseliyle yeni bir albüm açın.',
    step3Title: '3. Yüksek Çözünürlükte Yükleyin',
    step3Desc:
      'Resmi etkinlik fotoğraflarınızı Blossom sunucularına orijinal kalitelerinde yükleyin, EXIF verilerini koruyun.',
    step4Title: '4. Katılımcı Fotoğraflarını Toplayın',
    step4Desc:
      'Katılımcılarınız etkinlik sayfasına girerek kendi anılarını yükleyebilir. Resmi fotoğraflar ile topluluk fotoğrafları düzenli şekilde ayrı bölümlerde sergilenir.',
    sovereigntyTitle: 'Veri Egemenliği ve Bağımsızlık',
    sovereigntyDesc:
      'Fotoğraf anılarınızı kapalı şirket sunucularına veya hizmet kapanma risklerine teslim etmeyin. Açık protokoller (Nostr & Blossom) sayesinde albümleriniz her zaman bağımsız, kalıcı ve doğrudan sizin kontrolünüzde kalır.',
    ctaTitle: 'Hemen Kendi Organizasyon Albümünüzü Başlatın',
    ctaBtn: 'Yönetim Paneline Git',
  },
  contact: {
    title: 'İletişim & Topluluk',
    subtitle:
      'Geri bildirimlerinizi iletin, destek alın veya açık topluluğumuza katılın.',
    directChannels: 'Doğrudan İletişim Kanalları',
    nostrIdentity: 'Nostr Kimliği',
    lightningAddress: 'Lightning Destek Adresi',
    relayEndpoint: 'Platform Rölesi',
  },
  admin: {
    title: 'Yönetim Paneli',
    subtitle:
      'Organizasyon profillerinizi yönetin, yeni etkinlik albümleri oluşturun ve sistem istatistiklerini görüntüleyin.',
    menuDashboard: 'Gösterge Paneli',
    menuAddOrg: 'Organizasyon Ekle',
    menuCreateEvent: 'Etkinlik / Albüm Oluştur',
    menuProfile: 'Profilim',
    menuSettings: 'Ayarlar',
    statsOrgs: 'Organizasyonlar',
    statsEvents: 'Etkinlik Albümleri',
    statsPhotos: 'Fotoğraf Varlıkları',
    statsStorage: 'Blossom Depolama',
    relayStatus: 'Röle Durumu',
    relayConnected: 'Röle Ağı Aktif',
    blossomHealth: 'Medya Sunucusu Aktif',
    quickActions: 'Hızlı İşlemler',
    createEventCta: 'Yeni Etkinlik Aç',
    addOrgCta: 'Organizasyon Profili Oluştur',
    purgeCache: 'Önbelleği Temizle',
    dashboardTitle: 'Sistem ve Platform Göstergesi',
    dashboardSubtitle:
      'photo.emre.xyz ağ düğümleri, röle senkronizasyonu ve etkinlik metrikleri.',
    refresh: 'Yenile',
    statsLoadError:
      'Platform istatistikleri yüklenemedi. Yenile ile tekrar deneyebilirsiniz.',
    measuring: 'Ölçülüyor…',
    offline: 'Çevrim Dışı',
    online: 'Çevrim İçi',
    onlineWithLatency: 'Çevrim İçi • {ms}ms',
    orgsCaption: 'Kayıtlı Nostr profili',
    eventsCaption: 'Kind 31922 etkinliği',
    photosCaption: 'NIP-94 içerik kaydı',
    relayMeshTitle: 'Röle Ağı Durumu',
    relaysOnline: '{online}/{total} Çevrim İçi',
    cacheRelayLabel: 'Okuma Önbellek Rölesi (Toplu Üst Röleler)',
    primaryRelayLabel: 'Ana Çapa Rölesi (Yazma Korumalı)',
    publicRelayLabel: 'Genel Açık Röle',
    blossomServerTitle: 'Blossom Medya Sunucusu',
    endpointLabel: 'Uç Nokta:',
    authLabel: 'Yetkilendirme:',
    healthLabel: 'Sağlık:',
    reachable: 'Erişilebilir',
    reachableWithLatency: 'Erişilebilir • {ms}ms',
    unreachable: 'Erişilemiyor',
    quickCreateEvent: 'Etkinlik Aç',
    quickAddOrg: 'Org Ekle',
    addOrgSubtitle:
      'Topluluğunuz için Nostr üzerinde açık Kind 0 profili yayınlayın.',
    createEventSubtitle:
      "'event-album' etiketli yeni bir Kind 31922 etkinlik takvim albümü yayınlayın.",
    mobileMenuTitle: 'Yönetim Menüsü',
    toggleMenu: 'Menüyü aç/kapat',
    adminIdentity: 'Yönetici Kimliği',
    logout: 'Çıkış Yap',
    profileTitle: 'Yönetici Profili',
    profileSubtitle: 'Bağlı Nostr kimliğiniz ve yönetim yetkileriniz.',
    copy: 'Kopyala',
    copiedLabel: 'Kopyalandı',
    hexPubkey: 'Hex Pubkey:',
    signerType: 'İmzalayıcı Türü',
    adminExemption: 'Yönetici Muafiyeti',
    exemptionActive: 'Aktif (0 sats ücret)',
    settingsTitle: 'Platform Ayarları',
    settingsSubtitle:
      'Röle yapılandırması, Blossom sunucusu ve kenar önbellek yönetimi.',
    cacheTitle: 'Cloudflare Kenar Önbelleği (SWR)',
    cacheDesc:
      'Yalnızca ana sayfa ve etkinlik listesi adresleri temizlenir. Albüm sayfaları, önbellek süresi dolana kadar (en fazla birkaç dakika) eski kalabilir. Temizlik yalnızca bu isteği alan veri merkezinde geçerlidir.',
    purging: 'Temizleniyor...',
    purgeListings: 'Ana Sayfa ve Etkinlik Listelerini Temizle',
    purgeSuccess: 'Ana sayfa ve etkinlik listeleri temizlendi ({count} adres).',
    purgeFailed: 'Önbellek temizlenemedi: {message}',
    relayArchTitle: 'Röle Mimarisi',
    relayArchDesc:
      'çapa rölesi yönetici anahtarına özel korumalıdır. Topluluk organizatörleri ise genel açık federasyon rölelerine (Damus, Primal, Nos.lol) doğrudan yazmaktadır.',
    broadcastAuthor: 'Yazar Pubkey:',
    broadcastEventId: 'Olay Kimliği:',
    broadcastRegistration: 'Kayıt Türü:',
    broadcastBetaFree: 'Beta: Ücretsiz',
    broadcastRelayStatus: 'Röle Yayılım Durumu:',
    broadcastTimeout: 'Zaman Aşımı',
    publishFailed: 'Yayınlama başarısız oldu: {message}',
    formCheckFallback: 'Lütfen form alanlarını kontrol ediniz.',
  },
  adminGate: {
    verifyingTitle: 'Kriptografik kimlik doğrulanıyor...',
    verifyingDesc: 'Nostr imzalayıcı durumu kontrol ediliyor',
    loginTitle: 'Yönetici Girişi',
    loginDesc:
      'Yönetim paneli platform sahibine ve yetkili anahtara özeldir. NIP-07 eklentiniz (Alby/nos2x), Bunker veya nsec anahtarınız ile bağlanın.',
    connectBtn: 'Yönetici Anahtarıyla Bağlan',
    verifyFailed:
      'Yönetici doğrulaması başarısız oldu. Lütfen yeniden bağlanıp tekrar deneyin.',
    disconnect: 'Bağlantıyı Kes',
    unauthorizedTitle: 'Yetkisiz Nostr Anahtarı',
    accessDenied: 'Erişim Reddedildi',
    unauthorizedDesc:
      'Mevcut bağlı kimliğiniz platform yönetimi için yetkilendirilmemiştir.',
    connectedIdentity: 'Bağlı Kimliğiniz:',
    authorizedNpub: 'Yetkili Yönetici npub:',
    changeKey: 'Anahtarı Değiştir',
  },
  orgCreator: {
    title: 'Organizasyon Profili Oluştur',
    subtitle:
      'Nostr ağına NIP-01 Kind 0 meta veri profili oluşturur ve yayınlar.',
    keypairRequired:
      'Lütfen önce yeni organizasyon için bir anahtar çifti oluşturun ve kaydedin.',
    publishedTitle: 'Organizasyon Profili Başarıyla Yayınlandı!',
    step1Label: '1. Organizasyon Anahtar Çifti (Nostr Kimliği)',
    step1Desc:
      'Her organizasyon için tarayıcıda bağımsız bir Nostr anahtar çifti (npub/nsec) üretilir. Organizasyon profili bu anahtar ile imzalanır.',
    orgNpub: 'Organizasyon npub:',
    noKeyYet: 'Organizasyon için henüz anahtar üretilmedi.',
    reviewKeys: 'Anahtarları İncele / Yeniden Üret',
    generateKey: 'Yeni Anahtar Çifti Üret',
    step2Label: '2. Profil Bilgileri (Kind 0)',
    nameLabel: 'Organizasyon Kimliği / Rumuz *',
    displayNameLabel: 'Görünen Ad',
    aboutLabel: 'Açıklama / Hakkında',
    aboutPlaceholder:
      'Açık kaynaklı etkinlik fotoğrafçılığı ve medya organizasyonu.',
    pictureLabel: 'Avatar / Logo URL',
    bannerLabel: 'Banner Görseli URL',
    nip05Label: 'NIP-05 Kimliği',
    lud16Label: 'Lightning Adresi (LUD-16)',
    websiteLabel: 'Web Sitesi',
    publishing: 'Röle Ağına Yayınlanıyor...',
    submit: 'Profili İmzala ve Yayınla (Beta: Ücretsiz)',
  },
  eventCreator: {
    heading: 'Yeni Etkinlik Albümü Oluştur',
    intro:
      "Nostr röle ağına 'event-album' etiketli Kind 31922 takvim albümü yayınlar ve fotoğraflarınızı Blossom sunucusuna yükler.",
    createdTitle: 'Etkinlik Albümü Başarıyla Yayınlandı!',
    goNow: 'Hemen Git',
    redirectSuffix:
      'saniye içinde etkinlik detay sayfasına yönlendiriliyorsunuz...',
    uploadedPhotosLabel: 'Yüklenen Fotoğraflar:',
    uploadedPhotosValue: '{count} fotoğraf Blossom sunucusuna yüklendi',
    naddrLabel: 'Nostr naddr:',
    tabCreate: 'Yeni Albüm Oluştur',
    tabImport: 'Nostr ID / Bağlantısı ile Ekle',
    importTitle: 'Nostr Etkinliğini Albüm Dizini Takvimine Ekle',
    importDesc:
      'Ditto, Coracle, Amethyst veya başka bir Nostr istemcisinde oluşturduğunuz etkinlikleri (Kind 31922 / 31923) etkinlik bağlantısı veya naddr kimliği ile doğrudan aylık takvim listenize ekleyin. Olay çoğaltılmaz; doğrudan orijinal etkinlik referans gösterilir.',
    importIdLabel: 'Nostr Etkinlik Bağlantısı veya Kimliği *',
    importPlaceholder: 'https://ditto.pub/naddr1... veya naddr1..., nevent1...',
    fetchBtn: 'Etkinliği Getir',
    fetching: 'Aranıyor...',
    importExample:
      'Örnek: https://ditto.pub/naddr1qvzqqqrukvpzq3hnc... veya naddr1...',
    kindTimeBased: 'NIP-52 Zaman Bazlı (Kind 31923)',
    kindDateBased: 'NIP-52 Tarih Bazlı (Kind 31922)',
    targetList: 'Hedef Takvim Listesi:',
    importNote:
      'Etkinlik çoğaltılmayacak, doğrudan NIP-52 Kind 31924 listenize eklenecektir.',
    addToCalendar: 'Aylık Takvimime Ekle & Yayınla',
    addingToCalendar: 'Takvime Ekleniyor...',
    eventNotFound:
      'Etkinlik belirtilen rölelerde bulunamadı. Lütfen kimliği veya röleleri kontrol ediniz.',
    eventLoadFailed: 'Etkinlik yüklenemedi.',
    signInToAdd:
      'Etkinliği takvime eklemek için lütfen aktif bir Nostr anahtarıyla giriş yapınız.',
    listPurgeFailed:
      'Takvim listesi güncellendi ancak önbellek temizlenemedi: {message}',
    importSuccess:
      '"{title}" etkinliği başarıyla {month} takvim listenize eklendi ve genel dizine yayınlandı!',
    listUpdateFailed: 'Takvim listesi güncellenirken hata oluştu.',
    titleLabel: 'Etkinlik Başlığı *',
    titlePlaceholder: 'Speaking Club & Cosplay Topluluk Buluşması 2026',
    summaryLabel: 'Kısa Özet *',
    summaryPlaceholder:
      'Üç günlük açık kaynak geliştirici maratonu ve atölyeler.',
    descriptionLabel: 'Detaylı Açıklama',
    descriptionPlaceholder:
      'Etkinlik hakkında ayrıntılı bilgiler, sponsorlar ve program...',
    locationLabel: 'Konum / Şehir',
    locationPlaceholder: 'Berlin, Almanya',
    coverLabel: 'Kapak Görseli URL',
    startLabel: 'Başlangıç Tarihi ve Saati',
    endLabel: 'Bitiş Tarihi ve Saati',
    tagsLabel: "Etiketler (Virgülle ayırın, 'event-album' otomatik eklenir)",
    photosSectionTitle: 'Etkinlik Fotoğrafları Ekle (İsteğe Bağlı)',
    photosSelected: '{count} fotoğraf seçildi',
    photosHelp:
      'Albüm oluşturulurken doğrudan fotoğraf yükleyebilirsiniz. Önce etkinlik albümü (Kind 31922) yayınlanacak, ardından yüklenen fotoğraflar tek bir Kind 20 olayıyla albüme bağlanacaktır.',
    dropHere: 'Fotoğrafları buraya sürükleyin',
    orChoose: 'veya dosya seçin',
    formatsHint: 'JPEG, PNG, WebP (Otomatik hash hesaplanır ve EXIF ayıklanır)',
    removePhoto: 'Kaldır',
    analyzing: 'Analiz ediliyor...',
    genericError: 'Hata',
    analysisFailed: 'Analiz başarısız',
    photoValidationFailed: 'Fotoğraf doğrulaması başarısız',
    uploadFailed: 'Yükleme başarısız',
    signerRequired:
      'Etkinlik yayınlamak için aktif bir Nostr imzalayıcısı gereklidir.',
    partialFailure:
      'Etkinlik albümü yayınlandı fakat {count} fotoğraf yüklenemedi. Başarılı fotoğraflar tek bir Kind 20 olayıyla yayınlandı. Kalan fotoğrafları yeniden deneyebilirsiniz.',
    blossomFailure:
      'Etkinlik albümü yayınlandı fakat fotoğraflar Blossom sunucusuna aktarılamadı. Lütfen sunucu yetkilerini kontrol ediniz ve kalan fotoğrafları yeniden deneyiniz.',
    eventPurgeFailed:
      'Etkinlik yayınlandı ancak önbellek temizlenemedi: {message}',
    publishingEvent: 'Etkinlik Albümü Yayınlanıyor (1/2)...',
    uploadingPhotos: 'Fotoğraflar Yükleniyor ({done}/{total})...',
    retryRemaining: 'Kalan Fotoğrafları Yeniden Dene',
    submit: 'Etkinlik Albümünü İmzala ve Yayınla (Beta: Ücretsiz)',
  },
  album: {
    officialTab: 'Resmi Albüm',
    communityTab: 'Topluluk Fotoğrafları',
    uploadPhotos: 'Fotoğraf Yükle',
    contributePhotos: 'Fotoğraf Katkısı Yap',
    uploadOfficialTitle: 'Resmi Albüme Fotoğraf Ekle',
    uploadCommunityTitle: 'Topluluk Fotoğrafı Ekle',
    organizedBy: 'Düzenleyen:',
    zeroClsNote: 'Sıfır Kayma • Dinamik En Boy Oranı',
    noOfficialPhotos: 'Henüz resmi fotoğraf yüklenmedi',
    noOfficialDesc:
      'Organizatör henüz bu albüm için resmi fotoğrafları yayınlamadı.',
    noCommunityPhotos: 'Henüz topluluk fotoğrafı yok',
    noCommunityDesc:
      'Bu etkinlikte miydiniz? Kendi fotoğraflarınızı ilk yükleyen siz olun!',
    backToEvents: 'Tüm Etkinliklere Dön',
    officialDesc:
      'Etkinlik organizatörü tarafından doğrudan imzalanıp yayınlanan yüksek çözünürlüklü fotoğraflar.',
    communityDesc:
      'Etkinliğe katılan topluluk üyeleri tarafından paylaşılan kareler.',
    downloadHighRes: 'İndir',
  },
  auth: {
    modalTitle: 'Nostr Hesabı ile Bağlan',
    modalDesc:
      'Etkinlik albümü açmak ve fotoğraf yüklemek için Nostr açık protokolüyle bağlanın. Özel anahtarınız sunucuya asla gönderilmez.',
    tabExtension: 'Tarayıcı Eklentisi (NIP-07)',
    tabBunker: 'Nostr Connect (Bunker)',
    tabKey: 'Özel Anahtar (nsec)',
    tabReadOnly: 'Salt Okunur (npub)',
    extensionTitle: 'Tarayıcı Eklentisi ile Giriş (Önerilen)',
    extensionDesc:
      'Alby, nos2x, Amber veya benzeri bir NIP-07 eklentisi kullanarak güvenle giriş yapın. Anahtarınız tarayıcınızdan asla çıkmaz.',
    extensionConnectBtn: 'Eklenti ile Bağlan',
    extensionNotFound: 'NIP-07 destekli tarayıcı eklentisi bulunamadı.',
    extensionInstallHelp:
      'Giriş yapmak için Alby veya nos2x eklentisini yükleyebilir ya da diğer yöntemleri deneyebilirsiniz.',
    bunkerTitle: 'Nostr Connect (NIP-46) ile Bağlantı',
    bunkerDesc:
      'Uzak imzalayıcınız veya mobil cüzdanınızla QR kod veya bağlantı adresi üzerinden güvenle eşleşin.',
    bunkerModeInput: 'Bağlantı Adresi',
    bunkerModeQr: 'QR ile Eşleş',
    bunkerPlaceholder: 'bunker://... veya kullanici@nsec.app',
    bunkerConnectBtn: 'Bunker ile Bağlan',
    bunkerConnecting: 'Bunker Bağlanıyor...',
    bunkerScanNotice:
      'Amber veya herhangi bir Nostr Connect istemcisiyle tarayın',
    copyPairingUri: 'Eşleşme Adresini Kopyala',
    copiedPairingUri: 'Adres Kopyalandı',
    keyTitle: 'Nostr Özel Anahtarı (nsec)',
    keyPlaceholder: 'nsec1...',
    keyConnectBtn: 'Anahtar ile Giriş Yap',
    keyVolatileNotice:
      'Yalnızca geçici oturum belleğinde tutulur. Hiçbir sunucuya kaydedilmez.',
    keyValidating: 'Doğrulanıyor...',
    orCreateNew: 'veya yeni kimlik oluştur',
    generateKeypairBtn: 'Tarayıcıda Yeni Anahtar Çifti Üret',
    readOnlyTitle: 'Salt Okunur Mod (Görüntüleyici)',
    readOnlyPlaceholder: 'npub1...',
    readOnlyConnectBtn: 'Profil Olarak İncele',
    readOnlyNotice:
      'Albümleri ve fotoğrafları gezebilirsiniz. Fotoğraf imzalama ve yükleme yetkisi yoktur.',
    loggedInAs: 'Bağlı Hesap:',
    copyNpub: 'Npub Kopyala',
    disconnect: 'Bağlantıyı Kes',
    helpNotice:
      'Hesabınız yok mu? nostr.org.tr üzerinden saniyeler içinde ücretsiz bir Nostr kimliği oluşturabilirsiniz.',
  },
  keypair: {
    title: 'Yeni Nostr Kimliği Oluşturuldu',
    description:
      'Özel anahtarınızı güvenli bir yere kaydedin. Kaybolması durumunda kurtarılamaz.',
    warningTitle: 'Kritik Güvenlik Uyarısı',
    warningText:
      'nsec anahtarınız kimliğiniz, albümleriniz ve fotoğraflarınız üzerinde tam yetki sağlar. photo.emre.xyz anahtarınızı hiçbir sunucuda saklamaz.',
    npubLabel: 'Açık Anahtar (npub)',
    shareFreely: 'Serbestçe Paylaşılabilir',
    nsecLabel: 'Gizli Özel Anahtar (nsec)',
    keepSecret: 'Gizli Tutun',
    showKey: 'Özel anahtarı göster',
    hideKey: 'Özel anahtarı gizle',
    copy: 'Kopyala',
    copied: 'Kopyalandı',
    exportBackupTitle: 'Yedek Dosyasını İndir',
    exportBackupDesc:
      'Anahtar yapılandırma dosyanızı güvenli JSON formatında bilgisayarınıza kaydedin.',
    downloadBackupBtn: 'Yedek Dosyasını İndir',
    confirmAcknowledge:
      'nsec anahtarımı güvenli bir yere kaydettim veya yedekledim. Kaybolması durumunda geri alınamayacağını anlıyorum.',
    proceedBtn: 'Organizasyonuma Devam Et',
  },
  upload: {
    modalTitle: 'Fotoğrafları Yükle',
    modalDesc:
      'Fotoğraflar Blossom medya sunucusuna orijinal kalitede aktarılır ve SHA-256 ile doğrulanır.',
    dropzoneText: 'Yüklemek için fotoğrafları buraya sürükleyin veya tıklayın',
    dropzoneSubtext:
      'JPEG, PNG, WebP desteklenir • Boyutlar istemci tarafında otomatik çıkarılır',
    selectFilesBtn: 'Dosyaları Seç',
    supportedFormats: 'JPEG, PNG, WEBP • Maks. 50 MB / dosya',
    uploadProgress: 'Fotoğraflar yükleniyor...',
    uploadSuccess: 'Fotoğraflar başarıyla yüklendi ve albüme eklendi!',
    uploadError: 'Yükleme sırasında hata oluştu. Lütfen tekrar deneyin.',
    cancelBtn: 'İptal',
    closeBtn: 'Kapat',
    submitBtn: 'Yüklemeyi Başlat',
    queueTitle: 'Yükleme Kuyruğu',
    clearQueue: 'Kuyruğu Temizle',
    successTitle: 'Yükleme ve Yayınlama Tamamlandı!',
    successDesc:
      'Tüm fotoğraflar Blossom sunucusuna yüklendi ve Nostr röle ağına başarıyla duyuruldu.',
    authRequiredNotice:
      'Fotoğraf yüklemek ve imzalamak için Nostr hesabı gereklidir.',
    connectBtn: 'Nostr ile Giriş Yap',
    noAccountNotice: 'Hesabınız yok mu?',
    readOnlyNotice: 'Gözlemci modunda (salt okunur) fotoğraf imzalanamaz.',
    readOnlyConnectBtn: 'İmzalayıcı ile Bağlan',
    readOnlyExplanation:
      'Fotoğraflarınızı Nostr protokolünde yayınlamak için NIP-07 eklentisi, Nostr Connect (Bunker) veya gizli anahtarınızla bağlanmanız gerekmektedir.',
    publishingBtn: 'Fotoğraflar Yayınlanıyor...',
    uploadCountBtn: 'Fotoğrafları Yükle ({count} Fotoğraf - Ücretsiz)',
    uploadBtn: 'Fotoğrafları Yükle',
    uploadPartialError:
      'bazı fotoğraflar yüklenemedi. Lütfen kuyruktaki hata ayrıntılarını kontrol ediniz.',
    uploadServerFailed:
      'Fotoğraflar Blossom sunucusuna yüklenemedi. Sunucu izinlerinizi kontrol ediniz veya üst menüden başka bir sunucu seçip tekrar deneyiniz.',
  },
  lightbox: {
    of: '/',
    communityBadge: 'Topluluk Katkısı',
    exifInfo: 'EXIF Bilgisi',
    downloadWatermarked: 'İndir',
    downloadFullRes: 'İndir',
    download: 'İndir',
    photographicMetadata: 'Fotoğrafik Meta Veriler',
    caption: 'Açıklama / Başlık',
    cameraOptics: 'Kamera ve Optik',
    camera: 'Kamera',
    lens: 'Lens',
    focalLength: 'Odak Uzaklığı',
    exposureParameters: 'Pozlama Parametreleri',
    shutter: 'Enstantane',
    aperture: 'Diyafram',
    iso: 'ISO',
    auto: 'Otomatik',
    technicalInfo: 'Teknik Dosya Bilgisi',
    dimensions: 'Çözünürlük',
    aspectRatio: 'En Boy Oranı',
    format: 'Biçim',
    captured: 'Çekim Tarihi',
    provenance: 'Menşe ve Nostr Kaydı',
    sha256Hash: 'SHA-256 İçerik Özeti:',
    authorPubkey: 'Yükleyen Anahtarı:',
    copyHash: 'SHA-256 Kopyala',
    copiedHash: 'Kopyalandı',
    prevPhoto: 'Önceki Fotoğraf (Sol Ok)',
    nextPhoto: 'Sonraki Fotoğraf (Sağ Ok)',
    jumpToPhoto: '{index}. fotoğrafa git',
    close: 'Kapat (Esc)',
  },
  lightning: {
    title: 'Lightning Ödemesi',
    tabWebln: 'WebLN',
    tabNwc: 'NWC',
    tabQr: 'QR / Fatura',
    adminBadge: 'Yönetici (0 sats)',
    authRequiredTitle: 'Kimlik Doğrulaması Gerekli',
    authRequiredDesc:
      'Ücretli işlemleri onaylamak ve kapatmak için aktif bir Nostr kimliği gereklidir.',
    closeBtn: 'Kapat',
    adminExemptTitle: 'Yönetici Muafiyeti Aktif',
    adminExemptDesc:
      'Kimliğiniz platform yöneticisiyle eşleşmektedir. Tüm işlem ücretleri otomatik olarak 0 sats üzerinden muaf tutulur.',
    adminBypassBtn: 'Ücretsiz Yönetici Onayı ile Devam Et',
    settledTitle: 'Ödeme Başarıyla Tamamlandı!',
    settledDesc:
      'sats başarıyla ödendi. Ödeme kanıtı röle üzerinde doğrulandı.',
    preimageLabel: 'Ödeme Ön-Görüntüsü (Preimage)',
    continueBtn: 'Devam Et',
    weblnDetected: 'WebLN Tarayıcı Cüzdanı Algılandı',
    weblnDesc:
      'Ödemeyi tarayıcı cüzdanınız (Alby vb.) üzerinden doğrudan onaylayın.',
    weblnPayBtn: 'WebLN ile Öde',
    weblnConfirming: 'WebLN ile Onaylanıyor...',
    weblnNotFound:
      'Bu tarayıcıda WebLN eklentisi bulunamadı. Alby kurabilir veya QR kod ile ödeyebilirsiniz.',
    installAlby: 'Alby Eklentisini Yükle',
    payQrInstead: 'QR Kod ile Öde',
    nwcConnected: 'Bağlı NWC Cüzdanı',
    nwcDisconnect: 'Bağlantıyı Kes',
    nwcPayBtn: 'NWC ile Öde',
    nwcExecuting: 'NWC Ödemesi Gerçekleştiriliyor...',
    nwcLabel: 'NIP-47 Bağlantı Adresi',
    nwcPlaceholder: 'nostr+walletconnect://...',
    nwcSaveBtn: 'NWC Cüzdanını Kaydet ve Bağla',
    generatingInvoice: 'NIP-57 zap faturası oluşturuluyor...',
    openInWallet: 'Cüzdanda aç',
    awaitingRelay: 'Röle onayı bekleniyor...',
  },
  footer: {
    nostrOrgTrProject: 'Bir nostr.org.tr projesidir',
    tagline: 'Etkinlik Fotoğraf Albümü Platformu • Nostr • Blossom Medya',
    openSourceDesc:
      'Açık kaynaklı, sansürsüz ve bağımsız topluluk fotoğraf albümü platformu.',
    policy: 'Gizlilik ve Fotoğraf Politikası',
    deleteRequest: 'Fotoğraf Kaldırma Talebi',
  },
  common: {
    loading: 'Yükleniyor...',
    error: 'Bir hata oluştu',
    retry: 'Yeniden Dene',
    back: 'Geri Dön',
    save: 'Kaydet',
    copied: 'Kopyalandı',
  },
  blossom: {
    serverLabel: 'Medya Sunucusu (Blossom)',
    recommendedServers: 'Önerilen Blossom Sunucuları',
    customServer: 'Özel Sunucu',
    addCustomServer: 'Özel Sunucu Adresi Ekle...',
    communityNotice:
      'nostr.org.tr topluluk üyelerine açıktır. Üye anahtarınızla NIP-98 imzalı yükleme yapabilirsiniz.',
    privateNotice:
      'Özel Sunucu: Yetkili organizasyon veya yönetici anahtarları ile erişilebilir.',
    primalNotice:
      'Hızlı genel erişimli varsayılan Blossom CDN. Herkese açıktır.',
    freeBetaBadge: 'Beta: Ücretsiz',
  },
  policy: {
    title: 'Topluluk Politikası ve Kişisel Haklar',
    subtitle:
      'Phoem, açık protokoller (Nostr ve Blossom) üzerinde çalışan egemen bir etkinlik fotoğrafı platformudur. Kişisel mahremiyet, görüntü hakkı ve içerik kaldırma ilkelerimiz aşağıda detaylandırılmıştır.',
    badge: 'Şeffaflık & Egemenlik',
    sovereigntyTitle: '1. Dağıtık ve Egemen Mimari',
    sovereigntyDesc:
      'Phoem merkezi bir veritabanı veya kapalı bir bulut deposu barındırmaz. Fotoğraf meta verileri Nostr rölelerinde kriptografik olarak imzalanmış etkinlikler olarak yaşar. Görseller ise içerik adreslenebilir (SHA-256) açık Blossom sunucularında tutulur.',
    likenessRightsTitle: '2. Kişisel Görüntü Hakkı ve Mahremiyet',
    likenessRightsDesc:
      'Her birey kendi yüz ve beden görüntüsü üzerinde vazgeçilmez bir hakka sahiptir (KVKK, GDPR ve evrensel kişilik hakları). Bir etkinlik albümünde yer alan herhangi bir fotoğrafta kendinizi görmeniz ve kaldırılmasını istemeniz durumunda, bu talebiniz meşru ve önceliklidir.',
    photographerDutiesTitle: '3. Fotoğrafçı ve Organizatör Yükümlülükleri',
    photographerDutiesDesc:
      'Phoem üzerinde albüm oluşturan ve fotoğraf yükleyen tüm topluluk üyeleri; etkinlik katılımcılarının rızasına saygı göstermeyi, mahremiyeti ihlal edici veya hassas anları paylaşmamayı ve gelen kaldırma taleplerini ivedilikle yerine getirmeyi taahhüt eder.',
    technicalDeletionTitle: '4. Teknik Olarak Silme Nasıl Çalışır?',
    technicalDeletionDesc:
      'Merkezi platformların aksine dağıtık ağlarda silme işlemi şu katmanlarda gerçekleşir:',
    blossomMechanism:
      'Blossom Sunucusundan Silme (BUD-01 / BUD-02): Fotoğrafı yükleyen kişi, NIP-98 imzalı Kind 24242 delete yetkilendirmesi ile görseli Blossom sunucusundan kalıcı olarak silebilir.',
    nostrMechanism:
      'Nostr Etkinlik Silme (NIP-09): Fotoğrafçı veya albüm küratörü, Nostr üzerinde Kind 5 (deletion) etkinliği yayınlayarak veya albüm listesini güncelleyerek fotoğraf referansını kaldırır.',
    resolutionStepsTitle: '5. Bir Fotoğrafın Kaldırılması İçin Adımlar',
    step1Title: '1. Adım: Fotoğrafı Yükleyen Kişiye Ulaşın (Doğrudan)',
    step1Desc:
      'Her fotoğrafın sağlayıcısı (pubkey / npub) kriptografik olarak bellidir. "Fotoğraf Kaldırma Talebi" sayfamızı kullanarak fotoğrafçıya Nostr üzerinden anında şifreli mesaj (DM) veya açık istemciler (Primal, njump, Coracle) üzerinden ulaşabilirsiniz.',
    step2Title: '2. Adım: Organizatör ile İletişime Geçin',
    step2Desc:
      'Fotoğrafçıya ulaşılamaması durumunda, albümün sahibi olan organizatör etkinliği güncelleyerek ilgili kareyi albümden çıkarabilir.',
    step3Title: '3. Adım: Blossom ve Platform Moderasyonuna Bildirin',
    step3Desc:
      'İçerik sahibinin yanıtsız kaldığı durumlarda görselin barındırıldığı Blossom sunucusuna bildirimde bulunabilir veya Phoem istemci düzeyinde engellenmesi için bize ulaşabilirsiniz.',
    ctaTitle: 'Kendinize ait bir fotoğraf mı gördünüz?',
    ctaDesc:
      'Fotoğrafın hash bilgisi ve yükleyen kişinin Nostr adresiyle doğrudan kaldırma talebi oluşturun.',
    ctaBtn: 'Kaldırma Talebi Oluştur',
  },
  deleteRequest: {
    title: 'Fotoğraf Kaldırma Talebi',
    subtitle:
      'Bir etkinlik albümünde kendinize ait bir fotoğraf gördüyseniz ve kaldırılmasını istiyorsanız, aşağıdaki araç üzerinden fotoğrafı yükleyen kişiye doğrudan ulaşabilir veya moderasyon talebi iletebilirsiniz.',
    badge: 'Kişisel Haklar & Mahremiyet',
    introAlert:
      'Phoem açık bir protokoldür; fotoğraflar doğrudan fotoğrafçıların Blossom sunucularında barındırılır. Bu form, fotoğrafı yükleyen kişiye Nostr üzerinden ulaşmanız için gerekli bilgileri ve hazır mesaj şablonunu hazırlar.',
    formTitle: 'Fotoğraf ve Yükleyici Bilgileri',
    photoHashLabel: 'Fotoğraf SHA-256 Hash Kodu',
    photoHashPlaceholder: 'Örn: a3f5b8c... (64 karakterli hex hash)',
    photoUrlLabel: 'Fotoğraf / Görsel Adresi (URL)',
    photoUrlPlaceholder: 'https://cdn.example.com/sha256...',
    uploaderLabel: 'Fotoğrafı Yükleyen Kişi (Nostr Pubkey veya npub)',
    uploaderPlaceholder: 'npub1... veya 64 karakterli hex pubkey',
    albumLabel: 'Etkinlik / Albüm Bilgisi',
    albumPlaceholder: 'Etkinlik adı veya naddr...',
    reasonLabel: 'Kaldırma Talebi Nedeni',
    reasonLikeness: 'Bu fotoğrafta ben varım ve yayınlanmasına rızam yok',
    reasonCopyright: 'Telif hakkı bana ait / izinsiz çekim',
    reasonPrivacy: 'Kişisel mahremiyet veya hassas içerik',
    reasonOther: 'Diğer / Açıklama gerektiren durum',
    additionalDetailsLabel: 'Ek Açıklama (İsteğe bağlı)',
    additionalDetailsPlaceholder:
      'Fotoğrafçıya iletmek istediğiniz ek bir not...',
    contactUploaderTitle: 'Fotoğrafçıya Ulaşın',
    contactUploaderDesc:
      'Fotoğrafı sistemden ve Blossom sunucusundan yalnızca yükleyen kişi kalıcı olarak silebilir. Aşağıdaki kanallardan fotoğrafçıya mesaj gönderebilirsiniz:',
    openInPrimal: "Primal'da Aç & DM At",
    openInNjump: "njump'ta Profili Görüntüle",
    openInCoracle: "Coracle'da Aç",
    openInNostrApp: 'Nostr İstemcinizde Aç (nostr:)',
    copyMessageBtn: 'Talep Metnini Kopyala',
    messageCopied: 'Talep metni panoya kopyalandı!',
    messageTemplateLabel: 'Fotoğrafçıya Gönderilecek Hazır Mesaj',
    sendDirectDm: 'Doğrudan Nostr DM Gönder',
    loginToSendDm:
      'Bu talebi doğrudan mesaj olarak göndermek için Nostr hesabınızla giriş yapın.',
    logInBtn: 'Nostr ile Giriş Yap',
    dmSentSuccess: 'Mesajınız Nostr üzerinden başarıyla iletildi!',
    fallbackTitle: 'Fotoğrafçı Yanıt Vermezse Ne Yapabilirsiniz?',
    fallbackDesc:
      'Fotoğrafçı makul bir süre içinde yanıt vermezse aşağıdaki adımlarla devam edebilirsiniz:',
    blossomTakedownTitle: '1. Blossom Medya Sunucusu Kaldırma Talebi',
    blossomTakedownDesc:
      'Fotoğrafın barındırıldığı sunucu adresinin iletişim kanallarına (veya abuse@ adresine) SHA-256 hash kodunu belirterek hak ihlali bildiriminde bulunabilirsiniz.',
    escalateToPlatform:
      '2. Phoem İstemci Engelleme Bildirimi: nostr@photo.emre.xyz e-posta adresine veya NIP-05 adresimize durumu bildirebilirsiniz; görsel Phoem arayüzünden filtrelenecektir.',
    emptyUploaderNotice:
      'Lütfen yukarıdaki forma fotoğrafın SHA-256 hash kodunu veya fotoğrafı yükleyen kişinin Nostr adresini girin.',
    invalidHashNotice: 'Geçersiz SHA-256 hash kodu.',
    resolvedNpub: 'Çözümlenen Nostr Adresi',
    copyNpub: 'npub Kopyala',
    copiedNpub: 'Kopyalandı',
    readPolicyLink: 'Gizlilik ve Fotoğraf Politikamızı İnceleyin',
    howItWorksTitle: 'Kaldırma Süreci Nasıl İşler?',
    step1Guide:
      '1. Fotoğrafın detaylarından (veya albümdeki Lightbox bilgi menüsünden) SHA-256 kodunu alın.',
    step2Guide:
      '2. Yükleyicinin açık profilini açarak hazırlanan metinle birlikte fotoğrafı silmesini rica edin.',
    step3Guide:
      '3. Yükleyici Blossom sunucusundan Kind 24242 imzasıyla fotoğrafı silerek kaldırır.',
  },
};
