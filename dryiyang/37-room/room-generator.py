# Generates the isometric room SVG that is inlined in index.html (python3 room-generator.py > writes room.svg).
import math
S=34; C=math.cos(math.radians(30))*S; N=math.sin(math.radians(30))*S
OX,OY=420,150
def P(x,y,z): return (OX+(x-y)*C, OY+(x+y)*N - z*S)
def poly(pts,fill,extra=''):
    return '<polygon points="%s" fill="%s"%s/>'%(' '.join('%.1f,%.1f'%P(*p) for p in pts),fill,extra)
def box(x,y,z,w,d,h,top,left,right,stroke=True):
    st=' stroke="#3b2f4a" stroke-width="1.2" stroke-linejoin="round"' if stroke else ''
    t=poly([(x,y,z+h),(x+w,y,z+h),(x+w,y+d,z+h),(x,y+d,z+h)],top,st)
    r=poly([(x+w,y,z),(x+w,y+d,z),(x+w,y+d,z+h),(x+w,y,z+h)],right,st)  # faces +x
    l=poly([(x,y+d,z),(x+w,y+d,z),(x+w,y+d,z+h),(x,y+d,z+h)],left,st)   # faces +y
    return t+r+l
def cyl(x,y,z,r,h,top,side):
    cx,cy=P(x,y,z+h); bx,by=P(x,y,z); rx=r*C*1.15; ry=r*N*1.15
    return ('<path d="M%.1f %.1f L%.1f %.1f A%.1f %.1f 0 0 0 %.1f %.1f L%.1f %.1f A%.1f %.1f 0 0 1 %.1f %.1f Z" fill="%s" stroke="#3b2f4a" stroke-width="1.2"/>'%(cx-rx,cy,bx-rx,by,rx,ry,bx+rx,by,cx+rx,cy,rx,ry,cx-rx,cy,side)
            +'<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" stroke="#3b2f4a" stroke-width="1.2"/>'%(cx,cy,rx,ry,top))
out=[]
# room shell
out.append(poly([(0,0,0),(10,0,0),(10,10,0),(0,10,0)],'#e9d8c4'))
for i in range(1,10):  # floor boards
    a=P(i,0,0);b=P(i,10,0);out.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#dcc6ae" stroke-width="1"/>'%(a+b))
out.append(poly([(0,0,0),(0,10,0),(0,10,6.5),(0,0,6.5)],'#f6efe6'))   # left wall (x=0)
out.append(poly([(0,0,0),(10,0,0),(10,0,6.5),(0,0,6.5)],'#efe4f1'))   # back wall (y=0)
out.append(poly([(0,0,0),(0,10,0),(0,10,.35),(0,0,.35)],'#d7c6b6'))
out.append(poly([(0,0,0),(10,0,0),(10,0,.35),(0,0,.35)],'#d8c8db'))
# rug
out.append(poly([(2.4,2.6,0.01),(6.8,2.6,0.01),(6.8,6.8,0.01),(2.4,6.8,0.01)],'#c9a9d6'))
out.append(poly([(2.8,3.0,0.02),(6.4,3.0,0.02),(6.4,6.4,0.02),(2.8,6.4,0.02)],'#dcc4e6'))
groups={}
def g(name,s): groups.setdefault(name,[]).append(s)
# window on back wall (y=0): x 5.2..8.6, z 2.6..5.6
g('window', poly([(6.3,0.02,2.6),(9.4,0.02,2.6),(9.4,0.02,5.6),(6.3,0.02,5.6)],'#9fd4ec',' stroke="#3b2f4a" stroke-width="2"'))
g('window', poly([(7.8,0.03,2.6),(7.9,0.03,2.6),(7.9,0.03,5.6),(7.8,0.03,5.6)],'#ffffff'))
g('window', poly([(6.3,0.03,4.05),(9.4,0.03,4.05),(9.4,0.03,4.15),(6.3,0.03,4.15)],'#ffffff'))
g('window', poly([(6.7,0.025,3.0),(7.5,0.025,3.0),(7.5,0.025,3.6),(6.7,0.025,3.6)],'#ffe9a8'))
# diplomas on back wall
for i,(x0) in enumerate([3.0,4.05,5.1]):
    g('diplomas', poly([(x0,0.02,3.6),(x0+0.9,0.02,3.6),(x0+0.9,0.02,4.9),(x0,0.02,4.9)],'#b48a46',' stroke="#3b2f4a" stroke-width="1.2"'))
    g('diplomas', poly([(x0+.12,0.03,3.72),(x0+.78,0.03,3.72),(x0+.78,0.03,4.78),(x0+.12,0.03,4.78)],'#fffaf0'))
# door on left wall (x=0): y 6.6..8.8, z 0..4.8
g('door', poly([(0.02,6.6,0),(0.02,8.8,0),(0.02,8.8,4.8),(0.02,6.6,4.8)],'#a46a4a',' stroke="#3b2f4a" stroke-width="1.5"'))
g('door', poly([(0.03,6.85,0.3),(0.03,8.55,0.3),(0.03,8.55,2.2),(0.03,6.85,2.2)],'#b77b59'))
g('door', poly([(0.03,6.85,2.6),(0.03,8.55,2.6),(0.03,8.55,4.5),(0.03,6.85,4.5)],'#b77b59'))
dx,dy=P(0.04,8.35,2.4); g('door','<circle cx="%.1f" cy="%.1f" r="4" fill="#f2c46d" stroke="#3b2f4a"/>'%(dx,dy))
# whiteboard on left wall (x=0): y 1.2..4.6 z 2.6..5
g('board', poly([(0.02,1.2,2.4),(0.02,4.8,2.4),(0.02,4.8,5.2),(0.02,1.2,5.2)],'#ffffff',' stroke="#3b2f4a" stroke-width="2"'))
for k,(y0,z0,y1,z1,c) in enumerate([(1.6,4.6,3.6,4.6,'#2f6f8f'),(1.6,4.1,4.2,4.1,'#c2665a'),(1.6,3.6,3.0,3.6,'#2f6f8f'),(1.6,3.1,3.9,3.1,'#7a5ea8')]):
    a=P(0.03,y0,z0);b=P(0.03,y1,z1);g('board','<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="3" stroke-linecap="round"/>'%(a+b+(c,)))
# bookshelf: open front
g('shelf', box(0.3,0.05,0,0.08,1.0,5.0,'#a8714c','#8f5e3e','#9c6744'))
g('shelf', box(0.38,0.05,0,2.24,0.12,5.0,'#9c6744','#8f5e3e','#8f5e3e'))
widths=[.3,.25,.35,.28,.3,.26]
cols=['#e05d5d','#2f6f8f','#f2c46d','#7a5ea8','#5b9a6f','#e98e5c']
for lvl,zz in enumerate([0.0,1.25,2.5,3.75]):
    g('shelf', box(0.38,0.05,zz,2.24,1.0,0.1,'#c58d63','#a8714c','#b97f58'))
    if lvl<3:
        xx=0.5
        for j in range(6):
            w=widths[(j+lvl)%6]; c=cols[(j+lvl*2)%6]; hh=0.95-((j+lvl)%3)*0.12
            g('shelf', box(xx,0.25,zz+0.1,w-0.05,0.7,hh,c,c,c,True)); xx+=w
g('shelf', box(0.38,0.05,4.9,2.24,1.0,0.1,'#c58d63','#a8714c','#b97f58'))
g('shelf', box(2.62,0.05,0,0.08,1.0,5.0,'#c58d63','#a8714c','#b97f58'))
# desk + laptop at right: x 8..9.8 y 1..4
g('desk', box(7.9,1.0,0,1.9,3.0,2.0,'#d9a77c','#b9845c','#c79069'))
g('desk', box(8.3,1.7,2.0,1.0,1.4,0.08,'#4a4f63','#3a3e50','#3a3e50'))
g('desk', poly([(8.3,1.7,2.08),(8.3,3.1,2.08),(8.3,3.1,3.0),(8.3,1.7,3.0)],'#2f3445',' stroke="#3b2f4a" stroke-width="1.2"'))
g('desk', poly([(8.32,1.8,2.2),(8.32,3.0,2.2),(8.32,3.0,2.9),(8.32,1.8,2.9)],'#8fd3e8'))
g('desk', box(8.6,4.3,0,1.0,1.0,1.2,'#7a5ea8','#634a8c','#6e549b'))
# couch along left side: x .4..2 y 3.4..7
g('couch', box(0.3,3.3,0,1.7,3.6,1.0,'#5d8fb3','#46799e','#4f84a8'))
g('couch', box(0.3,3.3,1.0,0.6,3.6,1.4,'#6a9cc0','#4f84a8','#5a8fb3'))
g('couch', box(0.3,3.3,1.0,1.7,0.5,0.7,'#6a9cc0','#4f84a8','#5a8fb3'))
g('couch', box(0.3,6.4,1.0,1.7,0.5,0.7,'#6a9cc0','#4f84a8','#5a8fb3'))
g('couch', box(0.95,4.3,1.0,0.5,0.8,0.6,'#f2c46d','#d9a84e','#e5b65c'))
# armchair facing couch: x 6.2..7.6 y 5.6..7
g('chair', box(7.0,6.4,0,1.5,1.5,0.9,'#e98e5c','#cf7447','#dc8151'))
g('chair', box(8.0,6.4,0.9,0.5,1.5,1.3,'#ef9b6b','#cf7447','#dc8151'))
g('chair', box(7.0,6.4,0.9,1.5,0.4,0.6,'#ef9b6b','#cf7447','#dc8151'))
g('chair', box(7.0,7.5,0.9,1.5,0.4,0.6,'#ef9b6b','#cf7447','#dc8151'))
# clipboard on chair arm-ish: side table with clipboard between: x 3.4..4.4 y 7.6..8.6
g('clip', box(3.4,8.0,0,1.0,1.0,1.4,'#d9a77c','#b9845c','#c79069'))
g('clip', box(3.55,8.15,1.4,0.7,0.6,0.05,'#fffaf0','#e8e0d0','#e8e0d0'))
g('clip', box(3.75,8.2,1.45,0.3,0.12,0.06,'#8a8f96','#6f747b','#6f747b',False))
# group circle: stools around a low table
items=[(4.5,4.6,1.0,0.7,'#f6efe6','#d8c8b8')]
for ang in range(0,360,60):
    a=math.radians(ang+30); items.append((4.5+1.75*math.cos(a),4.6+1.75*math.sin(a),0.4,0.6,'#5b9a6f','#467d58'))
for it in sorted(items,key=lambda t:t[0]+t[1]):
    g('groups', cyl(it[0],it[1],0,it[2],it[3],it[4],it[5]))
# plant in corner near window: x 9..9.8 y .3..1
g('plant', box(9.0,0.2,0,0.8,0.8,1.0,'#c2665a','#a2503f','#b25a49'))
px,py=P(9.4,0.6,1.0)
for k,(ddx,ddy,r) in enumerate([(-14,-30,20),(12,-40,22),(0,-62,20),(-20,-55,16),(18,-70,15)]):
    g('plant','<circle cx="%.1f" cy="%.1f" r="%d" fill="%s" stroke="#3b2f4a" stroke-width="1.2"/>'%(px+ddx,py+ddy,r,['#5b9a6f','#6aab7c','#4f8a61','#7bb98b','#5b9a6f'][k]))
# clock on back wall
cx,cy=P(4.5,0.02,5.8); g('clock','<circle cx="%.1f" cy="%.1f" r="16" fill="#fff" stroke="#3b2f4a" stroke-width="2"/><line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#3b2f4a" stroke-width="2"/><line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#3b2f4a" stroke-width="2"/>'%(cx,cy,cx,cy,cx,cy-10,cx,cy,cx+7,cy+3))
order=['window','diplomas','clock','board','door','shelf','plant','desk','couch','groups','chair','clip']
labels={'window':('contact','Window: get in touch'),'diplomas':('about','Diplomas: about Dr. Yang'),'board':('teach','Whiteboard: supervision, workshops and talks'),'door':('contact','Door: contact and booking'),'shelf':('read','Bookshelf: the book and the blog'),'plant':('approach','Plant: approach'),'desk':('telehealth','Laptop: telehealth'),'couch':('therapy','Couch: psychotherapy'),'groups':('groups','Circle of stools: groups'),'chair':('therapy','Armchair: psychotherapy'),'clip':('evaluation','Clipboard: evaluation')}
svg=['<svg class="room" viewBox="40 -100 760 620" role="group" aria-labelledby="room-title"><title id="room-title">An illustrated therapy room. Each object opens a section.</title>']
svg+=out
for k in order:
    if k=='clock': svg.append('<g aria-hidden="true">'+''.join(groups[k])+'</g>'); continue
    sec,lab=labels[k]
    svg.append('<a href="#%s" class="obj" data-obj="%s" data-sec="%s" aria-label="%s"><g>%s</g></a>'%(sec,k,sec,lab,''.join(groups[k])))
svg.append('</svg>')
open('room.svg','w').write('\n'.join(svg))
print(len('\n'.join(svg)))
