# PageTone (spotiDF) — Mimari ve Çekirdek Sıralama Motoru

> **Durum Notu:** Bitirme projesi (**PageTone / spotiDF**) aktif geliştirme aşamasındadır. Bu vitrin deposu proje mimarisini, deney bulgularını ve bağımsız çalışan çekirdek sıralama motorunu (`core/`) paylaşır. Telifli kitap/ses dosyaları ve tam masaüstü istemci ayrı geliştirme deposunda tutulur.

## Problem ve Amaç

PDF kitap okurken mevcut müzik çalarlar sahnedeki duygu değişiminden habersiz rastgele parça çalar; sakin bir bölümün ortasında yüksek tempolu bir parça başladığında okuma akışı bozulur. PageTone, okunan sahnenin atmosferini yerel müzik arşiviyle eşleştirerek okuma sırasında manuel parça değiştirme ihtiyacını azaltmayı hedefler.

## Mimari Akış

```mermaid
flowchart LR
    A["PDF.js Okuyucu<br/>Paragraf Koordinat & Konum Takibi"] --> B["Yerel Python Sunucusu<br/>HTTP Range + JSONL Telemetri"]
    B --> C["pywebview Masaüstü Penceresi"]
    C --> D["MusicDirector (7 Eksen + ActGate)<br/>Sahne & Parça Eşleştirme"]
    D --> E["Yerel Ses Çalar"]
```

## 7 Eksenli Eşleştirme ve Doğrulanan Ölçümler

Kitap sahneleri ve yerel müzikler aynı 7 fon müziği ekseninde (`sakin`, `huzun`, `gerilim`, `aksiyon`, `gorkemli`, `gizem`, `yolculuk`; `0–5`) puanlanır. Eşleştirme motoru (`core/music-ranker.mjs`) mutlak farka ek olarak düşük aksiyonlu sahnelerde yüksek aksiyonlu parçaları eleyen asimetrik kapı (`ActGate`) uygular.

| Ölçüm / Deney | Kapsam | Sonuç |
|---|---|---|
| Asimetrik aksiyon elemesi (`Δaksiyon ≥ +2`) | Düşük aksiyonlu okuma sahneleri | **17 / 17** dinlemede reddedilen adaylar elendi |
| İstem (Prompt) v0.6 3v3 A/B tutarlılığı | 3 bağımsız koşu | **14 / 14** birebir sahne sınırı, **91 / 98 (%92,9)** hücrede açıklık ≤ 0.5 |
| Havuz kapsaması (boş havuz sayısı) | 302 sahne × 114 parça | `V2`: 50 boş sahne → `V3` Önerilen: **14** boş sahne |

Ayrıntılar için [docs/evaluation-notes.md](docs/evaluation-notes.md) dosyasına bakabilirsiniz.

## Çekirdek Motoru Çalıştırma ve Testler

Node.js (v18+) ile sentetik örnekler üzerinde (`examples/`) veya birim testlerinde (`tests/`) doğrudan çalıştırılabilir:

```bash
node examples/demo.mjs
node --test tests/music-ranker.test.mjs
```

## Demo Kaydı

<!-- Demo videosu/GIF eklendiğinde: ![PageTone Demo](media/demo.gif) -->
Kısa çalışma kaydı (`media/demo.gif`) yakında eklenecektir.
