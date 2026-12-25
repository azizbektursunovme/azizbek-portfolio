# assemble.py TILES 4096 1456 8 8 : puts the tiles of clouds.ts together (needs numpy, scipy, pillow)
import sys,os
from PIL import Image
D,W,H,nx,ny=sys.argv[1],*map(int,sys.argv[2:6]); J='public/journey/sky/'; os.makedirs(J,exist_ok=True)
w,h=W//nx,H//ny; a=[Image.new('RGB',(W,H)) for _ in (0,1)]
for k in (0,1):
    for j in range(ny):
        for i in range(nx): a[k].paste(Image.open(f'{D}/{k}_{j}_{i}.png').convert('RGB'),(i*w,j*h))
c,m=a
if W!=4096: c=c.resize((4096,1456),Image.LANCZOS); m=m.resize((4096,1456),Image.LANCZOS)
import numpy as np
from scipy.ndimage import distance_transform_edt
# above the clouds their own colour runs on, so that no dark seam shows along the edge
C=np.array(c); M=np.array(m)[...,1]; ok=M>60; ix=distance_transform_edt(~ok[:560],return_distances=False,return_indices=True); C[:560]=C[:560][ix[0],ix[1]]; c=Image.fromarray(C)
f=Image.new('RGB',(4096,1843)); f.paste(c,(0,0)); f.paste(m.crop((0,0,4096,387)),(0,1456))
def out(im,n,q): im.save(J+n,quality=q,method=6); print(n,im.size,os.path.getsize(J+n)//1024,'kB')
out(f,'clouds.webp',86); out(f.resize((2048,922),Image.LANCZOS),'clouds-s.webp',84); x=round(4096*(90-40)/180); out(f.crop((x,0,x+round(4096*80/180),1843)),'clouds-m.webp',85)
