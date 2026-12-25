# unwrap.py : lays the workshop's fixed surfaces out on one square sheet -> layout.npz (uv per corner, metres per side) 
import json,cv2,numpy as np,math
from collections import defaultdict,deque
D=json.load(open('shell.json')); BOX=np.array([[-3.705,-.02,-6.75],[3.705,3.17,.76]]); ROOM=np.array([[-3.72,-.03,-6.75],[3.72,3.17,.78]])
P=[];N=[];M=[]
for i,m in enumerate(D):
    if m['drawn']: continue
    p=np.array(m['p'],float).reshape(-1,3,3); P.append(p); N.append(np.array(m['n'],float).reshape(-1,3,3)); M+=[i]*len(p)
P=np.concatenate(P); N=np.concatenate(N); M=np.array(M); T=len(P)
g=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); A=np.linalg.norm(g,axis=1)/2; g/=np.maximum(np.linalg.norm(g,axis=1),1e-12)[:,None]
# shading normals say which way a face looks (the lattice's own winding may differ)
s=np.sign((g*N.mean(1)).sum(1)); g*=np.where(s==0,1,s)[:,None]
key=np.round(P/2e-4).astype(np.int64); idx={}; V=np.empty((T,3),int)
for t in range(T):
    for k in range(3): V[t,k]=idx.setdefault((M[t],*key[t,k]),len(idx))
edge=defaultdict(list)
for t in range(T):
    for k in range(3): a,b=V[t,k],V[t,(k+1)%3]; edge[(min(a,b),max(a,b))].append(t)
nb=[set() for _ in range(T)]
for ts in edge.values():
    for a in ts:
        for b in ts:
            if a!=b: nb[a].add(b)
chart=np.full(T,-1); frames=[]; area=[]
for t in np.argsort(-A):
    if chart[t]>=0 or A[t]<1e-9: continue
    c=len(frames); n=g[t].copy(); chart[t]=c; q=deque([t]); a=A[t]
    while q:
        x=q.popleft()
        for y in nb[x]:
            if chart[y]<0 and A[y]>=1e-9 and g[y]@n>.78: chart[y]=c; q.append(y); a+=A[y]
    frames.append(n); area.append(a)
area=np.array(area)
# slivers (sides of thin bars, rounded edges) take their colour from the big face they belong to
big=area>4e-3; home={}
for _ in range(6):
    vote=defaultdict(lambda: defaultdict(float))
    for t in range(T):
        c=chart[t]
        if c<0 or big[c] or c in home: continue
        for y in nb[t]:
            d=chart[y]
            if d>=0 and d!=c: e=home.get(d,d); (big[e] or None) and vote[c].__setitem__(e,vote[c][e]+A[y])
    for c,v in vote.items(): home[c]=max(v,key=v.get)
    if not vote: break
for t in range(T):
    if chart[t]<0: ds=[chart[y] for y in nb[t] if chart[y]>=0]; chart[t]=ds[0] if ds else 0
    chart[t]=home.get(chart[t],chart[t])
ids=[c for c in np.unique(chart)]
def basis(n):
    if abs(n[1])>.7: u=np.array([1.,0,0]); 
    else: u=np.cross([0,1.,0],n)
    u-=n*(u@n); u/=np.linalg.norm(u); return u,np.cross(n,u)
R=[]
for c in ids:
    k=np.where(chart==c)[0]; n=frames[c]; u,v=basis(n); q=np.stack([P[k]@u,P[k]@v],-1); w=A[k]; ce=(P[k].mean(1)*w[:,None]).sum(0)/w.sum()+n*.03
    B0=BOX[0].copy()
    if D[M[k[0]]]['color']=='ece3d0': B0[0]=-4.02
    out=((ce<B0)|(ce>BOX[1])).any() or (n[2]>.7 and ce[2]>.6)
    if out and M[k[0]]!=None:
        # faces towards the outside of the room are never seen
        R.append([c,k,None,0,0,0]); continue
    # only what lies inside the room deserves space: planes reach a little past the walls
    lo,hi=q.reshape(-1,2).min(0),q.reshape(-1,2).max(0); cs=np.array([[ROOM[i,0],ROOM[j,1],ROOM[l,2]] for i in (0,1) for j in (0,1) for l in (0,1)]); cq=np.stack([cs@u,cs@v],-1)
    if abs(n).max()>.98 and ce[0]>-3.75: lo,hi=np.maximum(lo,cq.min(0)),np.minimum(hi,cq.max(0))
    col=D[M[k[0]]]['color']; y=ce[1]
    d={'a57a55':1.9 if n[1]>.9 else 1.1,'8f6a4c':1.25,'b98c5f':1.25,'e9dcc4':1.,'4a3222':.8,'5b1f18':.7,'c79a4b':1.,'2c2f33':1.}.get(col,1.)
    if col=='ffffff': d=1.1
    if col=='3f8b92': d=1.2
    if col=='ece3d0' and n[1]<-.9: d=.75
    if n[1]<-.9 and y<1: d=.4
    if D[M[k[0]]]['color']=='ece3d0' and n[2]<-.9 and False: d=.5
    R.append([c,k,q,lo,hi-lo,d])
rug=[m for m in range(len(D)) if D[m]['color']=='ffffff'][1]
for r in R:
    if r[2] is not None and M[r[1][0]]==rug: r[5]=1.7
print('triangles',T,'charts',len(R),'unseen',sum(r[2] is None for r in R),'area',sum((r[4][0]*r[4][1]) for r in R if r[2] is not None))
PAD=5
def pack(k,S=4096):
    # shelves with a skyline
    bs=[(max(2,math.ceil(r[4][0]*r[5]*k)),max(2,math.ceil(r[4][1]*r[5]*k)),i) for i,r in enumerate(R) if r[2] is not None]
    rot={}; L=[]
    for w,h,i in bs:
        if h>w: rot[i]=1; w,h=h,w
        L.append((w+2*PAD,h+2*PAD,i))
    # biggest first, each into the first free place, on a grid of 4 px
    G=4; n=S//G; L=[(math.ceil(w/G),math.ceil(h/G),i) for w,h,i in L]; L.sort(key=lambda b:(-b[0]*b[1]-b[0]*8)); free=np.ones((n,n),np.uint8); at={}
    if sum(w*h for w,h,_ in L)>n*n: return None
    skip={}
    for w,h,i in L:
        if w>n or h>n: return None
        y0=skip.get((w,h),0); f=cv2.erode(free[y0:],np.ones((h,w),np.uint8),anchor=(0,0),borderType=cv2.BORDER_CONSTANT,borderValue=0); k_=int(f.reshape(-1).argmax()); y,x=divmod(k_,n)
        if not f[y,x]: return None
        y+=y0; skip[(w,h)]=y; free[y:y+h,x:x+w]=0; at[i]=(x*G+PAD,y*G+PAD,rot.get(i,0))
    return at
lo,hi=170,260
for _ in range(6):
    m=(lo+hi)/2; a=pack(m)
    if a: lo,best=m,a
    else: hi=m
k=lo; print('pixels per metre %.0f'%k)
UV=np.full((T,3,2),4090.,np.float64)
for i,r in enumerate(R):
    if r[2] is None: continue
    x,y,ro=best[i]; q=(r[2]-r[3])*r[5]*k; 
    if ro: q=q[...,::-1]
    UV[r[1]]=q+[x,y]
RECT=np.zeros((max(chart)+1,4),int)
for i,r_ in enumerate(R):
    if r_[2] is None: continue
    x,y,ro=best[i]; w,h=[max(2,math.ceil(v*r_[5]*k)) for v in r_[4]]; w,h=(h,w) if ro else (w,h); RECT[r_[0]]=(x,y,x+w,y+h)
np.savez('layout.npz',rect=RECT,uv=UV,p=P,g=g,m=M,chart=chart,a=A,seen=np.isin(chart,[r[0] for r in R if r[2] is not None]))
