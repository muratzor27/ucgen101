# ÜÇGEN 101 – Cezalı Okey (ilk oynanabilir prototip)

Bu proje statik web uygulamasıdır. Vercel'e ücretsiz yayınlanabilir; canlı oda senkronizasyonu Supabase ile yapılır. Domain satın almanız gerekmez; Vercel size `*.vercel.app` adresi verir.

## Kurulum (10-15 dk)

1. https://supabase.com adresinde ücretsiz hesap açın, New project oluşturun.
2. Project > SQL Editor > New query bölümüne `supabase.sql` dosyasının tamamını yapıştırıp Run'a basın.
3. Supabase > Project Settings > API bölümünden **Project URL** ve **anon/public key** değerlerini kopyalayın.
4. Database > Replication (veya Publications) bölümünde `rooms` tablosu için Realtime'ı etkinleştirin.
5. Bu klasörü GitHub'a yeni bir repository olarak yükleyin.
6. https://vercel.com adresinde GitHub ile giriş yapıp Add New > Project ile repository'yi import edin. Framework Preset: Other, Root Directory: `./`, Build Command boş, Output Directory `.` seçin ve Deploy'a basın.
7. Açılan `https://....vercel.app` adresini açın. İlk masa kurulumunda uygulama Supabase Project URL ve anon key soracak; girin. Aynı cihazda saklanır. Diğer oyuncular da ilk girişlerinde aynı iki değeri girer.
8. Bir kişi masa kursun, oda linkini diğer üç kişiye WhatsApp'tan göndersin.

## Prototipte bulunanlar
- 4 kişilik oda, davet kodu/linki, canlı oda state senkronizasyonu
- 106 taşlık deste, gösterge/okey belirleme, taş çekme ve atılanı alma
- Seri/grup açma için 101 ve önceki seri açılışından bir fazla kuralı
- Çift açma için 5 çift ve önceki çift açılışından bir fazla kuralı
- Tekli/eşli mod seçimi ve ceza tablosu iskeleti

## Önemli geliştirme notu
Bu, hemen dağıtıp arayüzü ve oda bağlantısını denemek için hazırlanmış ilk prototiptir; henüz tam kurallı/turnuva seviyesinde 101 motoru değildir. Özellikle taş işleme hedefi, göstergeyle çift joker kullanımı ve buna bağlı 101/260 gibi özel cezalar, sağındaki oyuncunun attığı taşı alıp açmasına yazılan 80/160 cezaları, seri/çift açana işleme 90/180 hesapları, işlek taş 101, okey atma 101, okeyle bitiş çarpanı, 202/404 ve el sonu ceza dağıtımı bir sonraki geliştirme aşamasında eksiksiz uygulanmalıdır. Mevcut ceza hesaplamasını gerçek oyun için kesin kabul etmeyin.

Ayrıca bu ilk sürümde oda durumunu istemci günceller; oda kodunu bilen herkes veritabanı kaydını değiştirebilir. Sadece arkadaş testi için kullanın. Güvenli sürümde hamleler sunucu tarafında doğrulanmalı ve kullanıcı/oda yetkilendirmesi eklenmelidir.
