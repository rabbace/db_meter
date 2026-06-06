# dB Meter — Desibel Ölçer

Android ve iOS için gerçek zamanlı ses seviyesi ölçer uygulaması.

## Özellikler

- Gerçek zamanlı dB ölçümü (mikrofon üzerinden)
- Görsel bar metre + tepe (peak) göstergesi
- Renk kodlu seviye gösterimi (sessiz → tehlikeli)
- Tepe değerini sıfırlama
- dB referans tablosu

## Kurulum

```bash
npm install
npx expo start
```

Expo Go uygulaması ile QR kodu tarayarak cihazınızda çalıştırabilirsiniz.

## Gereksinimler

- Node.js 18+
- Expo Go uygulaması (App Store / Google Play)
- Mikrofon izni (uygulama ilk açılışta ister)

## dB Seviyeleri

| Seviye | dB | Örnek |
|---|---|---|
| Sessiz | 0–30 | Kütüphane, ıssız doğa |
| Normal | 30–50 | Ev içi, fısıltı |
| Orta | 50–70 | Ofis, sohbet |
| Yüksek | 70–85 | Trafik, restoran |
| Tehlikeli | 85–100 | Konser, inşaat |
| Çok Tehlikeli | 100+ | Motor, patlama |
