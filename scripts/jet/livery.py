from PIL import Image,ImageDraw,ImageFont
import numpy as np
from scipy.ndimage import gaussian_filter1d
S='./'
# along: nose..tail, up: angle from the top (0) over the side (.25) to the belly (.5); one side, the other mirrors it
W,H=8192,2048; L=17.2; im=Image.new('RGB',(W,H),(238,232,220)); d=ImageDraw.Draw(im); X=lambda z:int(z/L*W); Y=lambda a:int(a/.5*H)
teal=(14,78,86); gold=(214,152,40)
pts=[(0,.335),(1.5,.325),(4,.315),(9,.305),(11.5,.27),(13,.19),(14.2,.08),(15,0),(17.2,0)]
xs=np.linspace(0,L,400); ys=gaussian_filter1d(np.interp(xs,[p[0] for p in pts],[p[1] for p in pts]),10)
d.polygon([(X(x),Y(y)) for x,y in zip(xs,ys)]+[(W,0),(W,H),(0,H)],fill=teal)
d.line([(X(x),Y(y-.012)) for x,y in zip(xs,ys)],fill=gold,width=int(.007/.5*H),joint='curve')
f=ImageFont.truetype('../../app/fonts/InstrumentSerif-Regular.ttf',262); t=Image.new('L',(2400,360),0); ImageDraw.Draw(t).text((10,0),'Azizbek Tursunov',font=f,fill=255)
im.paste((26,24,28),(X(4.62),Y(.079)),t)
ov=Image.new('L',(W,H),0); o=ImageDraw.Draw(ov)
for z in (1.05,2.75,4.28,6.1,7.9,9.7,11.4,13.1,14.6): o.line([(X(z),0),(X(z),H)],fill=90,width=3)
for a in (.045,.2,.3,.4): o.line([(X(2.75),Y(a)),(X(14.6),Y(a))],fill=62,width=2)
for z in (1.05,2.75,4.28,6.1,7.9,9.7,11.4,13.1):
    for k in range(0,H,22): o.ellipse([X(z)+8,k,X(z)+11,k+3],fill=70)
im=Image.composite(Image.eval(im,lambda v:int(v*.55)),im,ov); im.save(S+'livery.png')
