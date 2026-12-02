BAT = ("M0,-8 C9,-24 19,-26 25,-15 C44,-38 78,-44 102,-30 C88,-24 82,-10 84,6 "
       "C71,-5 56,-5 49,9 C41,-2 29,-1 22,11 C15,5 8,8 0,20 C-8,8 -15,5 -22,11 "
       "C-29,-1 -41,-2 -49,9 C-56,-5 -71,-5 -84,6 C-82,-10 -88,-24 -102,-30 "
       "C-78,-44 -44,-38 -25,-15 C-19,-26 -9,-24 0,-8 Z "
       "M-9,-14 L-8,-30 L-2,-19 L2,-19 L8,-30 L9,-14 Z")
def sky(stars=True):
    s = '''<defs>
  <radialGradient id="sky" cx="50%" cy="38%" r="75%">
    <stop offset="0" stop-color="#33267A"/><stop offset="0.45" stop-color="#16123A"/><stop offset="1" stop-color="#07080F"/>
  </radialGradient>
  <radialGradient id="win" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FFD98A" stop-opacity="0.9"/><stop offset="1" stop-color="#F5B33D" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1024" height="1024" fill="url(#sky)"/>'''
    if stars:
        for x,y,r,o in [(150,170,4,.9),(260,90,3,.6),(840,140,5,.9),(905,300,3,.6),(120,420,3,.5),(780,70,3,.5),(940,520,4,.7),(70,250,2.5,.5),(330,230,2.5,.5),(690,200,2.5,.4)]:
            s += f'<circle cx="{x}" cy="{y}" r="{r}" fill="#F2F0FA" opacity="{o}"/>'
    return s
def village():
    return '''
<path d="M0,830 C140,780 260,800 380,830 C520,790 700,770 1024,820 L1024,1024 L0,1024 Z" fill="#0E0C24"/>
<g fill="#05050B">
  <path d="M0,880 C180,850 330,860 512,880 C700,860 860,850 1024,870 L1024,1024 L0,1024 Z"/>
  <path d="M170,880 L170,800 L225,750 L280,800 L280,880 Z"/>
  <path d="M300,885 L300,820 L345,780 L390,820 L390,885 Z"/>
  <path d="M800,880 L800,760 L830,760 L830,700 L855,640 L880,700 L880,760 L910,760 L910,880 Z"/>
  <path d="M600,885 L600,810 L660,760 L720,810 L720,885 Z"/>
</g>
<circle cx="225" cy="822" r="36" fill="url(#win)"/><rect x="214" y="808" width="22" height="28" rx="3" fill="#F5B33D"/>
<circle cx="660" cy="830" r="34" fill="url(#win)"/><rect x="650" y="818" width="20" height="26" rx="3" fill="#F5B33D"/>
<circle cx="855" cy="790" r="28" fill="url(#win)"/><path d="M846,805 L846,786 A9,9 0 0 1 864,786 L864,805 Z" fill="#F5B33D"/>'''

def moon(cx, cy, r, bat=True, mono=False):
    fill = "#FFFFFF" if mono else "url(#moonfill)"
    s = ''
    if not mono:
        s += f'''<defs>
  <linearGradient id="moonfill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBF8FF"/><stop offset="1" stop-color="#B9A6FF"/></linearGradient>
  <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0.55" stop-color="#B9A6FF" stop-opacity="0.45"/><stop offset="1" stop-color="#7C5CFF" stop-opacity="0"/></radialGradient>
</defs>
<circle cx="{cx}" cy="{cy}" r="{r*1.45}" fill="url(#glow)"/>'''
    s += f'''<mask id="cres"><rect x="0" y="0" width="1024" height="1024" fill="#fff"/><circle cx="{cx+r*0.42}" cy="{cy-r*0.26}" r="{r*0.86}" fill="#000"/></mask>
<circle cx="{cx}" cy="{cy}" r="{r}" fill="{fill}" mask="url(#cres)"/>'''
    if bat:
        bf = "#FFFFFF" if mono else "#0B0A1C"
        s += f'<path d="{BAT}" fill="{bf}" transform="translate({cx+r*0.38},{cy-r*0.05}) scale({r/220}) rotate(-8)"/>'
    return s
def svg(body, bg=None):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">{body}</svg>'
