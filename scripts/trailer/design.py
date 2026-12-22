"""Shared type, cover and end title for the PTCG trailer. Run from the project root."""
import math
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

CACHE = Path('.cache/trailer/evidence')
OUT = Path('release/trailer-evidence')
OUT.mkdir(parents=True, exist_ok=True)
SIZE = (1920, 1080)
INK, PAPER, GOLD, RED = '#391e19', '#fff8dc', '#ffd452', '#ff5346'
AA = Image.Resampling.LANCZOS


@lru_cache(None)
def font(size, weight=900):
    f = ImageFont.truetype('C:/Windows/Fonts/NotoSansSC-VF.ttf', size)
    f.set_variation_by_axes([weight])
    return f


def transparent(size):
    return Image.new('RGBA', size)


def place(base, layer, x, y, scale=1, angle=0):
    if scale != 1:
        layer = layer.resize((max(1, round(layer.width * scale)), max(1, round(layer.height * scale))), Image.Resampling.BICUBIC)
    if angle:
        layer = layer.rotate(angle, Image.Resampling.BICUBIC, expand=True)
    base.paste(layer, (round(x-layer.width/2), round(y-layer.height/2)), layer)


@lru_cache(None)
def text(s, size, color=PAPER, stroke=INK, border=None, weight=900):
    f = font(size, weight)
    width = round(size*.071) if border is None else border
    l,t,r,b = f.getbbox(s)
    pad = width + 5
    depth = round(size*.065) if width else 0
    layer = transparent((r-l+2*pad, b-t+2*pad+depth))
    draw = ImageDraw.Draw(layer)
    for offset in [depth, 0]:
        draw.text((pad-l,pad-t+offset),s,font=f,fill=stroke if offset else color,
                  stroke_fill=stroke,stroke_width=width)
    return layer


@lru_cache(None)
def badge(s, size=43, color=GOLD, fg=INK):
    label = text(s, size, fg, border=0)
    w, h = label.width+64, label.height+30
    im = transparent((w,h+7))
    draw = ImageDraw.Draw(im)
    for y, fill in [(7,INK),(0,color)]:
        draw.polygon([(0,12+y),(12,y),(w-12,y),(w,12+y),(w,h-12+y),(w-12,h+y),
                      (12,h+y),(0,h-12+y)],fill,outline=INK,width=4)
    place(im,label,w/2,h/2)
    return im


@lru_cache(None)
def stamp(s, size=132):
    label = text(s,size,'#fff6e6',border=0)
    w,h = label.width+92,label.height+64
    im=transparent((w,h))
    draw=ImageDraw.Draw(im)
    draw.rounded_rectangle((0,0,w-1,h-1),18,fill='#b82626',outline='#68181e',width=6)
    draw.rounded_rectangle((12,12,w-13,h-13),10,outline='#fff2d6',width=6)
    place(im,label,w/2,h/2)
    return im.rotate(9,Image.Resampling.BICUBIC,expand=True)


def sparkle(im,x,y,r,color=GOLD):
    d=ImageDraw.Draw(im)
    u=max(1,round(r/5))
    for i,n in enumerate([5,2,1,1,1]):
        for sign in [1,-1]:
            yy=sign*i
            d.rectangle((x-n*u,y+yy*u-u//2,x+n*u,y+yy*u+u//2),color)
    d.rectangle((x-u,y-u,x+u,y+u),PAPER)


@lru_cache(None)
def logo():
    return Image.open(CACHE/'wordmark.png').convert('RGBA')


def card(pic, w, angle):
    h=round(w*1.38)
    im=transparent((w+92,h+92))
    matte=Image.new('L',(w,h))
    ImageDraw.Draw(matte).rounded_rectangle((0,0,w-1,h-1),w//19,fill=255)
    shadow=transparent(im.size)
    shadow.paste((4,12,20,195),(55,66,55+w,66+h),matte)
    im=shadow.filter(ImageFilter.GaussianBlur(15))
    ImageDraw.Draw(im).rounded_rectangle((39,39,w+52,h+52),w//18,fill=PAPER)
    im.paste(pic.resize((w,h),AA),(46,46),matte)
    return im.rotate(angle,Image.Resampling.BICUBIC,expand=True)


def poster():
    # Cut paper rays behind the two actual in-game cards.
    yy,xx=np.mgrid[0:1080,0:1920]
    a=np.arctan2(yy-485,xx-1350)
    hot=np.clip((xx+yy*.31-992)/350,0,1)[...,None]
    colors=np.array([78,22,27])*(1-hot)+np.array([211,66,37])*hot
    glow=np.exp(-(((xx-1330)/650)**2+((yy-460)/520)**2))
    colors += (glow[...,None]+.22*(np.sin(a*24)>0)[...,None])*[47,83,34]
    im=Image.fromarray(np.uint8(np.clip(colors,0,255)))
    d=ImageDraw.Draw(im,'RGBA')
    for y in range(0,1080,19):
        for x in range((y//19%2)*10,1920,19):
            d.ellipse((x,y,x+6,y+6),(255,246,204,24))
    for i in range(32):
        a=math.pi*i/16+.03
        pts=[(1350+math.cos(a+delta)*r,485+math.sin(a+delta)*r) for r,delta in [(585,0),(1750,.02),(1750,-.025)]]
        d.polygon(pts,(255,230,164,74))
    place(im,card(Image.open('public/images/card-back-japanese.jpg'),494,-16),1600,532)
    place(im,card(ImageOps.mirror(Image.open(CACHE/'seller.webp')),594,9),1280,540)
    place(im,stamp('验卡',105),1639,748,angle=-20)
    place(im,logo(),263,151,.36)
    place(im,text('可能是假的',57),614,150)
    place(im,text('这张卡',185),456,381,angle=3)
    place(im,text('哪儿假？',207,GOLD),520,628,angle=3)
    place(im,badge('卡店开发日记  ·  找出破绽',54,PAPER),487,875,angle=3)
    for x,y,r in [(150,250,32),(814,293,49),(864,360,20),(1021,864,45),(945,923,21),(1517,77,42),(1772,508,27)]:
        sparkle(im,x,y,r)
    return im


@lru_cache(None)
def street():
    img=ImageOps.fit(Image.open('public/images/shop-rooms/cartoon/title-street.webp').convert('RGB'),SIZE,method=AA)
    return Image.blend(img,Image.new('RGB',SIZE,'#421e1a'),.38)


@lru_cache(None)
def title():
    title=transparent((1570,320))
    place(title,logo(),394,155,.78)
    place(title,text('：可能是假的',124),1150,158)
    return title


if __name__=='__main__':
    poster().save(OUT/'PTCG-Cover.png')
