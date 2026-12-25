# fill.py : what no picture saw is coloured from the nearest seen places of the same material; writes the site's files
import json,numpy as np,cv2,time,struct
from scipy.spatial import cKDTree
S=4096; J='../../public/journey/room/'; L=np.load('layout.npz'); D=json.load(open('shell.json')); R=np.load('raw.npz'); G=np.load('pos.npz'); cid=G['cid']; pos=G['pos']; nrm=G['nrm']; on=cid>=0; ix=np.where(on); have=R['have']; t0=time.time()
mesh=np.zeros(L['chart'].max()+1,int); mesh[L['chart']]=L['m']; col=np.array([D[mesh[c]]['color']+('f' if mesh[c]==0 else 'r' if mesh[c]==1 else '') for c in range(len(mesh))]); mat=col[cid[ix]]
up=np.zeros(len(mesh),bool); up[L['chart']]=L['g'][:,1]>.9
X=pos[ix]; Nn=nrm[ix]; rng=np.random.default_rng(1); out={}
# places are near each other when they are close and face the same way
F=np.concatenate([X,Nn*.35],1)
plan=[]
for m in np.unique(mat):
    k=mat==m; s=np.where(k&have)[0]; h=np.where(k&~have)[0]
    if not len(h) or not len(s): print(m,'seen',len(s),'hidden',len(h)); continue
    s=rng.choice(s,min(len(s),60000),replace=False); d,j=cKDTree(F[s]).query(F[h],k=10,workers=4); w=1/(d+.01)**2; w/=w.sum(1)[:,None]; plan.append((m,h,s[j],w.astype(np.float32),d[:,0])); print(m,'seen',k.sum()-len(h),'hidden',len(h),round(time.time()-t0),'s',flush=True)
for n in ('day','dusk'):
    c=R[n].copy(); im=np.zeros((S,S,3),np.float32); 
    for m,h,j,w,d in plan:
        v=(R[n][j]*w[...,None]).sum(1); c[h]=v*np.clip(1.05-.5*d,.55,1)[:,None]
    im[ix]=c
    # grain for the filled places, borrowed from a well seen piece of the same stuff
    hid=np.zeros((S,S),bool); hid[ix[0][~have],ix[1][~have]]=True; seen=np.zeros((S,S),np.uint8); seen[ix[0][have],ix[1][have]]=1
    names=np.full(len(mesh),''); 
    for m,h,j,w,d in plan:
        if m not in ('8f6a4c','a57a55','4a3222','fffffff'): continue
        # plain boards only: tops for furniture, the best seen beam for the ceiling
        cs=[q for q in np.where(col==m)[0] if m=='4a3222' or up[q]]; bestc=None; a=0
        for q in cs:
            x0,y0,x1,y1=L['rect'][q]
            if x1-x0<24 or y1-y0<14: continue
            f=seen[y0:y1,x0:x1].mean()
            if f>.8 and f*(x1-x0)*(y1-y0)>a: a,bestc=f*(x1-x0)*(y1-y0),q
        if bestc is None or m=='ffffffr': continue
        x0,y0,x1,y1=[int(v) for v in L['rect'][bestc]]; x0+=4;y0+=3;x1-=4;y1-=3; x0=x0+(x1-x0)*2//5 if m=='a57a55' else x0; x1=min(x1,x0+400); y1=min(y1,y0+400); p=im[y0:y1,x0:x1].mean(2)+1e-3; r=np.clip(p/cv2.GaussianBlur(p,(0,0),6),.6,1.5); H,W=r.shape
        yy,xx=ix[0][h],ix[1][h]; my,mx=yy%(2*H-2),xx%(2*W-2); my=np.minimum(my,2*H-2-my); mx=np.minimum(mx,2*W-2-mx); im[yy,xx]*=r[my,mx][:,None]
    # soften the step between seen and filled
    b=cv2.GaussianBlur(hid.astype(np.float32),(0,0),2.5); 
    # colours run on past every piece, so that nothing bleeds in at its edge
    _,lab=cv2.distanceTransformWithLabels((~on).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); lut=np.zeros((lab.max()+1,2),int); lut[lab[ix]]=np.stack(ix,1); q=lut[lab]; im=im[q[...,0],q[...,1]]
    im=(np.clip(im,0,1)**(1/2.2)*255+.5).astype(np.uint8)
    cv2.imwrite(f'{n}.png',im[...,::-1])
    from PIL import Image
    I=Image.fromarray(im); base='walls' if n=='day' else 'walls-dusk'
    for z,suf,ql in ((4096,'',84),(2560,'-s',82)):
        f=J+base+suf+'.webp'; (I if z==4096 else I.resize((z,z),Image.LANCZOS)).save(f,quality=ql,method=4); import os; print(f[-22:],os.path.getsize(f)//1024,'kB',round(time.time()-t0),'s',flush=True)
# corners: for every fixed mesh in order, its number of corners and their places on the sheet
uv=np.clip(L['uv']/S,-.5,1.5); o=[]; 
for i,d in enumerate(D):
    if d['drawn']: continue
    k=L['m']==i; o.append((int(k.sum()*3),np.round((uv[k].reshape(-1,2)+.5)*32767.5).astype('<u2')))
open(J+'walls.bin','wb').write(struct.pack('<I',len(o))+b''.join(struct.pack('<I',n) for n,_ in o)+b''.join(a.tobytes() for _,a in o)); print('corners',sum(n for n,_ in o))
