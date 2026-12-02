from parts import *
open('icon.svg','w').write(svg(sky() + moon(500, 420, 270) + village()))
# Android uyarlanabilir: ön plan güvenli alanda (merkez ~%60), arka plan tam kare
open('fg.svg','w').write(svg(moon(500, 455, 185)))
open('bg.svg','w').write(svg(sky() + village()))
open('mono.svg','w').write(svg(moon(500, 455, 185, mono=True)))
# Açılış ekranı ve favicon
open('splash.svg','w').write(svg(moon(500, 520, 330)))
open('favicon.svg','w').write(svg('<rect width="1024" height="1024" rx="220" fill="#16123A"/>' + moon(500, 520, 330, bat=False)))
