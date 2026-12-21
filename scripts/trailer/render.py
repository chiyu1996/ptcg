"""Compose the 40-second Bilibili cut from capture.cjs and audio.py."""
import bisect
import json
import math
import subprocess
import sys
from functools import lru_cache

import imageio_ffmpeg
from PIL import Image

from design import CACHE, OUT, SIZE, INK, GOLD, PAPER, RED, AA, badge, place, poster, sparkle, stamp, street, text, title

FPS=60
SALE=json.loads((CACHE/'sale.json').read_text(encoding='utf8'))


def clip(x):
    return min(1,max(0,x))


def ease(x):
    t=clip(x)
    return t*t*(3-2*t)


def pop(t):
    t=clip(t/.26)-1
    return 1+2.7*t**3+1.7*t**2


@lru_cache(None)
def times(name):
    return json.loads((CACHE/name/'times.json').read_text())['times']


@lru_cache(4)
def source(name, idx):
    with Image.open(CACHE/name/f'{idx}.jpg') as img:
        return img.convert('RGB')


def camera(name,t,zoom=1,cx=640,cy=360):
    # CDP does not emit duplicate frames while the UI is still.
    idx=max(0,bisect.bisect_right(times(name),t*1000)-1)
    frame=source(name,idx)
    w,h=frame.size
    left=clip((cx/1280-.5/zoom)/(1-1/zoom))*(w-w/zoom) if zoom>1 else 0
    top=clip((cy/720-.5/zoom)/(1-1/zoom))*(h-h/zoom) if zoom>1 else 0
    return frame.resize(SIZE,Image.Resampling.BILINEAR,box=(left,top,min(w,left+w/zoom),min(h,top+h/zoom)))


@lru_cache(None)
def shade(side):
    axis=1920 if side=='right' else 1080
    mask=Image.new('L',(axis,1))
    mask.putdata([round((234 if side=='right' else 212)*ease((i/axis-(.35 if side=='right' else .63))/(.27 if side=='right' else .34))) for i in range(axis)])
    if side!='right':
        mask=mask.transpose(Image.Transpose.TRANSPOSE)
    return mask.resize(SIZE)


def dim(pic,side='bottom'):
    pic.paste((48,20,18),(0,0,*SIZE),shade(side))


def caption(pic,label,t,accent=GOLD,y=907,size=84):
    dim(pic)
    place(pic,text(label,size,accent),960,y+65*(1-pop(t)))


def emphasis(pic,label,t,x=1350,y=620):
    if t>=0:
        place(pic,text(label,130,GOLD),x,y,.84+.16*pop(t),3)


def end_card(t):
    pic=street().copy()
    v=pop(t)
    place(pic,title(),960,328+85*(1-v),.85+.15*v)
    if t>.25:
        place(pic,text('宝可梦卡牌开包与卡店经营模拟器',53),960,539+20*(1-pop(t-.25)))
    if t>=1.45:
        k=pop(t-1.45)
        place(pic,badge('关注我，追更卡店开发日记',62),960,749+54*(1-k),.93+.07*k)
    for i,(x,y) in enumerate([(189,160),(1632,495),(1727,189),(426,727),(1492,680),(322,481)]):
        sparkle(pic,x,y,round(20+14*math.sin(5*t+i*3)))
    place(pic,text('非官方爱好者作品    ·    卡牌、角色及商标归各自权利人所有',30,PAPER,weight=600),960,988)
    return pic


def compose(t):
    if t<1:
        pic=camera('seller',0,1.24+.28*t,795,337)
        place(pic,text('卖家开价  '+SALE['price'],91,GOLD),604,845+54*(1-pop(t)))
    elif t<3:
        u=t-1
        pic=camera('seller',3,1.72+.055*u,541,390)
        dim(pic,'right')
        place(pic,text('这张卡',102),1300,367+55*(1-pop(u)))
        if u>.33:
            emphasis(pic,'哪里不对？',u-.33,1310,584)
    elif t<4.20:
        u=t-3
        margin=round(90*ease(u/1.2))
        pic=street().resize(SIZE,Image.Resampling.BILINEAR,box=(margin,margin*.6,1920-margin,1080-margin*.525))
        place(pic,badge('街角旧铺   ·   开张啦！',81),960,472-210*(1-pop(u)),angle=4)
        for x,y in [(424,327),(516,703),(1512,271),(1414,610)]:
            sparkle(pic,x,y,round(36+17*math.sin(u*9)))
    elif t<6:
        u=t-4.2
        pic=camera('shop',2.6,1.0+.034*u,671,331)
        caption(pic,'今天，我当店长',u,PAPER)
    elif t<11:
        u=t-6
        at=u if u<1.6 else 1.6+min(1.95,u-1.6)*1.46+max(0,u-3.55)*1.06
        rush=ease((u-4.35)/.65)
        pic=camera('tear',at,1.12+.12*ease(u/1.6)+1.12*rush,640+276*rush,364+99*rush)
        if u<2.25:
            caption(pic,'再开最后一包……',u,PAPER)
    elif t<12.27:
        u=t-11
        pic=camera('foil',u,2.36+.27*u,916,463)
        if u>.25:
            place(pic,text('出货了！',129,GOLD),531,564,.84+.16*pop(u-.25),6)
    elif t<13.55:
        u=t-12.27
        pic=camera('hero',u,1.73+.072*u,554,390)
        dim(pic,'right')
        place(pic,badge('SAR   特别珍藏',46),1303,397)
        place(pic,text('月亮伊布 ex',110),1303,573+35*(1-pop(u)))
    elif t<15:
        u=t-13.55
        pic=camera('album',u,1.12,573+76*u,373)
        caption(pic,'好卡入册',u)
    elif t<17.52:
        u=t-15
        pic=camera('sell',u*.856,1.06+.28*ease(u/1.9),817,333)
        place(pic,badge('加价 10% 试试？',56),454,820+44*(1-pop(u)),angle=3)
    elif t<19:
        u=t-17.52
        pic=camera('sell',2.18+u,1.12+.106*u,475,360)
        if u>.31:
            place(pic,text('成交！',135,GOLD),1348,710,.8+.2*pop(u-.31),5)
    elif t<21.33:
        u=t-19
        pic=camera('seller',u,1.03+.32*ease(u/2.32),794,339)
        place(pic,badge('轮到这位卖家了',56,PAPER),490,795+42*(1-pop(u)))
    elif t<23:
        u=t-21.33
        pic=camera('seller',3,1.10+.035*u,670,344)
        caption(pic,'店里推荐价 '+SALE['quote']+'，你会收吗？',u,size=76)
    elif t<26.33:
        u=t-23
        z=ease((u-1)/1.5)
        pic=camera('inspect',u,1.51+1.25*z,525-143*z,355-69*z)
        caption(pic,'卡名怎么印反了？',u,PAPER)
    elif t<28:
        u=t-26.33
        pic=camera('inspect',u+3.45,1.24+.07*u,640,376)
        caption(pic,'选中「正面整张镜像」',u,GOLD,y=971,size=72)
    elif t<29.44:
        u=t-28
        pic=camera('bust',u,1.14+.12*u,699,318)
        place(pic,stamp('果然是假的！'),717,726,1+.48*(1-pop(u)))
    elif t<31:
        u=t-29.44
        pic=camera('bust',u*.81+1.44,1.44+.24*u,619,233)
        caption(pic,'报警！',u)
    elif t<34:
        step=int(t-31)
        u=t-31-step
        name,x,y,z=[('grading',703,361,1.04),('auction',640,363,1.015),('blind',662,395,1.02)][step]
        pic=camera(name,u,z+.055*u,x,y)
        place(pic,badge(['送评拿满分','后街竞拍','夜市福袋'][step],55),960,910+45*(1-pop(u)))
    elif t<36:
        u=t-34
        pic=camera('report',u,1.03+.10*ease(u/2),820,326)
        caption(pic,'开店 50 天，赚了多少？',u,size=79)
    else:
        pic=end_card(t-36)
    # Two short light leaks and a red impact frame, separated by several seconds.
    for at,color,peak in [(3,PAPER,.64),(11.26,GOLD,.46),(28,RED,.36),(36,PAPER,.74)]:
        if at<=t<at+.2:
            pic=Image.blend(pic,Image.new('RGB',SIZE,color),peak*(1-(t-at)/.2)**2)
    if t>39.66:
        pic=Image.blend(pic,Image.new('RGB',SIZE,INK),ease((t-39.66)/.32))
    return pic


def preview():
    cuts=[.6,2,4.8,6.6,9.9,10.99,11.74,12.9,14.2,16.7,18.27,20.8,22.5,23.6,25.7,27.27,28.7,30.19,31.5,32.5,33.5,34.3,35.81,38.2]
    for j in range(2):
        sheet=Image.new('RGB',(1440,1080))
        for i,t in enumerate(cuts[12*j:12*j+12]):
            pic=compose(t).resize((480,270),AA)
            sheet.paste(pic,(480*(i%3),270*(i//3)))
        sheet.save(CACHE/f'edit{j}.jpg',quality=93)


def render():
    poster().save(OUT/'PTCG-Cover.png')
    path=CACHE/'master.mp4'
    cmd=[imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-y','-f','rawvideo','-pixel_format','rgb24',
         '-video_size','1920x1080','-framerate',str(FPS),'-i','-','-i',str(CACHE/'mix.wav'),
         '-vf','scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
         '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
         '-c:v','libx264','-preset','fast','-crf','16','-g','120',
         '-c:a','aac','-b:a','256k','-ar','48000','-movflags','+faststart',str(path)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
        for n in range(40*FPS):
            proc.stdin.write(compose(n/FPS).tobytes())
            if (n+1)%(FPS*5)==0:
                print((n+1)//FPS,'s',flush=True)
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError('Encoding failed')
    path.replace(OUT/'PTCG-Trailer.mp4')


if __name__=='__main__':
    preview() if '--preview' in sys.argv else render()
