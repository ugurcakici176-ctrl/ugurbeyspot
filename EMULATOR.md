# Yerel emülatör ortamı (admin geliştirme)

Canlı Firebase projesine (ugurbeyspot-51329) **hiç dokunmadan** admin panelini
yerelde, gerçek `firestore.rules` / `storage.rules` altında çalıştırmak için.

| Servis    | Port |
|-----------|------|
| Auth      | 9711 |
| Firestore | 8711 |
| Storage   | 9712 |
| Next dev  | 3006 |

Proje kimliği her zaman `demo-ugurbeyspot` (demo- ön eki: Firebase istemcisi gerçek
sunuculara gidemez). Emülatör UI kapalı.

## Çalıştırma

```sh
# 1. terminal: emülatörler (Java gerekir)
npm run emu

# 2. terminal: örnek veri (her çalıştırmada emülatörü temizleyip yeniden doldurur)
npm run emu:seed          # --no-clear: silmeden üzerine yazar

# 3. terminal: emülatöre bağlı Next dev sunucusu
npm run dev:emu           # http://localhost:3006/admin
```

Claude önizlemesi: `~/Projelerim/.claude/launch.json` → **ugurbeyspot-emu**
(emülatörler ayrıca açık olmalı).

## Test girişi (yalnız emülatör)

- E-posta: `admin@test.local`
- Şifre: `Test12345!`
- Rol: `super_admin` / `active`

Müşteri test hesapları (aynı şifre): `ayse@test.local`, `mehmet@test.local`, `ilkay@test.local`.

## Nasıl çalışır

- `NEXT_PUBLIC_FIREBASE_EMULATOR=1` → `lib/firebase.ts` sahte yapılandırma + `connect*Emulator`
  kullanır, Analytics kapalı.
- `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `FIREBASE_STORAGE_EMULATOR_HOST`
  → `lib/firebase-admin.ts` kimlik bilgisi istemeden `demo-ugurbeyspot` ile emülatöre bağlanır
  (`/api/admin/analytics` vb. sunucu rotaları da emülatörden okur).
- Hepsini `scripts/dev-emu.sh` ayarlar. Bayrak yokken (canlı build) davranış değişmez.
- `scripts/emu-seed.mjs` emülatör adresleri yerel değilse ya da proje kimliği canlıysa çalışmayı reddeder.
- "Şu an aktif" ziyaretçi sayısı 2 dakikalık penceredir; sıfırlanırsa `npm run emu:seed` yeniden çalıştır.
