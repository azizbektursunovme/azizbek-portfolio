# Flat drawings of the kit in use: van, polo shirt, six service signs. Same line as the A of the logo.
from logo import *
def inner(ink,line,x,y,w): 
    k=w/645; return f'<g transform="translate({x} {y}) scale({k}) translate(-180 -191)">{word(ink,line)}</g>'
def symg(line,spark,x,y,w,sw=2.4):
    k=w/130; return f'<g transform="translate({x} {y}) scale({k}) translate(-383 -180)"><path fill="{line}" stroke="{line}" stroke-width="{sw}" d="{A}"/><path transform="translate(-303 -7)" fill="{spark}" d="{SP}"/></g>'
def van():
    b="M60 402 V118 Q60 72 106 72 H742 Q800 72 836 108 L930 214 Q940 224 962 230 L1064 256 Q1106 268 1110 312 V402 Q1110 420 1092 420 H78 Q60 420 60 402Z"
    wheel=lambda x:f'<circle cx="{x}" cy="420" r="66" fill="#161616"/><circle cx="{x}" cy="420" r="40" fill="#cfd4d3"/><circle cx="{x}" cy="420" r="40" fill="none" stroke="#9aa19f" stroke-width="3"/>'+''.join(f'<rect x="{x-4}" y="386" width="8" height="26" rx="4" fill="#8b9391" transform="rotate({a} {x} 420)"/>' for a in range(0,360,60))+f'<circle cx="{x}" cy="420" r="9" fill="#777f7d"/>'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1170 510"><defs><clipPath id="v"><path d="{b}"/></clipPath><linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".62" stop-color="#f4f6f5"/><stop offset="1" stop-color="#dfe4e2"/></linearGradient><linearGradient id="gl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3c4a4a"/><stop offset="1" stop-color="#151b1b"/></linearGradient></defs>
<ellipse cx="585" cy="484" rx="540" ry="14" fill="#000" opacity=".14"/><path d="{b}" fill="url(#sh)"/>
<g clip-path="url(#v)"><path d="M60 330 H1120 V430 H60Z" fill="#000"/><path d="M60 318 H1120 V332 H60Z" fill="{T}"/><path d="M60 330H1120V338H60Z" fill="#fff" opacity=".08"/></g>
<path d="M762 104 H744 V222 H904 L832 128 Q812 104 784 104Z" fill="url(#gl)"/><path d="M850 152 L908 222 H926 L838 118 Z" fill="#273030" opacity=".9"/><path d="M764 116 L800 116 L752 214 V130Z" fill="#fff" opacity=".10"/>
<g fill="none" stroke="#b9c1be" stroke-width="2.4"><path d="M726 92 V404"/><path d="M726 232 H918 L930 320 V404"/><path d="M726 92 H790"/></g><path d="M726 332V404M930 332V404" stroke="#2c2c2c" stroke-width="2.4"/>
<rect x="748" y="250" width="42" height="9" rx="4.5" fill="#9ba3a0"/><rect x="676" y="250" width="36" height="9" rx="4.5" fill="#9ba3a0"/><path d="M1070 266 Q1100 276 1104 308 L1062 300 Q1050 280 1070 266Z" fill="#eef7f4" stroke="#aeb7b4" stroke-width="2"/><path d="M60 126h14v62H60z" fill="#c33b34"/><path d="M880 196 q-22 0 -22 18 v16 h26 q10 0 10 -10 v-24z" fill="#111"/>
{inner(G,T,104,150,560)}<g transform="translate(110 284)"><text font-family="Syne" font-weight="600" font-size="31" fill="#6f7573">Tozalash xizmati</text></g>
<rect x="1078" y="372" width="40" height="34" rx="8" fill="#1b1b1b"/><rect x="50" y="372" width="34" height="34" rx="8" fill="#1b1b1b"/>
<path d="M160 420a78 78 0 0 1 156 0zM860 420a78 78 0 0 1 156 0z" fill="#090909"/>{wheel(238)}{wheel(938)}</svg>'''
def polo(cloth,ink,line,trim,dark):
    sh='#000'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><defs><linearGradient id="p{dark}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="{sh}" stop-opacity=".30"/><stop offset=".22" stop-color="{sh}" stop-opacity="0"/><stop offset=".78" stop-color="{sh}" stop-opacity="0"/><stop offset="1" stop-color="{sh}" stop-opacity=".30"/></linearGradient></defs>
<path id="s" d="M236 66 Q320 108 404 66 L494 104 Q532 120 548 160 L604 300 L506 342 L478 278 L484 586 Q320 610 156 586 L162 278 L134 342 L36 300 L92 160 Q108 120 146 104Z" fill="{cloth}"/>
<path d="M162 278 L134 342 L36 300 L92 160 Q108 120 146 104 Q170 190 162 278ZM478 278 L506 342 L604 300 L548 160 Q532 120 494 104 Q470 190 478 278Z" fill="#fff" opacity="{.05 if dark else .0}"/>
<path d="M156 586 L162 278 Q170 190 146 104 L236 66 Q320 108 404 66 L494 104 Q470 190 478 278 L484 586 Q320 610 156 586Z" fill="url(#p{dark})" opacity="{.9 if dark else .28}"/>
<path d="M36 300 L134 342 L128 356 L30 313ZM604 300 L506 342 L512 356 L610 313Z" fill="{trim}"/>
<path d="M236 66 Q262 124 320 160 L286 188 Q236 140 214 82ZM404 66 Q378 124 320 160 L354 188 Q404 140 426 82Z" fill="{trim}"/><path d="M238 66 Q320 104 402 66 Q378 118 320 154 Q262 118 238 66Z" fill="#0a0a0a" opacity=".82"/>
<path d="M306 168 L320 158 L334 168 V262 H306Z" fill="{cloth}" stroke="{'#2d2d2d' if dark else '#d5dbd9'}" stroke-width="2"/><circle cx="320" cy="196" r="4" fill="{trim}"/><circle cx="320" cy="232" r="4" fill="{trim}"/>
<g stroke="{'#fff' if dark else '#000'}" stroke-opacity=".08" stroke-width="5" fill="none"><path d="M176 330 Q196 420 184 540M464 330 Q444 420 456 540M170 250 Q200 270 214 310M470 250 Q440 270 426 310"/></g>{inner(ink,line,368,236,104)}</svg>'''
def star(x,y,r): return f'<path d="M{x} {y-r}Q{x+r*.16} {y-r*.16} {x+r} {y}Q{x+r*.16} {y+r*.16} {x} {y+r}Q{x-r*.16} {y+r*.16} {x-r} {y}Q{x-r*.16} {y-r*.16} {x} {y-r}Z" fill="{T}" stroke="none"/>'
SIGNS={
 'Homes':'<path d="M14 46 L48 18 L82 46M22 40V80H74V40M40 80V58H56V80"/>',
 'Stairs':'<path d="M12 82H30V66H46V50H62V34H84V82H30M22 48L58 14"/>',
 'Windows':'<path d="M14 22H72V82H14ZM43 22V82M14 52H72"/>',
 'Floors':'<path d="M58 12L42 58M30 58H56L62 82H18ZM28 82V72M40 82V72M52 82V72"/>',
 'Sofas':'<path d="M22 50V36Q22 26 32 26H64Q74 26 74 36V50M12 52Q12 44 20 44T28 52V60H68V52Q68 44 76 44T84 52V74H12ZM20 74V82M76 74V82"/>',
 'Supplies':'<path d="M36 40H62Q68 44 68 54V82H30V54Q30 44 36 40ZM40 40V28H58V40M30 28H64V18H36ZM30 28L22 34M30 62H68"/>'}
def sign(k,c=G): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g fill="none" stroke="{c}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">{SIGNS[k]}</g>{star(88,14,11)}</svg>'
