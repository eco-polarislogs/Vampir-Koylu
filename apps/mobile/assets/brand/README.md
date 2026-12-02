# Simge kaynağı

`icon.svg` ana simge. Katmanlar `gen.py` + `parts.py` ile üretilir (gökyüzü + köy, hilal + yarasa).

```
python gen.py   # *.svg üretir
```

SVG → PNG için herhangi bir tarayıcı/araç kullanılabilir (1024×1024; favicon 48×48).
Çıktılar: `assets/icon.png`, `android-icon-{foreground,background,monochrome}.png`,
`splash-icon.png`, `favicon.png`, `public/icon-{512,1024}.png`.
