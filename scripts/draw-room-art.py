"""Draw the shop's offline pixel scenery. Run with Python and Pillow."""
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw


OUT = Path(__file__).resolve().parents[1] / "public" / "images" / "shop-rooms"
WIDTH, HEIGHT = 480, 112
ROOMS = ("packs", "inventory", "shelves", "grading", "operations", "workshop",
         "business", "journey", "encyclopedia", "morning", "closing", "reveal")
INK, PAPER, GOLD = "#2d393b", "#f6e8bd", "#eeb968"
LEAVES = ("#354e43", "#557957", "#78a46a", "#b6c881")
WOOD = ("#4c3c38", "#74513e", "#a77852", "#cd9c69")
PAINT = ("#c67255", "#5f8e8a", "#dba953", "#8a7b9e", "#8aa372")
# Wall shadow, wall light, beams, counter, trim, outside sky, far skyline
PALETTES = (
    ("#a98c67","#dcc098","#745644","#976749","#c99a67","#b4d3bc","#8aaa98"),
    ("#ac7965","#e2ae87","#784d43","#ad6452","#dc9968","#b3d8cc","#97b9b0"),
    ("#8ba6a1","#c6d8bc","#53767a","#688f87","#afd3c2","#badfda","#8cb8b5"),
    ("#59665e","#8b9380","#454c50","#585c5a","#bc9d71","#a3bdc3","#839da7"),
    ("#8f8877","#c4b991","#69524b","#8f6455","#d4aa79","#ced9cb","#94aeb1"),
    ("#9baab1","#d8e3e1","#708190","#a9bac0","#f0e8d1","#ccdde2","#a7b9c9"),
    ("#aa9983","#e7d8ae","#66545a","#978b87","#e5c173","#f2d5b1","#c3b9b7"),
)


class Pixels:
    def __init__(self, size, fill, seed):
        self.image = Image.new("RGB", size, fill)
        self.d = ImageDraw.Draw(self.image)
        self.rng = Random(seed)

    def rect(self, x, y, w, h, color):
        if w > 0 and h > 0:
            self.d.rectangle((x, y, x+w-1, y+h-1), fill=color)

    def line(self, points, color, width=1):
        self.d.line(points, fill=color, width=width)

    def shape(self, points, fill):
        self.d.polygon(points, fill=fill)

    def box(self, x, y, w, h, color, trim=PAPER):
        self.rect(x, y, w, h, INK)
        self.rect(x+1, y+1, w-2, h-2, color)
        self.rect(x+2, y+2, w-4, 1, trim)

    def ellipse(self, x, y, w, h, color):
        self.d.ellipse((x, y, x+w-1, y+h-1), fill=color)

    def grain(self, x, y, w, h, color, count):
        for _ in range(count):
            self.rect(self.rng.randrange(x,x+w), self.rng.randrange(y,y+h),self.rng.randrange(1,5),1,color)


def skyline(p, x, y, w, h, tier, sky, far, night=False):
    p.rect(x,y,w,h,sky)
    for i in range(3):
        xx=x+(i*51+13)%w
        yy=y+5+(i*19+5)%max(8,h//2)
        if night:
            p.rect(xx,yy,2,1,PAPER)
        else:
            cloud_width=min(23,x+w-xx)
            p.rect(xx,yy,cloud_width,2,"#e9e8cc")
            p.rect(xx+2,yy-1,max(0,cloud_width-5),1,"#e9e8cc")
    xx=x
    while xx<x+w:
        bw=min(p.rng.randrange(4,16),x+w-xx)
        ht=p.rng.randrange(2,max(4,h//(3 if tier<5 else 2)))
        p.rect(xx,y+h-ht,bw,ht,far)
        if bw>5:
            p.rect(xx+2,y+h-ht-2,bw-4,2,far)
            for wy in range(y+h-ht+3,y+h-1,5):
                for wx in range(xx+2,xx+bw-1,4):
                    if p.rng.random()<.5: p.rect(wx,wy,1,2,sky if not night else GOLD)
        xx+=bw


def window(p, x, y, w, h, tier, colors, night=False):
    wall, light, beam, wood, trim, sky, far = colors
    p.rect(x-2,y-2,w+4,h+6,wall)
    p.box(x,y,w,h,beam,trim)
    skyline(p,x+3,y+3,w-6,h-7,tier,"#394a64" if night else sky,"#617180" if night else far,night)
    for xx in range(x+w//3,x+w-6,max(5,w//3)):
        p.rect(xx,y+2,2,h-4,beam);p.rect(xx+1,y+3,1,h-6,trim)
    p.rect(x+1,y+h//2,w-2,2,beam)
    p.rect(x-3,y+h,w+6,2,trim);p.rect(x-2,y+h+2,w+4,2,beam)


def lamp(p, x, drop, large=False):
    half=12 if large else 6
    p.rect(x-1,0,2,drop,INK)
    p.shape([(x-3,drop),(x+3,drop),(x+half,drop+7),(x+half,drop+9),
             (x-half,drop+9),(x-half,drop+7)],INK)
    p.shape([(x-2,drop+1),(x+2,drop+1),(x+half-2,drop+7),(x-half+2,drop+7)],"#a07853")
    p.rect(x-half+2,drop+8,half*2-3,2,GOLD);p.rect(x-2,drop+10,4,2,PAPER)


def architecture(p,tier,colors,night):
    shadow,light,beam,wood,trim,sky,far=colors
    p.rect(0,0,WIDTH,HEIGHT,light)
    for y in range(9,80,12):
        offset=((y//12)%2)*16
        if tier in (1,2,3):
            p.rect(0,y,WIDTH,1,shadow)
            for x in range(offset,WIDTH,32): p.rect(x,y-11,1,11,shadow)
    if tier==1:
        window(p,161,13,152,41,tier,colors,night)
        for x in [9,125,347,464]: p.rect(x,0,4,70,beam);p.rect(x+1,0,1,68,trim)
        for x in [64,403]: lamp(p,x,12)
    elif tier==2:
        window(p,118,9,245,44,tier,colors,night)
        for x in range(112,369,12):
            c=PAPER if x%24<12 else "#b66451"
            p.rect(x,1,12,8,c);p.rect(x+1,9,10,2,c)
        for x in [19,446]: lamp(p,x,15,True)
    elif tier==3:
        for x in [17,133,249,365]: window(p,x,8,102,48,tier,colors,night)
        p.rect(0,1,WIDTH,3,beam)
        for x in [44,192,341]: p.box(x,1,73,4,"#d9d5ba")
    elif tier==4:
        for x in [15,70,125,180,235,290,345,400,455]:
            p.rect(x-8,1,18,61,shadow);p.rect(x-4,3,10,54,light);p.rect(x-9,56,20,4,beam)
        window(p,155,9,166,44,tier,colors,night)
        for x in [61,109,372,420]: lamp(p,x,7)
    elif tier in (5,6):
        skyline(p,0,0,WIDTH,57,tier,sky,far,night)
        for x in range(0,WIDTH,55 if tier==5 else 96):
            p.rect(x,0,4,60,beam);p.rect(x+1,0,1,58,trim)
            if tier==6: p.line([(x,0),(x+47,56),(x+93,0)],beam,2)
        p.rect(0,14,WIDTH,2,beam);p.rect(0,57,WIDTH,3,trim)
    else:
        skyline(p,0,0,WIDTH,61,tier,sky,far,night)
        for x in range(-40,WIDTH,83):
            p.line([(x,60),(x,22),(x+5,15),(x+15,7),(x+30,1),
                    (x+52,1),(x+67,7),(x+77,15),(x+82,22),(x+82,60)],beam,3)
            p.rect(x+38,0,4,57,trim);p.rect(x,24,83,1,trim)
        for x in (42,432): lamp(p,x,12,True)
    # A substantial tabletop with bracketed cabinetry under the working edge.
    p.rect(0,60,WIDTH,52,wood);p.rect(0,61,WIDTH,2,trim)
    p.grain(0,65,WIDTH,19,beam,220);p.rect(0,87,WIDTH,3,trim);p.rect(0,90,WIDTH,3,INK)
    for x in range(-44,WIDTH,76):
        p.rect(x,96,70,17,beam);p.rect(x+2,98,66,14,wood);p.rect(x+27,99,16,2,trim)


def card(p,x,y,w,h,c):
    p.box(x,y,w,h,"#d6b97e",PAPER);p.rect(x+2,y+3,w-4,max(3,h//2-2),c)
    p.rect(x+3,y+h//2+3,max(2,w-6),1,INK)
    p.rect(x+w//2,y+5,max(1,w//4-1),max(2,h//4-1),PAPER)


def books(p,x,y,n,tall=21):
    for i in range(n):
        w=4+(i*3)%5;h=tall-(i*5)%9;c=PAINT[i%len(PAINT)]
        p.box(x,y-h,w,h,c);p.rect(x+1,y-4,w-2,1,INK);x+=w


def plant(p,x,y,size=1):
    p.shape([(x-6*size,y-9*size),(x+6*size,y-9*size),(x+4*size,y),(x-4*size,y)],WOOD[1])
    p.rect(x-7*size,y-10*size,14*size,3*size,WOOD[2])
    for dx,dy in [(-5,-12),(5,-16),(1,-23),(-4,-19),(3,-14)]:
        p.ellipse(x+dx*size-4*size,y+dy*size,8*size,7*size,LEAVES[0]);p.rect(x+dx*size-2*size,y+dy*size+size,3*size,2*size,LEAVES[2])


def desk_lamp(p,x,y):
    p.ellipse(x-10,y-4,23,5,INK);p.rect(x-8,y-4,17,2,"#769386")
    p.line([(x,y-5),(x-8,y-22),(x+4,y-33)],INK,4)
    p.line([(x,y-5),(x-8,y-22),(x+4,y-33)],"#aab6a0",1)
    p.shape([(x,y-34),(x+7,y-35),(x+16,y-26),(x+4,y-20),(x,y-26)],INK)
    p.line([(x+4,y-22),(x+14,y-27)],GOLD,2)


def magnifier(p,x,y):
    p.line([(x+8,y+7),(x+19,y+15)],INK,5);p.line([(x+9,y+8),(x+18,y+14)],WOOD[2],2)
    p.ellipse(x-10,y-10,22,21,INK); p.ellipse(x-8,y-8,18,17,"#7ca6a0")
    p.line([(x-6,y),(x-4,y-4),(x,y-5)],PAPER,2);p.rect(x+4,y+4,3,1,"#638981")


def album(p,x,y,w=50):
    p.shape([(x,y+4),(x+4,y),(x+w//2-3,y+1),(x+w//2,y+4),(x+w//2+4,y+1),(x+w-2,y),(x+w,y+4),(x+w,y+24),(x+w//2+1,y+28),(x,y+26)],INK)
    for k in [0,1]:
        xx=x+k*(w//2)+2
        p.rect(xx,y+3,w//2-3,20,PAPER);p.rect(xx,y+23,w//2-4,2,"#ad9572")
        for i in range(3): p.rect(xx+3,y+6+i*5,w//2-10,1,"#bcaa89")
    p.rect(x+w//2-1,y+4,2,21,WOOD[2])


def crate(p,x,y,w=34):
    p.box(x,y,w,19,WOOD[2],WOOD[3])
    for xx in range(x+5,x+w,7):p.rect(xx,y+3,1,13,WOOD[1])
    p.line([(x+2,y+15),(x+w-3,y+4)],WOOD[1],3);p.rect(x+1,y+16,w-2,2,WOOD[3])


def register(p,x,y):
    p.box(x+3,y-25,24,18,"#778d87");p.box(x+7,y-23,17,8,"#b7cb9d")
    for i in range(3):p.rect(x+11+i*3,y-20,2,3,INK)
    p.box(x,y-10,36,11,"#6b776d");p.box(x+20,y-13,12,9,"#ceb680")
    for yy in [y-11,y-8]:
        for xx in range(x+22,x+30,3):p.rect(xx,yy,2,1,INK)


def coins(p,x,y,n=4):
    for i in range(n):
        p.ellipse(x,y-i*2,11,5,"#875d3d");p.ellipse(x,y-i*2-1,11,4,GOLD)
        p.rect(x+3,y-i*2-1,5,1,PAPER)


def scene(name,tier):
    p=Pixels((WIDTH,HEIGHT),PAPER,ROOMS.index(name)*193+tier)
    colors=PALETTES[tier-1]
    architecture(p,tier,colors,name in ("operations","closing","reveal"))
    if name in ("inventory","encyclopedia","shelves"):
        for x in (18,310):
            p.box(x,25,153,42,WOOD[1],WOOD[3]);p.rect(x+3,28,147,34,WOOD[0])
            if name=="encyclopedia": books(p,x+7,61,20,30)
            elif name=="inventory":
                for i in range(9):
                    xx=x+6+i*15;p.box(xx,34+(i%3),13,28-i%3,PAINT[i%5]);p.rect(xx+3,46,7,8,PAPER);p.rect(xx+5,48,3,2,WOOD[2])
            else:
                for i in range(7): card(p,x+7+i*20,38,14,21,PAINT[i%5])
            p.rect(x+1,63,151,3,WOOD[3])
        if name=="encyclopedia":album(p,202,53,65);books(p,77,81,5)
        elif name=="inventory":album(p,210,59);plant(p,290,79)
        else: register(p,199,77);crate(p,252,61)
    elif name in ("grading","workshop"):
        for x in (15,322):
            p.box(x,18,140,42,"#a88b6c")
            for xx in range(x+5,x+137,5):
                for yy in range(23,55,5):p.rect(xx,yy,1,1,WOOD[1])
            if name=="workshop":
                for i in range(8):
                    xx=x+8+i*16; yy=26+i%3*3
                    p.rect(xx,yy,2,15,INK);p.rect(xx-1,yy+9,4,9,PAINT[i%5])
                    p.rect(xx-2,yy-2,6,3,"#ccd1b9")
            else:
                for i in range(5):p.box(x+8+i*25,27,18,27,"#aac0b1");card(p,x+10+i*25,33,14,19,PAINT[i%5])
        desk_lamp(p,186,76)
        if name=="grading":
            p.box(214,62,86,19,"#6c8f80");card(p,233,57,14,20,"#799d87");magnifier(p,268,60)
        else:
            p.box(201,61,74,19,"#699687")
            for xx in range(206,273,6):p.rect(xx,63,1,14,"#84a799")
            p.line([(224,72),(239,60)],PAPER,2);p.rect(249,65,9,10,WOOD[1]);p.box(291,62,31,15,"#9e674e")
    elif name in ("packs","reveal"):
        for x in (21,363):
            p.box(x,41,89,23,WOOD[1],WOOD[3])
            for i in range(5):
                xx=x+i*16+4;yy=31-i%2*4
                p.box(xx,yy,14,28,PAINT[i]);p.rect(xx+3,yy+2,8,2,PAPER);p.rect(xx+3,yy+24,8,1,GOLD)
                p.shape([(xx+7,yy+7),(xx+11,yy+13),(xx+7,yy+17),(xx+3,yy+13)],PAPER)
        p.box(166,59,151,23,"#52766c")
        for i in range(4):card(p,186+i*17,56-i%2*4,13,21,PAINT[i])
        p.ellipse(267,64,10,7,INK);p.ellipse(276,64,10,7,INK)
        p.line([(272,68),(299,55)],"#c3c8b4",2);p.line([(280,68),(294,52)],"#c3c8b4",2)
    elif name in ("business","closing"):
        books(p,29,72,10,25);desk_lamp(p,131,76);album(p,200,52,75);coins(p,284,74,5);coins(p,298,75,3)
        p.box(345,37,70,35,WOOD[2],WOOD[3])
        for j in range(5):
            y=43+j*5;p.rect(349,y,62,1,INK)
            for i in range(7):p.rect(350+i*5+(10 if i>j else 0),y-1,3,3,GOLD if i%2 else "#c37558")
        if name=="closing":register(p,422,76)
    elif name=="operations":
        for x in (8,176,340):
            p.box(x,15,133,45,"#493f50",WOOD[3])
            for i in range(10):
                c="#bf8667" if i%2 else "#e1c58f";p.rect(x+i*13,13,13,9,c);p.rect(x+i*13+2,22,9,3,c)
            for i in range(5):crate(p,x+4+i*23,50-i%2*3,25)
        for i in range(11):
            x=12+i*44;yy=3+min(i,10-i)
            p.line([(x-12,yy-3),(x+12,yy)],INK)
            p.rect(x,yy,1,3,INK);p.ellipse(x-3,yy+2,8,8,GOLD);p.rect(x,yy+4,2,4,PAPER)
    elif name=="journey":
        for x in (15,359):crate(p,x,55,50);crate(p,x+24,38,46);crate(p,x+48,61,39)
        p.box(158,12,155,56,WOOD[2],WOOD[3]);p.box(164,16,143,47,"#c7c2a0")
        p.line([(172,52),(187,41),(211,44),(227,31),(252,39),(286,21)],"#648d8c",4)
        for xx,yy in [(178,43),(207,46),(225,38),(253,34),(281,24)]:p.rect(xx,yy,4,4,"#a45c4f")
        p.rect(170,60,31,1,WOOD[2]);plant(p,333,79)
    else:
        plant(p,45,80,2);album(p,187,53,77)
        p.ellipse(277,70,24,8,WOOD[1]);p.ellipse(294,61,10,10,PAPER);p.ellipse(296,63,5,6,WOOD[2])
        p.box(278,59,17,13,PAPER);p.ellipse(278,56,17,7,"#d6c593");p.ellipse(280,58,13,4,WOOD[1])
        books(p,367,74,7,21)
    return p.image


def tree(p,x,y,s):
    p.ellipse(x-14*s,y-2*s,31*s,5*s,"#899a7e");p.rect(x-2*s,y-24*s,6*s,25*s,WOOD[1]);p.rect(x-1*s,y-17*s,2*s,14*s,WOOD[2])
    for dx,dy,r in [(-6,-25,12),(6,-30,11),(-1,-38,10)]:
        p.ellipse(x+(dx-r)*s,y+(dy-r)*s,r*2*s,r*2*s,LEAVES[0])
        p.ellipse(x+(dx-r+1)*s,y+(dy-r)*s,(r*2-3)*s,(r*2-4)*s,LEAVES[1])
    for _ in range(40):
        dx=p.rng.randrange(-12,13);dy=p.rng.randrange(-43,-24)
        if abs(dx)+abs(dy+33)<19:p.rect(x+dx*s,y+dy*s,p.rng.randrange(1,4)*s,s,LEAVES[2] if dx>-6 else LEAVES[3])


def roof(p,x,y,w,h):
    p.shape([(x,y+h),(x+14,y),(x+w-13,y),(x+w,y+h),(x+w,y+h+4),(x,y+h+4)],INK)
    for i in range(h):
        inset=14-i*14//h
        p.rect(x+inset+1,y+i,w-2*inset-1,1,("#a05950","#bb6b55","#cc8062","#d89870")[i%5 if i%5<4 else 1])
    for i in range(11,w-8,11):p.line([(x+i+4,y+2),(x+i,y+h-1)],"#94594f")
    p.rect(x,y+h,w,2,"#f0b785")


def shopfront(p,x,y,w,h,paint):
    p.box(x,y,w,h,"#d9b98f",WOOD[3]);p.rect(x+2,y+h-8,w-4,6,"#a78465")
    for yy in range(y+6,y+h-10,7):
        for xx in range(x+7+(yy%2)*7,x+w-8,15):p.rect(xx,yy,7,1,"#c5a37b")
    aw=y+h//3
    roof(p,x-7,y-17,w+14,17)
    for i in range(2):
        win_width=(w-36)//2;xx=x+6+i*(w-win_width-14)
        p.box(xx,aw+10,win_width,h-h//3-20,"#7b9c95","#b9d1bd")
        for j in range(3):
            card(p,xx+3+j*(win_width-7)//3,y+h-24-j%2*2,8,12,PAINT[(i+j)%len(PAINT)])
        p.rect(xx+win_width//2,aw+11,2,h-h//3-22,INK)
        p.rect(xx-2,y+h-9,win_width+4,2,WOOD[1])
    p.box(x+w//2-9,aw+8,20,h-h//3-10,WOOD[1],WOOD[2]);p.box(x+w//2-6,aw+10,14,h-h//3-22,"#9bbcaf")
    p.rect(x+w//2+5,y+h-17,2,2,GOLD);p.rect(x+w//2-11,y+h-3,24,3,PAPER)
    for i in range(0,w+4,8):
        c=paint if i%16==0 else "#f4deb0"
        p.rect(x-2+i,aw,8,7,c);p.rect(x-1+i,aw+7,6,2,c)
    p.rect(x+1,aw-1,w-2,1,INK)


def title_world():
    w,h=480,270
    p=Pixels((w,h),"#a8cfc5",7251)
    skyline(p,0,0,w,154,5,"#b4d9ce","#88aba6")
    p.rect(0,102,w,2,"#a5c7bc")
    for x,y in [(17,30),(188,20),(337,47),(405,16)]:
        for dx,dy,r in [(0,5,6),(10,1,9),(19,6,5)]:p.ellipse(x+dx,y+dy,r*2,r,"#eae9cb")
        p.rect(x+4,y+8,24,2,"#d7dfc4")
    # The distant landmark shares a silhouette with the final property.
    for x,y,ww,hh in [(318,69,42,84),(324,50,30,98),(330,40,18,94),(337,28,4,27)]:
        p.rect(x,y,ww,hh,"#7d9da1");p.rect(x+2,y,ww-4,3,"#b5c6b4")
    for yy in range(60,127,6):p.rect(325,yy,26,2,"#a5bfb4")
    p.rect(0,168,w,102,"#ccbc9a")
    for y in range(174,238,9):
        p.rect(0,y,w,1,"#b5ac91")
        for xx in range((y%2)*12,w,24):p.rect(xx,y+1,1,8,"#b5ac91")
    for x,y,ww,hh,c in [(-19,129,61,48,"#769b91"),(225,121,74,58,"#769b91"),(296,111,83,61,"#a791a1"),(375,115,97,63,"#779689")]:shopfront(p,x,y,ww,hh,c)
    # Corner shop and card-shaped brass sign.
    shopfront(p,42,98,174,91,"#bc7459")
    p.box(79,105,102,19,"#456c60",GOLD)
    for i in [0,1,2]:card(p,94+i*9,106+(i!=1)*2,9,13,PAINT[i])
    for i in range(3):
        p.rect(136+i*9,111,5,5,GOLD);p.rect(137+i*9,110,3,7,GOLD)
    for x,y,s in [(12,190,2),(275,182,1),(385,181,1),(463,193,2)]:tree(p,x,y,s)
    for x in [24,237,419]:
        p.rect(x,144,3,48,INK);p.rect(x-2,190,8,2,WOOD[1]);p.box(x-4,137,12,11,GOLD);p.rect(x-3,135,10,2,INK)
    crate(p,32,175,21);plant(p,211,189);plant(p,224,187)
    p.rect(0,225,w,3,PAPER);p.rect(0,228,w,3,"#929b89");p.rect(0,231,w,39,"#86968e")
    for x in range(-28,w,61):p.rect(x,250,33,2,"#cad0b6")
    for x in (51,350):
        p.box(x,231,17,4,"#84968d");p.line([(x+3,231),(x+2,234)],INK);p.line([(x+8,231),(x+7,234)],INK)
    return p.image


def save(image, name):
    image.convert("P", palette=Image.Palette.ADAPTIVE, colors=180).save(OUT / name, optimize=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for tier in range(1,8):
        atlas=Image.new("RGB",(WIDTH,HEIGHT*len(ROOMS)))
        for row,room in enumerate(ROOMS):atlas.paste(scene(room,tier),(0,row*HEIGHT))
        save(atlas,f"rooms-{tier}.png")
    save(title_world(),"title-street.png")
