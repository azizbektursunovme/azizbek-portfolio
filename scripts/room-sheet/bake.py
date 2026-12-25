# bake.py : colours every point of the sheet from the pictures that really see it
import json,numpy as np,cv2,numba as nb,sys,time
S=4096; L=np.load('layout.npz'); D=json.load(open('shell.json')); t0=time.time()
@nb.njit(cache=True)
def sheet(uv,P,N,ch,rect,seen,pos,nrm,cid):
    H=pos.shape[0]
    for t in range(len(uv)):
        if not seen[t]: continue
        a,b,c=uv[t]; r=rect[ch[t]]; d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(d)<1e-9: continue
        x0=max(r[0]-2,int(min(a[0],b[0],c[0]))-1); x1=min(r[2]+2,int(max(a[0],b[0],c[0]))+2); y0=max(r[1]-2,int(min(a[1],b[1],c[1]))-1); y1=min(r[3]+2,int(max(a[1],b[1],c[1]))+2)
        # half a pixel of slack so that edges are covered
        e=.75*(abs(b[0]-a[0])+abs(b[1]-a[1])+abs(c[0]-b[0])+abs(c[1]-b[1]))/abs(d)
        for y in range(max(0,y0),min(H,y1)):
            for x in range(max(0,x0),min(H,x1)):
                px,py=x+.5,y+.5; w1=((px-a[0])*(c[1]-a[1])-(py-a[1])*(c[0]-a[0]))/d; w2=((b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]))/d; w0=1-w1-w2; m=min(w0,w1,w2)
                if m<-min(e,.6): continue
                inside=m>=0
                if cid[y,x]>=0 and not inside: continue
                w0,w1,w2=max(w0,0),max(w1,0),max(w2,0); s=w0+w1+w2; w0/=s;w1/=s;w2/=s
                for k in range(3): pos[y,x,k]=w0*P[t,0,k]+w1*P[t,1,k]+w2*P[t,2,k]; nrm[y,x,k]=N[t,k]
                cid[y,x]=ch[t]
@nb.njit(cache=True)
def depth(Q,Z):
    H,W=Z.shape; e=.05
    for t in range(len(Q)):
        q=Q[t]; poly=np.zeros((4,4)); n=0
        for i in range(3):
            a,b=q[i],q[(i+1)%3]
            if a[3]>=e: poly[n]=a; n+=1
            if (a[3]>=e)!=(b[3]>=e): k=(e-a[3])/(b[3]-a[3]); poly[n]=a+(b-a)*k; n+=1
        for j in range(1,n-1):
            v=np.empty((3,3))
            for m,i in enumerate((0,j,j+1)): v[m,0]=(poly[i,0]/poly[i,3]*.5+.5)*W; v[m,1]=(.5-poly[i,1]/poly[i,3]*.5)*H; v[m,2]=1/poly[i,3]
            a,b,c=v[0],v[1],v[2]; d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
            if abs(d)<1e-12: continue
            x0=max(0,int(min(a[0],b[0],c[0]))-1); x1=min(W,int(max(a[0],b[0],c[0]))+2); y0=max(0,int(min(a[1],b[1],c[1]))-1); y1=min(H,int(max(a[1],b[1],c[1]))+2)
            for y in range(y0,y1):
                for x in range(x0,x1):
                    px,py=x+.5,y+.5; w1=((px-a[0])*(c[1]-a[1])-(py-a[1])*(c[0]-a[0]))/d; w2=((b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0]))/d
                    if w1<0 or w2<0 or w1+w2>1: continue
                    z=a[2]+(b[2]-a[2])*w1+(c[2]-a[2])*w2
                    if z>Z[y,x]: Z[y,x]=z
pos=np.zeros((S,S,3),np.float32); nrm=np.zeros((S,S,3),np.float32); cid=np.full((S,S),-1,np.int32)
sheet(L['uv'],L['p'],L['g'],L['chart'],L['rect'],L['seen'],pos,nrm,cid); on=cid>=0; print('used %.2f'%on.mean(),round(time.time()-t0),'s')
ALL=np.concatenate([np.array(m['p'],float).reshape(-1,3,3) for m in D])
def cam(m):
    x,y,z,w=m['q']; R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); f=1/np.tan(np.radians(m['fov'])/2); p=np.array(m['p'])
    return p,lambda X:(lambda c:np.stack([c[...,0]*f*9/16,c[...,1]*f,-c[...,2]],-1))((X-p)@R)
lin=lambda a:(a.astype(np.float32)/255)**2.2
ix=np.where(on); X=pos[ix].astype(np.float64); Nn=nrm[ix]; n=len(X); sets={'day':'r','dusk':'d'}
acc={k:np.zeros((n,3),np.float32) for k in sets}; sw=np.zeros(n,np.float32); best=np.zeros(n,np.float32)
for i in range(6):
    m=json.load(open(f'shots/r{i}.json')); p,proj=cam(m); W,H=4080,2295
    c=proj(ALL.reshape(-1,3)); q=np.concatenate([c[:,:2],c[:,2:],c[:,2:]],1).reshape(-1,3,4); Zi=np.zeros((H,W)); depth(q,Zi); Z=np.where(Zi>0,1/np.maximum(Zi,1e-9),1e3).astype(np.float32)
    # pictures are off by a pixel here and there: near an outline the farther side is not to be trusted
    near=cv2.erode(Z,np.ones((13,13),np.uint8)); far=cv2.dilate(Z,np.ones((3,3),np.uint8))
    c=proj(X); z=c[:,2]; ok=z>.05; u=np.where(ok,c[:,0]/np.maximum(z,.05)*.5+.5,-1); v=np.where(ok,.5-c[:,1]/np.maximum(z,.05)*.5,-1)
    d=p-X; r2=(d**2).sum(1); f=(Nn*d).sum(1)/np.sqrt(r2); ed=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v)); ed=np.clip(ed/.05,0,1); ed=ed*ed*(3-2*ed)
    g=lambda a,it=cv2.INTER_LINEAR:np.concatenate([cv2.remap(a,(u[s:s+30000]*a.shape[1]-.5).astype(np.float32)[None],(v[s:s+30000]*a.shape[0]-.5).astype(np.float32)[None],it,borderMode=cv2.BORDER_REPLICATE)[0] for s in range(0,n,30000)])
    zf,zn=g(far,cv2.INTER_NEAREST),g(near,cv2.INTER_NEAREST); tol=.006*z+.012/np.maximum(f,.15)
    vis=((X[:,1]>.7) if i==5 else True)&(z<zf+tol)&(z<zn*1.03+.05+tol)&(f>.04)&(ed>0); w=np.where(vis,(ed*f*f/(r2+.4)),0).astype(np.float32); w=w**3*1e3
    for k,l in sets.items(): acc[k]+=g(lin(cv2.imread(f'fit/{l}{i}.png')[...,::-1]))*w[:,None]
    sw+=w; best=np.maximum(best,w); print('view',i,'sees %.3f'%vis.mean(),round(time.time()-t0),'s',flush=True)
have=sw>1e-9; print('seen by some picture %.3f'%have.mean())
np.savez('raw.npz',day=acc['day']/np.maximum(sw,1e-12)[:,None],dusk=acc['dusk']/np.maximum(sw,1e-12)[:,None],have=have); np.savez('pos.npz',pos=pos,nrm=nrm,cid=cid)
