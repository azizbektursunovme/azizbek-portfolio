# pack.py : the web files of the aeroplane
import numpy as np,cv2,struct,os,sys
from PIL import Image
S='./'; J='../../public/journey/jet/'; os.makedirs(J,exist_ok=True); RANGE=2.6
def save(a,n,q=86,sizes=((None,''),)):
    im=Image.fromarray(a) if isinstance(a,np.ndarray) else a
    for s,suf in sizes: (im if s is None else im.resize(s,Image.LANCZOS)).save(J+n+suf+'.webp',quality=q,method=6); print(n+suf,(im.size if s is None else s),os.path.getsize(J+n+suf+'.webp')//1024,'kB')
enc=lambda c,k:(np.clip(c/k,0,1)**(1/2.2)*255+.5).astype(np.uint8)
def calm(l):
    # single hot points go first, then the grain, edges of shadows stay
    l=np.minimum(l.astype(np.float32),12); m=cv2.merge([cv2.medianBlur(l[...,i],5) for i in range(3)]); bad=(l.sum(2)>m.sum(2)*1.6+.02); l[bad]=m[bad]; g=np.log1p(l*4); g=cv2.bilateralFilter(g,9,.16,3); return np.expm1(g)/4
what=sys.argv[1:] or ['mesh','day','eve','ground','around','cabin']
if 'mesh' in what:
    import types,math
    z=np.load(S+'mesh2.npz'); q,i,g=z['q'],z['i'].reshape(-1,3),z['g']; p=q[:,:3]/2000.
    src=open(S+'jet.py').read(); ns={'np':np,'math':math}; exec(src[src.index('PROF='):src.index('def reset')],ns); body=ns['body']
    # in the air the door is shut: a piece of skin in the opening, coloured like the skin right before it
    d=np.hypot(p[:,0],p[:,2]); band=np.where((q[:,8]==1)&(p[:,0]<-.3)&(-p[:,1]>2.45)&(-p[:,1]<2.9))[0]; pts=[];tri=[];M,N=16,8
    for a in range(M+1):
        h=.10-.93+1.86*a/M
        for c in range(N+1):
            zz=3.35-.47+.94*c/N; r,y=body(zz); r-=.012; dz=h-y; x=-math.sqrt(max(0,r*r-dz*dz)); e=band[np.argmin(np.abs(p[band,2]-h)+.05*np.abs(-p[band,1]-2.8))]; pts.append([x*2000,-zz*2000,h*2000,x/r*127,0,dz/r*127,q[e,6],q[e,7],1])
    for a in range(M):
        for c in range(N): k=len(q)+a*(N+1)+c; tri+=[[k,k+1,k+N+1],[k+1,k+N+2,k+N+1]]
    q=np.concatenate([q,np.round(np.array(pts)).astype(np.int64)]); p=q[:,:3]/2000.; n=len(q); i=np.concatenate([np.array(tri),i[g==0],i[g==1]]).astype('<u2')
    at=np.zeros((n,4),'<i2'); at[:,0]=np.round(p[:,0]*1500); at[:,1]=np.round(p[:,2]*1500); at[:,2]=np.round(-p[:,1]*1500); no=np.zeros((n,4),np.int8); no[:,0]=q[:,3]; no[:,1]=q[:,5]; no[:,2]=-q[:,4]; no[:,3]=q[:,8]; uv=np.zeros((n,2),'<u2'); uv[:,0]=q[:,6]; uv[:,1]=65535-q[:,7]
    open(J+'jet.bin','wb').write(struct.pack('<IIII',n,len(i),len(tri),int((g==1).sum()))+at.tobytes()+no.tobytes()+uv.tobytes()+i.tobytes()); print('jet.bin',n,len(i),os.path.getsize(J+'jet.bin')//1024,'kB')
if 'day' in what or 'eve' in what:
    col=np.load(S+'jet-color.npy').astype(np.float32)
    for k,f in (('day','day'),('eve','evening')):
        if k not in what: continue
        l=calm(np.load(S+f'jet-{k}.npy')); l=cv2.resize(l,col.shape[1::-1],interpolation=cv2.INTER_CUBIC); im=Image.fromarray(enc(np.maximum(col*l*(1. if k=='day' else 1.),0),RANGE)); 
        if k=='eve': im=im.resize((2048,2048),Image.LANCZOS); save(im,f,84,((None,''),((1024,1024),'-s')))
        else: save(im,f,86,((None,''),((2048,2048),'-s')))
if 'ground' in what: save(enc(calm(np.load(S+'ground.npy')),RANGE),'ground',88)
if 'around' in what: a=np.load(S+'around-day.npy').astype(np.float32); save(enc(cv2.GaussianBlur(np.minimum(a,6),(0,0),1.2),6),'around',88)
if 'cabin' in what:
    im=Image.open(S+(os.environ.get('CABIN') or 'cabin.png')); a=np.asarray(im); a=a if a.dtype==np.uint8 else (a>>8).astype(np.uint8); c=a[...,:3].astype(np.float32); al=a[...,3].astype(np.float32)/255; H,W=al.shape
    # colours of the frames run on into the openings, so that no dark line shows along their edge
    from scipy.ndimage import distance_transform_edt
    ok=al>.6; ix=distance_transform_edt(~ok,return_distances=False,return_indices=True); c=np.where(ok[...,None],c/np.maximum(al,.6)[...,None] if False else c,c[ix[0],ix[1]]).clip(0,255).astype(np.uint8)
    r=np.where((al<.98).any(1))[0]; E=lambda y:45-95*y/H; T,B=12.,-28.; print('open between',E(r.min()),E(r.max())); y0,y1=round((45-T)/95*H),round((45-B)/95*H)
    m=np.repeat(((1-al)[y0:y1]*0+al[y0:y1])[...,None]*255,3,2).astype(np.uint8); full=Image.fromarray(np.concatenate([c,m])); print('CUT',H/(H+y1-y0),full.size); h=full.size[1]
    save(full,'cabin',88,((None,''),((2048,round(h*2048/W)),'-s'))); x0,x1=round((75-38)/150*W),round((75+48)/150*W); save(full.crop((x0,0,x1,h)),'cabin-m',88)
