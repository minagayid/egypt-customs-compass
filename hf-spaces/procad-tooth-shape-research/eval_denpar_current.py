from pathlib import Path
import numpy as np
from PIL import Image
import onnxruntime as ort

ROOT=Path('/home/ubuntu/procad_data/denpar/extracted/Dataset/Testing')
MODEL='/home/ubuntu/procad_source/dist/model.onnx'
SIZE=32; PIX=64; VOX=SIZE**3
sess=ort.InferenceSession(MODEL,providers=['CPUExecutionProvider'])

def bounds(mask):
    ys,xs=np.where(mask>0)
    if len(xs)==0:return None
    return xs.min(),xs.max(),ys.min(),ys.max(),len(xs)

def resize_crop(arr,cx,cy,side):
    # bilinear sampler matching browser crop behavior
    out=np.zeros((PIX,PIX),np.float32)
    h,w=arr.shape
    for y in range(PIX):
      for x in range(PIX):
        px=cx+((x+.5)/PIX-.5)*side; py=cy+((y+.5)/PIX-.5)*side
        if px<0 or py<0 or px>w-1 or py>h-1: continue
        x0=int(px); y0=int(py); x1=min(x0+1,w-1); y1=min(y0+1,h-1); a=px-x0; b=py-y0
        out[y,x]=(1-b)*((1-a)*arr[y0,x0]+a*arr[y0,x1])+b*((1-a)*arr[y1,x0]+a*arr[y1,x1])
    return out

def input_from_view(img):
    # Straight-view channel only, as the app's one-view mode does.
    features=np.zeros((1,6,SIZE,SIZE,SIZE),np.float32)
    angles=[-10,0,10]; slot=1; f=220*PIX/36; center=(PIX-1)/2
    for iz in range(SIZE):
      for iy in range(SIZE):
       for ix in range(SIZE):
        x=((ix+.5)/SIZE-.5)*36; y=((iy+.5)/SIZE-.5)*36; z=((iz+.5)/SIZE-.5)*36
        d=220-y; px=f*x/d+center; py=-f*z/d+center
        if 0<=px<=PIX-1 and 0<=py<=PIX-1:
          x0=int(px); y0=int(py); x1=min(x0+1,PIX-1); y1=min(y0+1,PIX-1); a=px-x0; b=py-y0
          v=(1-b)*((1-a)*img[y0,x0]+a*img[y0,x1])+b*((1-a)*img[y1,x0]+a*img[y1,x1])
        else:v=0
        features[0,slot,iz,iy,ix]=v; features[0,slot+3,iz,iy,ix]=1
    return features

def project(logits):
    # straight-view silhouette: collapse depth along the local y axis
    vol=(logits.reshape(SIZE,SIZE,SIZE)>0)
    return vol.any(axis=1)

def dice(a,b):
    den=a.sum()+b.sum(); return 2*float((a&b).sum())/den if den else 0.0

names=sorted(p.stem for p in (ROOT/'Images').glob('*.jpg'))
rows=[]
for name in names:
    image=np.asarray(Image.open(ROOT/'Images'/f'{name}.jpg').convert('L'),np.float32)/255
    masks=sorted((ROOT/'Masks (Tooth-wise)'/name).glob('*.png'))
    if not masks: continue
    # Evaluate the largest annotated tooth, not the full radiograph mask.
    ms=[np.asarray(Image.open(p))>0 for p in masks]
    idx=int(np.argmax([m.sum() for m in ms])); m=ms[idx]
    b=bounds(m); x0,x1,y0,y1,_=b; cx=(x0+x1)/2; cy=(y0+y1)/2; side=max(x1-x0+1,y1-y0+1)*1.3
    img64=resize_crop(image,cx,cy,side)
    gt64=resize_crop(m.astype(np.float32),cx,cy,side)>0.5
    gt32=gt64.reshape(SIZE,2,SIZE,2).any(axis=(1,3))
    out=sess.run(['logits'],{'views':input_from_view(img64),'fdi':np.array([5],dtype=np.int64)})[0][0,0]
    pred=project(out)
    rows.append((name,dice(pred,gt32),int(m.sum()),int(pred.sum())))
    if len(rows)>=60: break
print('n',len(rows))
vals=np.array([r[1] for r in rows])
print('mean',vals.mean(),'median',np.median(vals),'std',vals.std(),'min',vals.min(),'max',vals.max())
print('first10',rows[:10])
Path('/home/ubuntu/denpar_eval_current.csv').write_text('case,dice,gt_pixels,pred_pixels\n'+'\n'.join(','.join(map(str,r)) for r in rows)+'\n')
