import numpy as np, json
from PIL import Image
from scipy import ndimage as ndi
im=np.array(Image.open('/home/claude/isu-id-showcase/assets/raw/seal.png').convert('RGBA')).astype(int)
H,W=im.shape[:2]; R,G,B,A=[im[...,i] for i in range(4)]
yy,xx=np.mgrid[0:H,0:W]; cx=cy=255.5
r=np.hypot(xx-cx,yy-cy)
op=A>0
print('alpha extent r max',r[op].max())
# radial profile: fraction of green-ish pixels and yellow-ish by radius
green=(G>R+30)&(G>B+10)&(R<60)
yel=(R>220)&(G>170)&(B<110)
for rr in range(130,260,6):
    m=(r>=rr)&(r<rr+6)&op
    print(rr, round(green[m].mean(),2), round(yel[m].mean(),2), round((m.sum()),0))

R_IN=156.0; R_ROPE=231.0
L=np.zeros((H,W),np.uint8)
disc=op&(r<R_IN)
ring=op&(r>=R_IN)&(r<R_ROPE)
rope=op&(r>=R_ROPE)
# ---- rays: flood from yellow/white ray pixels inside the disc, blocked by anything else
white=(R>222)&(G>222)&(B>222)
rayc=disc&(yel|white|((R>200)&(G>170)&(B<170)&(G>B+40)))   # yellow, white and AA between them
seed=disc&yel&(r>110)
lab,n=ndi.label(rayc)
keep=np.unique(lab[seed]); keep=keep[keep>0]
ray=np.isin(lab,keep)
obj=disc&~ray
# ---- torch: red flame + navy bowl/stem above the book
red=(R>170)&(G<110)&(B<110)
navy=(B>R+35)&(R<110)&(G<110)
tz=(yy<222)&(xx>205)&(xx<305)
torch0=(red|navy)&tz&obj
torch=ndi.binary_dilation(torch0,iterations=2)&obj
# ---- gear + nodes
gearbox=(xx>222)&(xx<292)&(yy>318)&(yy<395)
gray=(abs(R-G)<22)&(abs(G-B)<22)&(R>90)&(R<215)
nodes=red&(yy>368)
lines=obj&(yy>372)&(yy<396)&(xx>185)&(xx<330)&~gearbox
gear=((gray&gearbox&obj)|nodes|lines)
gear=ndi.binary_dilation(gear,iterations=1)&obj&~torch
# keep the largest gear component joined; fill the hole in the gear (shows the shield behind) stays with book
# ---- laurels: gold pixels on the green ring near the bottom
gold=(R>150)&(G>130)&(B<100)
lz_l=(xx>135)&(xx<200)&(yy>385)&(yy<450)&ring
lz_r=(xx>318)&(xx<380)&(yy>385)&(yy<450)&ring
lau_l=ndi.binary_dilation(gold&lz_l,iterations=2)&lz_l
lau_r=ndi.binary_dilation(gold&lz_r,iterations=2)&lz_r
ring=ring&~lau_l&~lau_r
L[rope]=1; L[ring]=2; L[ray]=3; L[torch]=4
book=obj&~torch&~gear; L[book]=5; L[gear]=6; L[lau_l]=7; L[lau_r]=8
def largest(m):
    l,n=ndi.label(m,structure=np.ones((3,3)))
    if n==0: return m
    sz=ndi.sum(m,l,range(1,n+1)); return l==(1+int(np.argmax(sz)))
for k,dst in ((5,3),(7,2),(8,2),(6,3)):
    m=L==k; keepm=largest(m); L[m&~keepm]=dst
m=L==5; op2=ndi.binary_opening(m,structure=np.ones((3,3)),iterations=2); L[m&~op2]=3
# torch: drop tiny specks
m=L==4; l,n=ndi.label(m,structure=np.ones((3,3))); sz=ndi.sum(m,l,range(1,n+1))
for i,s_ in enumerate(sz,1):
    if s_<25: L[l==i]=3
# any alpha pixel left unlabeled?
print('unlabeled',(op&(L==0)).sum(),'counts',{k:int((L==k).sum()) for k in range(1,9)})
Image.fromarray(L,'L').save('labels.png',optimize=True)
import os; print('labels.png bytes',os.path.getsize('labels.png'))
# preview: colour-coded
pal=np.array([[0,0,0],[255,0,255],[0,200,255],[255,255,0],[255,0,0],[0,255,0],[0,0,255],[255,128,0],[128,0,255]],np.uint8)
Image.fromarray(pal[L]).save('labels_vis.png')
# bboxes
bb={}
for k in range(1,9):
    ys,xs=np.where(L==k); bb[k]=[int(xs.min()),int(ys.min()),int(xs.max())+1,int(ys.max())+1]
print(bb); json.dump(bb,open('bbox.json','w'))
# recomposition check (partition): union of labels == alpha>0
rec=np.zeros_like(im); 
for k in range(1,9): rec[L==k]=im[L==k]
print('recompose exact',bool((rec==im*(op[...,None])).all()))
