# The logo's own paths, taken from the file that is there, set into the versions a kit needs.
import re
s=open('../../public/work/cleanpro/CleanPro-logo.svg').read()
d=re.findall(r'<path[^>]* d="([^"]*)" fill="([^"]*)"',s)[:4]
A,L1,L2,SP=[x[0] for x in d]
def word(ink,line,extra=0): 
    st=f' stroke="{line}" stroke-width="{extra}" stroke-linejoin="round"' if extra else ''
    return f'<path fill="{line}"{st} d="{A}"/><path fill="{ink}" d="{L1}"/><path fill="{ink}" d="{L2}"/><path fill="{line}" d="{SP}"/>'
BOX='180 191 645 112'
def logo(ink,line): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{BOX}" width="645" height="112" fill="none">{word(ink,line)}</svg>'
# the A with its spark, for small places: the line is a little heavier there
def sym(line,spark=None,w=2.4,bg=None,r=0,pad=0):
    # without a ground of its own the box is just wide enough for the whole spark
    x,y,s=(383-pad,180-pad,130+2*pad) if pad else (387,176.5,142)
    b=f'<rect x="{x}" y="{y}" width="{s}" height="{s}" rx="{r}" fill="{bg}"/>' if bg else ''
    # nothing stretched: the spark keeps its size and place relation, moved to the shoulder of the A
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x} {y} {s} {s}" width="{260}" height="{260}" fill="none">{b}<path fill="{line}" stroke="{line}" stroke-width="{w}" stroke-linejoin="round" d="{A}"/><path transform="translate(-303 -7)" fill="{spark or line}" d="{SP}"/></svg>'
T,G,W='#1DC9A5','#313131','#FFFFFF'
files={'logo-primary':logo(G,T),'logo-reversed':logo(W,T),'logo-graphite':logo(G,G),'logo-white':logo(W,W),'logo-symbol':sym(T),'app-icon':sym(T,W,3,'#000000',44,30)}
if __name__=='__main__':
    for k,v in files.items(): open(f'out/{k}.svg','w').write(v)
    open('logos.html','w').write('<body style="margin:0;display:flex;flex-wrap:wrap;gap:20px;background:#9ab">'+''.join(f'<div style="padding:20px">{v}</div>' for v in files.values()))
