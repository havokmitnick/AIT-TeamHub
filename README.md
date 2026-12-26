# AİT TeamHub

GitHub Pages + HTML/CSS/JavaScript + Supabase ile çalışan ortak takım çalışma alanı.

## Özellikler
- E-posta/şifre ile kayıt ve giriş
- Yönetici onayı bekleyen yeni üyeler
- Ortak not defteri: ekle, ara, düzenle, sil
- Görevler: sorumlu, son tarih, tamamlandı durumu
- Proje takvimi
- Duyuru panosu
- Yönetici için üye onaylama/askıya alma
- Supabase Row Level Security (RLS)

## 1. Supabase kurulumu
1. Supabase üzerinde yeni bir proje oluştur.
2. `supabase/schema.sql` dosyasının tamamını SQL Editor'e yapıştırıp çalıştır.
3. Project Settings > API bölümünden Project URL ve publishable/anon key bilgilerini al.
4. `js/config.example.js` dosyasını `js/config.js` adıyla kopyala.
5. `config.js` içindeki iki örnek değeri kendi proje bilgilerinle değiştir.

`config.js` dosyası public web uygulamasında bulunur. Buraya yalnızca Supabase publishable/anon anahtarı konur. `service_role` / secret anahtarı asla eklenmez.

## 2. İlk yöneticiyi belirleme
1. Uygulamadan kendi hesabını oluştur.
2. Supabase Dashboard > Authentication > Users bölümünde hesabını bul ve UUID değerini kopyala.
3. SQL Editor'de şu sorguyu kendi UUID değerinle çalıştır:

```sql
update public.profiles
set role = 'admin', status = 'active'
where id = 'BURAYA-USER-UUID';
```

4. Uygulamaya tekrar giriş yap. Üye Yönetimi sayfası görünür.
5. Yeni kayıt olan takım üyelerini buradan onayla.

Yeni hesaplar varsayılan olarak `pending` durumundadır ve yönetici onayı olmadan ortak verilere erişemez.

## 3. GitHub Pages yayını
1. GitHub'da `AIT-TeamHub` adında bir repository oluştur.
2. Bu klasördeki dosyaları repository'nin ana dizinine yükle.
3. `js/config.js` dosyasının da yüklendiğini kontrol et.
4. Repository > Settings > Pages bölümüne gir.
5. Build and deployment altında `Deploy from a branch` seç.
6. Branch olarak `main`, klasör olarak `/ (root)` seçip Save'e bas.
7. Yayın adresin birkaç dakika içinde görünür.

## 4. Yerel test
Python kuruluysa proje klasöründe:

```bash
python -m http.server 8000
```

Ardından `http://localhost:8000` adresini aç. `file://` üzerinden açma; JavaScript modülleri yerel web sunucusu gerektirir.

## Güvenlik ve sınırlar
- RLS politikaları veritabanı erişimini denetler.
- Tarayıcıya yalnızca publishable/anon anahtarı konur; bu anahtar tek başına gizli değildir, güvenlik RLS ile sağlanır.
- `service_role` anahtarını hiçbir zaman HTML/JS dosyalarına koyma.
- İlk yönetici hesabı SQL Editor üzerinden elle etkinleştirilir.
- Bu başlangıç sürümünde tüm aktif takım üyeleri ortak kayıtları düzenleyip silebilir. Daha ayrıntılı yetkiler sonraki sürümde eklenebilir.
- Supabase Auth e-posta doğrulama ayarlarını ve parola politikasını proje ayarlarından kontrol et.
