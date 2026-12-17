"""Pixel paintings for the seven properties. Render offline with Python and Pillow."""
from math import sin, pi
from pathlib import Path
from runpy import run_path
from PIL import Image, ImageDraw

Pixels = run_path(str(Path(__file__).with_name("draw-room-art.py")))["Pixels"]
OUT = Path(__file__).resolve().parents[1]/"public"/"images"/"shop-rooms"
W, H = 512, 152
INK, CREAM, GOLD = "#332738", "#fff1b6", "#fbb556"
WOOD = (INK, "#53313a", "#92503b", "#c07843", "#f2b861")
WALNUT = ("#211f32", "#422d39", "#73403c", "#a96243", "#f6b568")
GLASS = ("#203645", "#335867", "#5f8b90", "#9bc7bc", "#fff9ce")
ONYX = ("#181930", "#29253f", "#41374b", "#925754", "#ffc35d")
ICE = ("#162343", "#25416a", "#5482ab", "#b5e1ed", "#fcfff3")
IVORY = ("#442745", "#7d4752", "#c6764e", "#ffb753", "#fff39a")
FRONTS = [WOOD, WALNUT, GLASS, ONYX, WALNUT, ICE, IVORY]
LEAVES = ("#183338", "#285246", "#55824a", "#9fb945", "#d2d956")
SUITS = [("#783449","#f16c53"),("#384183","#729de9"),("#0d5d63","#47c9af"),
         ("#672e72","#c275c2"),("#a55530","#ffbe43")]


class Scene(Pixels):
    def __init__(self,tier):
        super().__init__((W,H), INK, 391*tier)
        self.t=tier
        self.wood=FRONTS[tier-1]

    def tint(self,points,color):
        ImageDraw.Draw(self.image,"RGBA").polygon(points,fill=color)

    def glow(self,x,y,r,color):
        draw=ImageDraw.Draw(self.image,"RGBA")
        for i in range(r,1,-2):
            draw.ellipse((x-i,y-i,x+i,y+i), fill=color)

    def star(self,x,y,c=CREAM):
        self.rect(x-2,y,5,1,c)
        self.rect(x,y-2,1,5,c)
        self.rect(x,y,1,1,"#ffffff")

    def beam(self,x,y,w,h,colors=None):
        a,b,c,d,e=colors or self.wood
        R=self.rect
        R(x,y,w,h,a)
        R(x+1,y+1,w-2,h-2,b)
        R(x+1,y+1,w-3,h-3,c)
        R(x+1,y+1,w-2,1,d)
        R(x+1,y+1,1,h-2,d)
        if h>w:
            for _ in range(h//13):
                R(x+self.rng.randrange(2,w-1),y+self.rng.randrange(1,h-9),1,self.rng.randint(2,8),b)
            R(x+1,y+1,1,h//3,e)
        else:
            R(x+2,y+1,w//3,1,e)
            if h>5:self.grain(x+2,y+2,w-7,h-4,b,w//12)

    def card(self,x,y,n,w=11,h=16):
        dark,light=SUITS[n%5]
        R=self.rect
        R(x+1,y+1,w,h,INK)
        R(x,y,w,h,"#f3b637" if n%3 else "#bddeec")
        R(x+1,y+1,w-2,h-2,dark)
        R(x+1,y+2,w-2,h//2,light)
        self.shape([(x+1,y+h//2),(x+w//2,y+h//4),(x+w-2,y+h//2+1)],dark)
        R(x+w-4,y+2,2,2,CREAM)
        R(x+2,y+h-4,w-5,1,light)
        R(x+2,y+h-3,w//2,1,light)
        R(x,y,3,1,CREAM)
        if w>12:self.star(x+w//2,y+h//2)

    def rack(self,x,y,w,rows,deluxe=False):
        R=self.rect
        a,b,c,d,e=self.wood
        dy=26
        h=dy*rows+5
        self.tint([(x-4,y+4),(x+w+3,y+4),(x+w+9,y+h+4),(x-4,y+h+4)],(32,19,40,104))
        R(x,y,w,h,a)
        R(x+3,y+3,w-6,h-5,b)
        for j in range(rows):
            yy=y+j*dy
            R(x+3,yy+2,w-6,6,a)
            R(x+6,yy+7,w-12,1,e if deluxe else c)
            if deluxe:self.glow(x+w//2,yy+10,14,(255,225,170,9))
            xx=x+7
            while xx<x+w-14:
                n=self.rng.randrange(5)
                if deluxe or (j==0 and self.t>1) or n<2:
                    cw=11 if deluxe else 10
                    self.card(xx,yy+9,n,cw,16)
                    if deluxe:R(xx-1,yy+24,cw+2,2,e)
                    xx+=cw+(6 if deluxe else 3)
                elif n==2 and xx<x+w-24:
                    for k in range(3):
                        dark,light=SUITS[(n+k+j)%5]
                        R(xx,yy+10+5*k,16,5,dark)
                        R(xx+1,yy+10+5*k,15,3,light)
                        R(xx+4,yy+11+5*k,5,1,CREAM)
                    xx+=18
                else:
                    for _ in range(3):
                        if xx>x+w-10:break
                        dark,light=SUITS[self.rng.randrange(5)]
                        ht=self.rng.randint(11,17)
                        R(xx,yy+26-ht,5,ht,dark)
                        R(xx,yy+26-ht,3,ht-1,light)
                        R(xx+1,yy+29-ht,3,2,CREAM)
                        R(xx,yy+23,4,1,dark)
                        xx+=6
            self.beam(x,yy+dy,w,5)
            for k in range(x+8,x+w-14,30):
                R(k,yy+dy+1,9,3,"#e9c884");R(k+2,yy+dy+2,5,1,b)
        for k in (x,x+w-5):self.beam(k,y,5,h)
        if deluxe:
            for k in (x+13,x+w-28):
                self.tint([(k+15,y+4),(k+22,y+4),(k-4,y+h-4),(k-11,y+h-4)],(188,242,255,42))
            self.star(x+w-16,y+8)
        self.beam(x-2,y-3,w+4,7)

    def foliage(self,x,y,w,h,colors=LEAVES):
        rng=self.rng
        for i in range(45):
            dx,dy=rng.randint(-w,w),rng.randint(-h,h)
            if (dx/w)**2+(dy/h)**2>1:continue
            col=min(3,max(0,round(1.4-dy/h*1.9)+rng.choice([-1,0,0,1])))
            r=rng.randint(2,5)
            self.ellipse(x+dx-r,y+dy-r,2*r,2*r,colors[col])
            self.rect(x+dx-1,y+dy-r,3,1,colors[col+1])

    def plant(self,x,y,n=1):
        R=self.rect
        self.ellipse(x-14*n,y-2,28*n,4,INK)
        for d in (-6,0,5):
            self.line([(x,y-8*n),(x+d*n,y-24*n)],"#4d3c34",2*n)
            self.foliage(x+d*n,y-(23+int(5*sin(d)))*n,9*n,9*n)
        self.shape([(x-10*n,y-13*n),(x+10*n,y-13*n),(x+7*n,y),(x-7*n,y)],INK)
        R(x-7*n,y-10*n,14*n,9*n,"#a54f37" if self.t<3 else self.wood[2])
        R(x-5*n,y-10*n,4*n,8*n,"#e48649" if self.t<3 else self.wood[3])
        self.beam(x-10*n,y-14*n,20*n,6)

    def lamp(self,x,y):
        R=self.rect
        R(x-1,0,2,y,INK)
        self.ellipse(x-6,y,13,9,GOLD)
        self.ellipse(x-4,y,9,8,CREAM)
        self.shape([(x-13,y+2),(x-5,y-5),(x-3,y-8),(x+3,y-8),(x+5,y-5),(x+13,y+2)],INK)
        self.line([(x-10,y),(x-5,y-4),(x,y-5)],"#c18052",2)
        R(x-13,y+2,27,1,GOLD)
        self.glow(x,y+6,25,(255,179,60,10))

    def floor(self,base,shadow,bright):
        R=self.rect
        R(0,115,W,38,base)
        for x in range(8,W,45):
            self.line([(x,115),(x+(x-256)*.75,155)],shadow)
        for y in (116,121,130,144):
            R(0,y,W,1,shadow);R(0,y+1,W,1,bright)
        R(0,114,W,3,self.wood[0])
        R(0,114,W,1,self.wood[3])
        if self.t<=2:
            self.grain(0,117,W,35,bright,220)
        else:
            for x in range(4,512,53):
                self.tint([(x,117),(x+8,117),(x-28,152),(x-50,152)],(255,248,223,40))
        for k,col in [(0,self.wood[0]),(2,"#dc9656"),(3,"#7b3643" if self.t!=6 else "#34447a")]:
            self.shape([(182+k,122+k),(330-k,122+k),(382-k,152),(130+k,152)],col)

    def crate(self,x,y,w):
        R=self.rect
        R(x+2,y+3,w,23,INK)
        R(x,y,w,22,"#b76939")
        R(x+2,y+1,w-5,20,"#cf834a")
        R(x+3,y+1,w-7,1,"#ffd17b")
        R(x+w-10,y,9,21,"#975033")
        R(x+w//2-3,y,5,10,"#f4ca84")
        R(x+3,y+12,10,6,"#f3d19a")
        R(x+5,y+14,5,1,"#a95e40")
        R(x+5,y+16,3,1,"#a95e40")

    def sky(self,colors,h=118):
        for i,c in enumerate(colors):
            y=i*h//len(colors)
            self.rect(0,y,W,h//len(colors)+1,c)
            if i:self.grain(0,y-2,W,2,c,90)

    def clouds(self,y,color,light,count=12):
        for _ in range(count):
            x=self.rng.randint(-30,W)
            yy=y+self.rng.randint(-12,12)
            for i in range(5):
                r=self.rng.randrange(5,19)
                self.ellipse(x+10*i,yy-r//2,r*2,r,light)
                self.ellipse(x+10*i,yy-r//2+2,r*2,r,color)
            self.rect(x-8,yy+2,72,2,light)

    def street(self,x,y,w,h):
        R=self.rect
        R(x,y,w,h,"#61bfcd")
        R(x,y+h//3,w,h//2,"#a6e0d8")
        for k in range(x+3,x+w-35,45):
            self.ellipse(k+6,y+10,20,10,"#ffefb1")
            R(k,y+15,33,5,"#ffefb1")
        for i,k in enumerate(range(x,x+w-30,32)):
            btm=y+h
            yy=btm-self.rng.randrange(18,39)
            R(k,yy,32,btm-yy,"#f3c27d")
            self.shape([(k,yy),(k+16,yy-12),(k+31,yy)],"#926764")
            for m in range(4,31,8):R(k+m,yy+4,4,8,"#62778a")
            self.foliage(k+14,btm-4,13,10)
        for k in range(x+20,x+w-20,60):
            self.tint([(k,y),(k+14,y),(k-14,y+h),(k-24,y+h)],(255,249,197,76))
        self.beam(x-4,y-4,6,h+8);self.beam(x+w-2,y-4,6,h+8)
        for k in range(x+31,x+w-4,32):self.beam(k,y,5,h)
        self.beam(x-4,y+h//2,w+8,5)
        self.beam(x-8,y+h,w+16,7)
        self.beam(x-6,y-5,w+12,6)


    def oldtown(self):
        old=self.t==1
        R=self.rect
        R(0,0,W,115,"#c68353" if old else "#a34941")
        for y in range(0,115,8):
            for x in range(-12+(y//8%2)*10,W,20):
                R(x,y,19,7,self.rng.choice(["#ad5237","#b96245","#db8051","#d37545"]))
                R(x+1,y,17,1,"#eda45d")
        if old:
            self.shape([(5,10),(134,11),(198,43),(206,33),(214,33),(218,6),
                        (350,3),(355,45),(345,60),(345,69),(335,69),(336,79),
                        (314,80),(311,92),(293,95),(284,110),(205,112),(189,86),(31,88)],"#edb768")
            self.grain(201,10,106,78,"#d59e56",75)
            self.line([(290,4),(287,26),(291,32),(287,35),(288,42),(281,49),(281,56)],"#975238")
            self.line([(286,37),(278,35),(275,32)],"#975238")
        R(0,90,W,25,"#6c3a35")
        for x in range(0,W,14):self.beam(x,91,15,25)
        self.beam(0,89,W,6)
        if old:
            self.street(73,19,114,72)
            self.rack(-7,33,74,3)
            self.rack(368,28,125,3)
            for x in (62,194,354,494):self.beam(x,0,10,115)
            for i in range(4):
                x=303+i*10;y=47+(i%2)*12
                R(x+1,y+1,17,22,"#ab6540")
                R(x,y,16,21,["#f7dc9b","#d98048","#9ca678","#f3c079"][i])
                R(x+6,y-1,4,3,"#f4d284")
                if i==2:self.card(x+3,y+3,i,10,14)
                else:
                    for j in (5,8,11,14):R(x+2,y+j,7+j%4,1,"#956043")
            self.rack(93,89,80,1)
            self.line([(73,57),(105,75),(113,69),(125,70)],"#96785b")
            self.beam(0,1,512,10)
            self.line([(0,11),(98,27),(187,21),(258,10),(325,21),(442,25),(511,7)],INK)
            for x in range(85,184,14):
                y=26-(x-95)//14
                self.shape([(x,y),(x+10,y),(x+4,y+9)],SUITS[x%5][1])
            self.lamp(166,32);self.lamp(329,29)
            self.floor("#975337","#703634","#bd7440")
            self.crate(36,100,39);self.crate(65,106,30);self.crate(46,79,31)
            self.crate(341,100,37);self.crate(368,106,25)
            self.plant(353,91);self.plant(106,125)
            self.plant(465,128)
            for x in range(5,133,12):self.foliage(x,self.rng.randrange(0,19),14,11)
            for x in (19,53,74,97,380,483,501):
                for i in range(0,self.rng.randint(18,60),6):
                    self.foliage(x+(i//6)%2*3,i,4,5)
            for x,w in [(84,18),(112,6),(132,26),(161,13)]:
                self.tint([(x,29),(x+w,29),(x+w+108,151),(x+89,151)],(255,224,131,40))
            self.glow(140,65,37,(255,195,90,6))
            for i in range(68):
                x=self.rng.randint(89,260);y=self.rng.randint(38,131)
                R(x,y,1,1,"#ffe995")
        else:
            self.street(90,15,237,73)
            self.rack(351,35,146,3,True)
            self.rack(-5,26,80,3)
            for x in (74,335,500):self.beam(x,0,10,115)
            for i,x in enumerate(range(80,335,17)):
                c="#e75145" if i%2==0 else "#ffe3a4"
                self.shape([(x+6,6),(x+23,6),(x+16,35),(x,35)],c)
                self.ellipse(x,29,17,14,c)
                R(x,32,17,3,"#b0393b" if i%2==0 else "#da9955")
            self.beam(0,2,512,7)
            for x in [55,356,457]:self.lamp(x,22)
            self.floor("#be7850","#84453b","#e49958")
            self.rack(79,91,104,1,True);self.rack(294,91,73,1,True)
            for x in (72,340,494):self.plant(x,124)
            self.plant(112,131,2)

    def mall(self):
        R=self.rect
        self.sky(["#60b6ce","#86d4de","#c2e5df","#fef1cd"])
        for x in range(-26,W,62):
            self.line([(x,0),(x+29,44)],"#fcffd9",3)
        for y in (35,75):
            for i,x in enumerate(range(0,W,49)):
                R(x,y,48,34,"#488093");R(x+2,y+2,44,31,"#749ea8")
                R(x+2,y+2,44,6,["#da7864","#ebb64e","#63879c","#db7d88"][i%4])
                R(x+11,y+4,26,2,"#fffbd4")
                for k in range(x+4,x+45,9):
                    R(k,y+10,7,13,"#f4dfa4")
                    R(k+2,y+12,4,11,self.rng.choice(["#7fbcaa","#de9583","#bd84a9"]))
            for k in range(0,W,13):R(k,y+20,1,11,"#d6fcf1")
            R(0,y+20,W,2,"#fff4d0");R(0,y+28,W,8,"#dde9d2")
            R(0,y+35,W,5,"#6a929e")
            for k in range(19,W,61):self.foliage(k,y+26,12,6)
        for x in (80,303):
            for c,width in [("#346577",10),("#d5ebc9",6),("#639399",2)]:
                self.line([(x,96),(x+86,52),(x+110,52)],c,width)
        for x in (18,108,190,314,400,481):
            self.beam(x,0,10,117)
            R(x+1,0,6,114,"#bde1d6");R(x+1,0,2,114,"#f9ffda")
        self.beam(0,3,W,10)
        for x in (31,164,341,455):self.lamp(x,23)
        self.floor("#83b1ad","#507881","#bfe1c6")
        self.rack(5,67,120,2,True);self.rack(369,63,136,2,True)
        for x in (46,409,448):
            self.trophy(x,62)
        self.plant(150,121,2);self.plant(361,122);self.plant(506,131,2)
        self.glow(216,25,39,(255,249,198,7))

    def trophy(self,x,y):
        R=self.rect
        R(x-8,y-4,16,4,"#292239")
        R(x-6,y-3,12,2,GOLD)
        R(x-2,y-11,4,7,GOLD)
        for k in (x-11,x+2):
            self.ellipse(k,y-22,10,11,GOLD);self.ellipse(k+2,y-20,6,7,"#936043")
        self.ellipse(x-7,y-23,15,15,"#ec842c")
        R(x-7,y-23,15,8,GOLD)
        R(x-8,y-24,17,2,CREAM)
        R(x-4,y-22,2,10,"#ffe966")
        self.star(x+5,y-22)

    def gallery(self):
        R=self.rect
        self.sky(["#16162f","#242544","#322b47","#3e3149"])
        for x in range(-16,W,71):
            self.beam(x,11,8,104)
            R(x+2,19,1,84,GOLD)
            R(x+10,17,58,92,"#15152b")
            R(x+11,17,56,90,"#28283d")
        for i,x in enumerate((24,95,166,345,416,487)):
            self.tint([(x-3,20),(x+3,20),(x+35,110),(x-35,110)],(231,171,110,33))
            self.glow(x,44,23,(255,191,94,11))
            R(x-10,16,20,6,INK);R(x-7,21,14,2,CREAM)
            if i in (1,4):
                self.trophy(x,54)
                self.glow(x,46,20,(255,194,80,9))
            else:
                R(x-17,33,35,48,"#ce8546")
                R(x-16,34,33,46,INK)
                self.card(x-12,38,i+3,25,36)
                self.star(x+12,38)
            self.beam(x-24,81,48,6)
            self.beam(x-19,87,38,30)
            R(x-16,89,32,24,"#242037")
            R(x-6,92,12,3,"#bb764d")
        self.beam(0,7,W,8)
        self.floor("#39334c","#27253d","#696175")
        for x in (55,133,379,457):
            R(x-1,93,3,35,GOLD);self.ellipse(x-4,90,9,8,GOLD)
            self.star(x-1,92)
            R(x-7,126,15,3,"#a05437")
        for x in (55,379):self.line([(x,98),(x+14,105),(x+39,109),(x+63,105),(x+78,98)],"#b13d49",3)
        self.plant(5,127);self.plant(506,125)


    def city(self,night):
        R=self.rect
        rng=self.rng
        colors=("#10254d","#1b3c72","#34568e","#5a75ad","#8987ba","#f0a0aa") if night else (
            "#319ed0","#4fb5d9","#73ccdf","#abe4df","#f8e4ba","#ffd69d")
        self.sky(colors)
        if night:
            for _ in range(130):R(rng.randrange(W),rng.randrange(65),1,1,"#97cce0")
            self.ellipse(323,26,24,24,"#fcffdb")
            self.ellipse(328,23,22,22,"#32568e")
            self.glow(333,36,27,(128,232,255,7))
            self.clouds(60,"#636aa2","#a093ba",5)
        else:
            self.clouds(36,"#e2f7ed","#fffcc9",8)
            self.clouds(52,"#d1edf3","#fcfbe2",5)
            for x in (150,161,174,367):
                y=31+x%7
                self.line([(x-4,y-2),(x,y),(x+3,y-2)],"#425e80")
        for depth in range(3):
            x=-2
            while x<W:
                w=rng.randrange(7,18)+depth*5
                y=rng.randint(57,78)+depth*11
                if x<115 or x>408:y-=rng.randrange(8,21)
                if 141<x<186 and depth==1:y=39
                wall=(["#676896","#3c5086","#1e3866"] if night else ["#83baca","#548ea7","#406683"])[depth]
                edge=(["#505581","#283764","#111d41"] if night else ["#649bba","#476388","#293b5c"])[depth]
                bright=(["#efa0b3","#99bdff","#ffb476"] if night else ["#badee6","#bdd7cb","#84d4dc"])[depth]
                R(x,y,w,116-y,wall);R(x,y,w//3,116-y,edge)
                R(x,y,w,1,bright);R(x+2,y-4,w//2,4,edge)
                if rng.random()<.4:
                    R(x+4,y-11,1,9,edge);R(x+4,y-12,1,1,"#ff7574")
                for v in range(y+3,113,4):
                    if depth==0 and v>85:break
                    for u in range(x+1,x+w-2,4):
                        if rng.random()<.5:R(u,v,2,2,bright)
                x+=w+1
        if night:
            self.clouds(103,"#94a3ce","#d9e7ed",12)
            for x in (58,410):
                self.line([(x-80,60),(x-27,81),(x+24,83),(x+73,68)],"#dffbff",2)
                for i in range(0,27,4):
                    R(x+i,64+i//2,1,34-i//2,"#9bc0d6")
                R(x-1,54,5,48,"#253452");R(x-1,54,2,48,"#9bd8e7")
                R(x-111,96,220,5,"#1c3259");R(x-111,96,220,2,"#e6c998")
                self.star(x+1,55)
        for x in range(-4,W,86):
            self.beam(x,0,8,117)
            if night:
                self.line([(x+3,1),(x+46,58),(x+87,1)],"#20345c",5)
                self.line([(x+3,0),(x+46,57),(x+87,0)],"#a4d8e2",2)
            else:
                self.tint([(x+66,8),(x+76,8),(x+26,112),(x+13,112)],(221,251,245,42))
        self.beam(0,1,W,10)
        self.beam(0,107,W,8)
        if night:
            for x in (49,215,301,472):
                R(x,0,1,21,"#132653")
                self.ellipse(x-5,18,11,12,"#95b0ec")
                self.ellipse(x-3,19,7,9,"#c7fffe")
                self.glow(x,22,20,(147,212,255,14))
        else:
            self.beam(0,25,W,5)
            for x in (119,402):self.lamp(x,38)

    def summit(self):
        R=self.rect
        self.sky(["#6c457c","#ae5076","#ee7176","#ffa463","#ffdc85","#ffdb95","#f7946a"])
        self.ellipse(306,27,47,47,"#fff8a6")
        self.glow(330,48,44,(255,232,123,15))
        self.clouds(43,"#ffb360","#ffe291",6)
        for i in range(24):
            x=self.rng.randrange(W)
            y=self.rng.randrange(49,89)
            R(x,y,12,106-y,"#a85471");R(x+2,y-6,5,8,"#a85471")
            R(x,y,3,90-y,"#ff875e")
        for y,c,l in [(70,"#f99b6a","#ffe998"),(87,"#ed7169","#ffcf79"),(102,"#a44b78","#fa9872")]:
            self.clouds(y,c,l,24)
        self.clouds(110,"#aa4d72","#eb776a",21)
        for x in range(0,512,102):
            arch=[(x,113),(x,49),(x+4,32),(x+14,18),(x+32,7),(x+51,4),
                  (x+70,7),(x+88,18),(x+98,32),(x+102,49),(x+102,113)]
            for col,w in [(INK,13),("#984951",9),("#ffbf54",6),("#fff69b",2)]:
                self.line(arch,col,w)
            self.beam(x-7,42,15,73)
            for k in (38,46,101,110):
                self.beam(x-11,k,23,6)
            for dx in (14,88):R(x+dx,26,2,86,"#feaf47")
            mid=x+51
            R(mid,0,1,29,INK)
            self.shape([(mid,21),(mid+7,32),(mid,44),(mid-7,32)],"#772e45")
            self.shape([(mid,23),(mid+5,32),(mid,41),(mid-5,32)],"#ffe06c")
            self.star(mid,32,"#ffffff")
        R(0,0,W,6,INK)
        R(0,5,W,2,GOLD)
        for x in range(0,W,12):R(x,94,3,21,"#713446")
        self.beam(0,91,W,7)
        for x in (0,410):
            self.shape([(x,0),(x+102,0),(x+102,116),(x+85,116),(x+98,52),
                        (x+61,17),(x+42,17),(x+5,52),(x+16,116),(x,116)],"#842145")
            self.line([(x,48),(x+42,14),(x+61,14),(x+101,48)],GOLD,3)
        self.glow(322,53,42,(255,213,76,7))

    def tower(self):
        if self.t<7:self.city(self.t==6)
        else:self.summit()
        self.floor(*[("#af705a","#874248","#e3895e"),("#6f86b1","#50619c","#b5d5e0"),
                    ("#dc8350","#933c51","#ffde88")][self.t-5])
        if self.t==5:
            self.rack(14,65,106,2,True)
            self.rack(392,65,106,2,True)
            self.plant(136,125,2)
            self.plant(372,119)
            self.trophy(465,61)
        else:
            for x in (34,373):
                self.beam(x,54,106,6)
                self.rack(x,86,106,1,True)
                for k in (x+5,x+88):self.beam(k,117,13,9)
                if self.t==7:
                    self.trophy(x+53,53)
                    for k in (x+17,x+79):
                        self.plant(k,85)
                else:
                    self.card(x+22,29,1,19,27)
                    self.card(x+59,29,2,19,27)
                    self.star(x+39,31)
            for x in (12,500):
                self.plant(x,131,2)
        for x in (132,387):
            self.star(x,76)

    # Hand-lettered shelf signs use the same pixel grid as the packs.
    def placard(self,x,y,singles=False):
        ka=("00001000000","00001111100","00001000000","00001000000","11111111111",
            "00001000000","00001100000","00001011000","00001000100","00001000000","00001000000")
        bao=("00100000000","00111111110","01000000010","10111111010","00100001010",
             "00111111010","00100000010","00100000110","00100000000","00100000001","00111111111")
        dan=("00100000100","00010001000","01111111110","01000100010","01111111110",
             "01000100010","01111111110","00000100000","11111111111","00000100000","00000100000")
        self.beam(x-3,y-3,36,21)
        self.rect(x-1,y-1,32,17,"#233544" if singles else "#842e36")
        for k,rows in enumerate((dan,ka) if singles else (ka,bao)):
            for v,line in enumerate(rows):
                for u,ink in enumerate(line):
                    if ink=='1':self.rect(x+2+k*14+u,y+2+v,1,1,CREAM)
        self.rect(x-2,y+6,2,2,GOLD);self.rect(x+30,y+6,2,2,GOLD)

    def graphic(self,x,y,n):
        # Original tiny pack illustrations: a mountain dragon, a wing, a comet, a little owl.
        art=[
            ("...o.....o...", "...oo...oo...", "...oaxxaoo...", "..oxxaaaxo...", ".xxwaaaaxxoo.", ".oxxawxaaaao.", "...oxxxawwoo.",
             "....oxaaoo...", "..aoxxaxxo...", ".axxxaxxooo..", "ooxxwaawxxoo.", "...owwwwwwo.."),
            ("..........xo.", ".........wxo.", ".......wwwxo.", ".....wwwaxxo.", "....wwaaxxoo.", "...wwaaxwwxo.",
             "..wwaaaxxoo..","..waaxxwwxo..", ".waaxxooo....", ".aaxxo.......", "awxo.........", "xo..........."),
            (".....a....www", "....awa..wwax", "....awa.wwaxo", "aaaawwwwwaxo.", ".awwwwwwwxo..","..awwwwaxo...",
             "...awwwao....", "..aawwxaao...", "..aaxxxaao...", ".aaaxo..ao...", "aaxo.........","xo..........."),
            (".o.........o.",".xo..ooo..ox.", ".axxxxxxxxa..", "..axaxaaxa...", ".owwwxaxwwwo.", "owwoxxaxxowwo",
             "owwoxwwwxowwo", ".owwxaaaxwwo.", "..axxaxxxxa..", "..oxxwwwxxo..","...oxxxxxo...","...aa...aa...")]
        for v,row in enumerate(art[n%4]):
            for u,s in enumerate(row):
                if s!='.':self.rect(x+u,y+v,1,1,dict(o="#251c39",x=SUITS[n%5][0],a="#ffc642",w="#fff8da")[s])

    def pack(self,x,y,n):
        R=self.rect
        dark,light=SUITS[n%5]
        R(x-1,y-1,20,32,"#221d30")
        R(x,y,18,30,dark)
        R(x+1,y,16,29,light)
        self.shape([(x+1,y+9),(x+16,y+3),(x+16,y+7),(x+1,y+24)],dark)
        self.shape([(x+17,y+12),(x+17,y+25),(x+3,y+25)],dark)
        self.graphic(x+3,y+9,n)
        for yy in (y,y+27):
            R(x,yy,18,3,dark)
            for k in range(0,18,2):R(x+k,yy,1,2,light)
            R(x+1,yy,15,1,"#fff1bf")
        for k in (2,7,12):
            R(x+k,y+4,4,4,INK)
            R(x+k,y+4,3,3,"#ffe379")
        R(x+3,y+23,12,1,CREAM);R(x+4,y+25,8,1,light)
        R(x+1,y+5,1,12,CREAM)

    def stock(self,x,y,cols):
        R=self.rect
        # Two open cartons with packs stacked in staggered rows.
        for i in range(cols):
            n=i+2*self.t
            dark,light=SUITS[n%5]
            xx=x+i*35
            R(xx-1,y,35,35,INK)
            R(xx,y+1,33,33,dark)
            R(xx+1,y+2,31,9,light)
            self.star(xx+5,y+6)
            R(xx+10,y+5,18,2,CREAM);R(xx+13,y+8,11,1,CREAM)
            for j in range(2):
                for k in range(3):
                    xp=xx+2+k*10-j;yp=y+12+j*4
                    R(xp,yp,9,10,INK);R(xp+1,yp+1,7,7,light)
                    R(xp+2,yp+1,5,1,CREAM)
            R(xx,y+25,33,9,light);R(xx,y+25,33,1,CREAM)
            R(xx+4,y+28,10,3,dark);R(xx+20,y+28,9,3,CREAM)
            self.star(xx+16,y+29)
            R(xx+1,y+34,31,1,dark)

    def packwall(self,x,y,count):
        R=self.rect
        a,b,c,d,e=self.wood
        w=count*22+8
        self.beam(x-3,y-3,w+6,50)
        R(x+1,y+1,w-2,44,a)
        R(x+2,y+3,w-4,42,b)
        for i in range(count):
            xx=x+6+i*22
            self.pack(xx,y+8,self.t+i//2)
            R(xx+8,y+2,2,7,d)
            R(xx+6,y+7,6,1,e)
            R(xx+2,y+39,14,5,CREAM)
            R(xx+4,y+40,2,3,a)
            R(xx+8,y+41,6,1,b)
        self.beam(x-4,y-5,w+8,6)
        self.beam(x-4,y+45,w+8,6)
        self.placard(x+w//2-15,y-13)
        for k in range(x+6,x+w-12,22):self.glow(k+7,y+7,8,(255,203,116,9))

    def display(self,x,y,n):
        # Lit glass case, each card has a clear slab, a grading label and a price.
        R=self.rect
        a,b,c,d,e=self.wood
        w=26*n+8
        self.tint([(x-5,y+6),(x+w,y+1),(x+w+7,y+64),(x-7,y+64)],(26,22,43,100))
        self.beam(x,y,w,61)
        R(x+4,y+2,w-8,44,"#163245")
        R(x+4,y+2,w-8,10,"#275464")
        R(x+4,y+2,w-8,2,"#ffffcc")
        R(x+4,y+33,w-8,12,"#426373")
        for i in range(n):
            xx=x+7+i*26
            k=(self.t+2*i+1)%5
            dark,light=SUITS[k]
            R(xx,y+6,21,31,"#081f31")
            R(xx,y+5,20,31,"#c6e0d7");R(xx+1,y+6,18,29,"#5a91a6")
            R(xx+1,y+6,18,5,"#b44642");R(xx+2,y+7,16,3,"#fcedc4")
            R(xx+3,y+8,6,1,"#57434b");R(xx+15,y+8,2,1,"#bd4a3e")
            R(xx+2,y+12,16,22,GOLD);R(xx+3,y+13,14,20,light)
            self.graphic(xx+3,y+15,k)
            R(xx+3,y+28,14,5,"#ecc581")
            R(xx+4,y+29,11,1,dark);R(xx+4,y+31,6,1,dark)
            R(xx+2,y+36,16,3,INK)
            R(xx+2,y+39,16,5,CREAM);R(xx+4,y+40,2,3,INK);R(xx+8,y+41,8,1,INK)
            if i%3==0:self.star(xx+18,y+13)
        for k in range(x+26,x+w-7,49):
            self.tint([(k,y+4),(k+7,y+4),(k-14,y+44),(k-22,y+44)],(194,245,255,58))
        self.beam(x-3,y-3,w+6,5)
        self.beam(x-3,y+45,w+6,6)
        R(x+3,y+51,w-6,7,b)
        R(x+w//2,y+51,2,7,a)
        for k in (-6,5):R(x+w//2+k,y+53,3,2,d)
        if self.t>1:self.placard(x+w//2-15,y-13,True)

    def merchandise(self):
        if self.t==1:
            self.packwall(6,65,3)
            self.display(383,72,4)
            self.stock(331,91,1)
            self.placard(420,59,True)
            self.plant(500,132)
            self.stock(108,89,2)
        elif self.t==2:
            self.display(9,70,5)
            self.packwall(353,60,6)
            self.stock(313,89,2)
            self.plant(490,128)
        elif self.t==3:
            self.display(9,65,4)
            self.packwall(382,59,5)
            self.stock(334,89,2)
            self.plant(502,125)
        elif self.t==4:
            self.packwall(12,67,5)
            self.display(358,68,5)
            self.stock(115,98,2)
        elif self.t==5:
            self.packwall(12,62,4)
            self.display(378,64,4)
            self.stock(323,88,2)
            self.plant(495,121)
        elif self.t==6:
            self.packwall(16,66,5)
            self.display(358,67,5)
            self.plant(501,130)
            self.stock(108,96,2)
        else:
            self.packwall(16,65,5)
            self.display(371,67,4)
            self.stock(104,95,2)
            self.plant(500,131,2)

if __name__=="__main__":
    for tier in range(1,8):
        scene=Scene(tier)
        if tier<=2:scene.oldtown()
        elif tier==3:scene.mall()
        elif tier==4:scene.gallery()
        else:scene.tower()
        scene.merchandise()
        scene.image.quantize(colors=208).save(OUT/f"counter-{tier}.png",optimize=True)

