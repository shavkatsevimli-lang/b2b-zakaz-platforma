# Flutter App

Bu papka B2B zakaz platformaning Flutter varianti.

## Maqsad

- Android uchun ishlaydi
- iPhone uchun ishlaydi
- Bitta web asset kod bazasini `WebView` ichida ochadi

## Ishga tushirish

Flutter o'rnatilgandan keyin:

```bash
flutter pub get
flutter run
```

## iPhone uchun

iOS build faqat macOS ustida ishlaydi:

```bash
flutter create .
flutter pub get
flutter run -d iphone
```

Agar iOS papkasi hali yaratilmagan bo'lsa, `flutter create .` platform fayllarini generatsiya qiladi.

## Android uchun

```bash
flutter create .
flutter pub get
flutter run -d android
```
