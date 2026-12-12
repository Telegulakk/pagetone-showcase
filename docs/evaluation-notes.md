# PageTone (spotiDF) — Deney ve Değerlendirme Notları

Bu notlar, 537 sayfalık epik fantastik bir roman (302 tekil sahne) ve 114 parçalık yerel enstrümantal arşiv üzerinde toplanan 110+ dinleme kaydından elde edilen ölçümleri özetler.

## 1. Ortak 7 Eksenli Duygu Vektörü

Kitap sahneleri doğrudan metnin edebi türüyle değil, *"bu sahneye hangi fon müziği uyar?"* sorusuyla aynı 7 eksende (`0–5` ölçeği) puanlanır:

`sakin`, `huzun`, `gerilim`, `aksiyon`, `gorkemli`, `gizem`, `yolculuk`

Böylece metin ile müzik arasında ayrı bir çeviri katmanı gerekmez. Örneğin dramatik bir veda sahnesinde müzik açısından baskın eksen `aksiyon` değil `huzun` ve `sakin` olur.

## 2. Simetrik Uzaklık Neden Yetmedi? (`ActGate`)

Saf L1/mutlak uzaklık, düşük enerjili bir sahneye yüksek tempolu bir parçanın sızmasını yeterince cezalandıramadı:
- Düşük aksiyonlu okuma sahnelerinde müzik aksiyonu sahneden `Δaksiyon ≥ +2` fazla olduğunda, kaydedilen **17/17** dinlemede parça okur tarafından reddedildi.
- Bu gözlem üzerine yönlü ceza ve asimetrik aksiyon kapısı (`ActGate`: `scene.aksiyon <= 2` iken `Δaksiyon >= 2` elenir) eklendi.

## 3. İstem (Prompt) Kalibrasyonu (`v0.3 -> v0.6`)

İlk metin analizlerinde siyasi/sözlü tartışma sahnelerinin `aksiyon` puanı sistematik biçimde yükseliyordu. `aksiyon` tanımının fiziksel devinimle sınırlandırıldığı `v0.6` istemiyle yapılan 3v3 A/B testinde (3 bağımsız koşu):
- **14/14** sahne sınırı birebir eşleşti.
- **91/98 (%92,9)** hücrede koşular arası açıklık `≤ 0.5` puanda kaldı (ortalama `0.316`).

## 4. Havuz Kapsaması (302 Sahne × 114 Parça)

| Sürüm / Kural | Boş Havuz Sayısı (302 Sahnede) |
|---|---|
| `V2` (sabit `cost <= 8` eşiği) | 50 sahne |
| `V3` Sıkı | 22 sahne |
| `V3` Önerilen (yönlü kapı + yedek havuz) | 14 sahne |

## 5. Bilinen Sınırlar ve Sonraki Adımlar

- Uzun okuma oturumlarında canlı müdahale oranının (kaç kez şarkı geçildiği) ölçümü devam etmektedir.
- İki `<audio>` kanalı üzerinden eşit-güç (`equal-power`) crossfade geçişleri tam masaüstü sürümünde planlanmaktadır.
- Çevrimdışı müzik ön-analizinin açık kaynak ses omurgası (`MERT`/`CLAP`) üzerine damıtılması son aşama hedefidir.
