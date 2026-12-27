"""Refit the supplied FitTrack-Lat.glb (the base mesh plus all 117 channels).
Run with Python 3 and numpy. Never edit the artist's source file in place.
"""
import json
from pathlib import Path
import struct
import sys
import numpy as np

source = Path(sys.argv[1])
target = Path('public/rig/FitTrack.glb')
assert source.resolve() != target.resolve()
with source.open('rb') as stream:
    magic, version, _, n, kind = struct.unpack('<4sIII4s',stream.read(20))
    assert (magic,version,kind)==(b'glTF',2,b'JSON')
    g = json.loads(stream.read(n))
    n,kind=struct.unpack('<I4s',stream.read(8))
    assert kind==b'BIN\0'
    data = bytearray(stream.read(n))

def array(index):
    a=g['accessors'][index]
    b=g['bufferViews'][a['bufferView']]
    assert 'byteStride' not in b
    kind={5126:'<f4',5123:'<u2',5121:'u1',5125:'<u4'}[a['componentType']]
    dim={'SCALAR':1,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
    return np.frombuffer(data,kind,a['count']*dim,b.get('byteOffset',0)+a.get('byteOffset',0)).reshape((-1,dim))

# All distances are in metres in the supplied rest pose. Reflect only the
# anatomical coordinates so the original asymmetric vertices survive.
def bell(t, center, width):
    return np.exp(-((t-center)/width)**2)

def ramp(t, start, end):
    u = np.clip((t-start)/(end-start), 0., 1.)
    return u*u*(3-2*u)

def palm_axes():
    distal = np.array([.2, -.19, .04])
    distal /= np.linalg.norm(distal)
    radial = np.array([.19, .2, 0.])
    radial /= np.linalg.norm(radial)
    return np.array([distal, radial, np.cross(distal,radial)])

def palms(p,n,joints,weights):
    # The original tip of the thumb was weighted to the index finger.
    # Rebind the same thumb bone at the thenar eminence, opposite the index.
    axes = palm_axes()
    bind = array(g['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
    for side, suffix in [(1,'L'),(-1,'R')]:
        hand = bones.index('hand.'+suffix)
        thumb = bones.index('thumb.'+suffix)
        local = axes * [side,1,1]
        center = np.linalg.inv(bind[hand])[:3,3]
        pivot = center + np.array([.045,.034,.010]) @ local
        bind[thumb,:3,3] = -bind[thumb,:3,:3] @ pivot
        origin = (bind[hand] @ np.r_[pivot,1])[:3]
        node = g['skins'][0]['joints'][thumb]
        g['nodes'][node]['translation']=origin.tolist()
        for ch in g['animations'][0]['channels']:
            if ch['target']=={'node':node,'path':'translation'}:
                idx=g['animations'][0]['samplers'][ch['sampler']]['output']
                array(idx)[:]=origin
        a,b,c=((p-center) @ local.T).T
        mask=(side*p[:,0]>.559)&(a>-.018)
        a,b,c=a[mask],b[mask],c[mask]
        # There is a gap in the mesh between the thumb pad and digit zero.
        # Fade the influence towards the connected palm, including the web.
        thumbPad=ramp(b+.92*c,.047,.061)*ramp(a,.040,.075)
        thumbPad=np.maximum(thumbPad,ramp(b,.039,.047)*ramp(a,.042,.072))
        # The web ends near the first knuckle. Beyond it, follow the
        # actual gap between the index and thumb rather than a plane.
        edge=ramp(a,.079,.094)
        thumbPad=thumbPad*(1-edge)+edge*ramp(c,.013,.0175)*ramp(b,.030,.037)*ramp(b+c,.052,.056)*ramp(a,.117,.113)
        d=np.clip(np.floor((.041-b)/.0205),0,3).astype(int)
        knuckle=ramp(a+.2*c,.073,.101)
        pip=ramp(a+.19*c,.121,.143)
        joints[mask]=np.column_stack([a*0+hand,hand+1+2*d,hand+2+2*d,a*0+thumb])
        weights[mask]=np.column_stack([(1-knuckle)*(1-thumbPad),knuckle*(1-pip)*(1-thumbPad),knuckle*pip*(1-thumbPad),thumbPad])
        near=np.where(mask)[0][a<.025]
        joints[near]=[hand-1,hand,0,0]
        w=ramp(a[a<.025],-.018,.025)
        weights[near]=np.column_stack([1-w,w,np.zeros((len(w),2))])
        # Fingertip taper, pads and short tendons trailing each knuckle.
        row=.031-.0205*d
        line=bell(b,row,.007)
        relief=(.0029*bell(a,.085,.010)+.0016*bell(a,.062,.027))*line*ramp(-c,.001,.011)
        relief+=(.0013*bell(a,.131,.008)-.00065*bell(a,.142,.004))*ramp(a,.108,.119)
        relief+=.0018*bell(a,.054,.018)*bell(b,.024,.017)*ramp(c,0,.019)
        relief+=.0014*bell(a,.064,.02)*bell(b,-.025,.015)*ramp(c,0,.012)
        relief-=.0016*bell(a,.065,.02)*bell(b,0,.018)*ramp(c,0,.018)
        # Resting finger pads curve slightly towards the palm.
        bend=.0021*ramp(a,.142,.181)
        distal=.004*ramp(a,.071,.094)-.009*thumbPad
        p[mask]+=n[mask]*relief[:,None]+np.column_stack([distal, .003*thumbPad,bend])@local

def sculpt(p,n,cloth,joints,weights):
    x,y,z=p.T.copy()
    a=np.abs(x)
    sign=np.sign(x)
    def lobe(u,v,w,rx,ry,rz):
        return bell(a,u,rx)*bell(y,v,ry)*bell(z,w,rz)
    if cloth:
        # Bring the hems down and round them over the thigh. Follow the two
        # leg centres separately, so seated poses retain the opening.
        hem=ramp(y,.884,.761)
        p[:,0]*=1.026
        p[:,2]*=1.047
        p[:,0]+=sign*hem*(a-.112)*.033*ramp(a,0,.056)
        p[:,2]+=hem*z*.028
        # Weld the shorts at the inseam. A hard left/right assignment opens
        # a crack when the legs separate or one knee rises, even at x = 0.
        left,right=bones.index('thigh.L'),bones.index('thigh.R')
        legs=np.sum(weights*((joints==left)|(joints==right)),axis=1)
        crotch=(a<.071)&(legs>.005)&(y>.79)
        crossfade=.5*ramp(y,.790,.854)*(1-ramp(a,0,.069))
        ratio=np.where(x>=0,1-crossfade,crossfade)
        joints[crotch]=[left,right,bones.index('pelvis'),0]
        weights[crotch]=np.column_stack([ratio*legs,(1-ratio)*legs,1-legs,0*legs])[crotch]
        p[:,2]-=.017*lobe(.0,.842,.126,.036,.06,.03)
        p[:,1]+=(.005*bell(a,.166,.061)-.009)*hem
        relief=.0026*bell(y,1.026,.006)-.0015*bell(y,1.017,.005)
        relief+=.002*bell(y,1.06,.005)+.0022*bell(y,.771,.006)
        relief-=.00095*bell(y,.781,.003)
        fold=bell(y,.891,.060)*bell(a,.147,.052)
        relief+=.0021*np.sin(152*y+66*a+1.9*np.sin(26*z))*fold
        relief-=.0025*lobe(.065,.91,.114,.042,.065,.048)
        relief-=.0014*bell(a,.01,.005)*bell(y,.929,.105)*ramp(z,.069,.121)
        p+=n*relief[:,None]
        return
    # Skull, chin and the two neck tendons. Keep the face unmarked.
    p[:,0]*=1-.034*bell(y,1.138,.11)*bell(a,0,.21)-.085*bell(y,1.655,.043)
    p[:,1]-=.011*ramp(y,1.56,1.836)
    p[:,2]+=.006*bell(y,1.651,.038)*bell(z,.079,.043)
    relief=.0045*lobe(.038+.27*(y-1.552),1.567,.047,.012,.058,.038)
    relief+=.0034*lobe(.082,1.521,-.026,.055,.049,.058)
    # Shoulder caps and the hollow under the clavicle.
    relief+=.019*lobe(.263,1.448,.002,.085,.085,.109)
    relief+=.0034*lobe(.261,1.435,.059,.062,.065,.026)
    relief-=.0037*lobe(.279,1.392,.065,.047,.014,.031)
    relief+=.007*lobe(.225,1.452,.066,.055,.052,.034)
    relief-=.0046*bell(a,.18+.61*(1.473-y),.014)*bell(y,1.446,.059)*bell(z,.087,.022)
    relief+=.0031*bell(y,1.495+.115*a,.011)*bell(a,.123,.079)*bell(z,.093,.034)
    # Pectoral fan, sternum, curved infrapectoral crease.
    relief+=.017*lobe(.094,1.392,.13,.098,.069,.070)
    relief+=.0056*lobe(.133,1.362,.128,.042,.032,.043)
    relief+=.004*lobe(.063,1.359,.138,.047,.042,.048)
    # The lower border rises toward the axilla and again at the sternum.
    p[:,1]+=(.011*bell(a,0,.046)+.014*bell(a,.184,.042)-.006*bell(a,.094,.059))*bell(y,1.334,.046)*ramp(z,.054,.112)
    relief+=.0047*lobe(.123,1.451,.115,.086,.034,.040)
    relief-=.0071*lobe(0,1.41,.106,.012,.088,.065)
    relief-=.0038*bell(y,1.321+1.87*(a-.081)**2,.012)*bell(a,.097,.087)*bell(z,.104,.052)
    # Segmented rectus, navel and oblique/serratus overlap.
    for level in [1.294,1.228,1.162,1.094]:
        relief+=.0072*lobe(.043,level-.12*a,.108,.036,.030,.05)
    for level in [1.263,1.196,1.135]:
        relief-=.0023*lobe(.035,level-.114*a,.109,.048,.009,.047)
    relief-=.0047*lobe(0,1.219,.109,.009,.141,.056)
    # Slight fan and stagger of the tendinous intersections. Taper below
    # the umbilicus and blend the external oblique up into the serratus.
    rectus=bell(y,1.225,.106)*bell(a,.044,.06)*ramp(z,.043,.09)
    p[:,1]+=rectus*((a-.041)*.243+.0032*np.tanh(x/.012)*np.cos(y*47))
    p[:,0]+=rectus*x*(.073+1.22*(y-1.23))
    p[:,2]+=.0064*lobe(.094,1.204,.093,.044,.098,.043)
    relief-=.0089*lobe(0,1.123,.105,.009,.009,.052)
    relief+=.0031*lobe(.036,1.12,.108,.034,.012,.035)
    relief+=.006*lobe(.112,1.161,.071,.046,.093,.046)
    relief+=.0037*lobe(.148,1.25,.081,.039,.092,.039)
    relief-=.0038*lobe(.111,1.204+.47*(a-.108),.08,.035,.012,.049)
    for level in [1.181,1.217,1.253]:
        relief+=.0032*bell(y,level+.76*(a-.095),.014)*bell(a,.125,.039)*bell(z,.072,.059)
    relief-=.0034*lobe(.081,1.206,.097,.009,.095,.033)
    relief+=.0038*bell(y,1.091+.72*(a-.067),.013)*bell(a,.098,.046)*bell(z,.08,.044)
    # Lower lat, teres, spinal groove and paired trapezius planes.
    relief+=.010*lobe(.145,1.312,-.085,.078,.080,.071)
    relief+=.006*lobe(.063,1.441,-.097,.060,.076,.064)
    relief+=.006*lobe(.153,1.395,-.093,.052,.028,.045)
    relief-=.005*bell(y,1.287+.56*a,.012)*bell(a,.145,.081)*bell(z,-.088,.048)
    relief-=.0056*lobe(0,1.351,-.117,.014,.19,.064)
    relief+=.004*lobe(.034,1.198,-.096,.019,.113,.047)
    # Along and across each arm in bind coordinates, from deltoid to elbow.
    h=.677*(a-.21)-.736*(y-1.46)
    r=.736*(a-.21)+.677*(y-1.46)
    arm=ramp(a,.184,.254)
    def bundle(u,v,w,rx,ry,rz):
        return arm*bell(h,u,rx)*bell(r,v,ry)*bell(z,w,rz)
    relief+=bundle(.204,-.008,.056,.087,.043,.05)*.013
    relief+=bundle(.207,.035,.033,.065,.029,.022)*.0035
    relief-=bundle(.297,.005,.046,.022,.045,.021)*.0032
    relief+=bundle(.176,.014,-.049,.079,.050,.05)*.009
    relief+=bundle(.266,.047,.017,.059,.025,.032)*.005
    relief-=bundle(.16,.045,.049,.016,.045,.038)*.003
    relief-=bundle(.215,.064,.012,.071,.031,.011)*.0038
    relief+=bundle(.337,.015,-.036,.034,.039,.02)*.003
    relief+=bundle(.43,.03,.026,.068,.034,.042)*.0073
    relief+=bundle(.473,-.018,.059,.082,.027,.029)*.0059
    relief-=bundle(.478,.011,.057,.081,.009,.029)*.0038
    relief+=bundle(.468,.009,-.026,.082,.036,.034)*.004
    relief-=bundle(.564,-.004,.024,.062,.086,.092)*.0018
    # Repartition the shoulder skin between clavicle and humerus. The
    # deltoid origin follows the clavicle, its insertion follows the arm.
    for side,suffix in [(1,'L'),(-1,'R')]:
        clav=bones.index('clavicle.'+suffix)
        upper=bones.index('upper_arm.'+suffix)
        c=(joints==clav)
        u=(joints==upper)
        pair=np.sum(weights*(c|u),axis=1)
        mask=(pair>.996)&(a>.17)&(h<.227)&(y>1.25)
        # Keep the lower lat attached to the rib cage. The arm and the
        # trailing edge of the scapula are only millimetres apart here.
        original=np.sum(weights*u,axis=1)
        mix=ramp(h+.35*r,-.025,.129+.036*ramp(r,.02,.08))*ramp(a,.186,.279)
        mix=np.maximum(mix,ramp(h,.115,.203)*ramp(a,.228,.297))
        keep=ramp(pair,.996,.999)*ramp(y,1.25,1.31)*ramp(a,.17,.205)
        mix=original*(1-keep)+keep*mix
        joints[mask]=[clav,upper,0,0]
        weights[mask]=np.column_stack([1-mix[mask],mix[mask],np.zeros((mask.sum(),2))])
    # Quadriceps, patella, hamstrings and gastrocnemius heads.
    taper=ramp(y,.786,.72)
    thigh=.115-.052*(y-.68)
    relief+=taper*(.010*lobe(thigh,.659,.097,.043,.127,.057)
        +.011*lobe(.178,.653,.044,.055,.12,.076)
        +.007*lobe(.071,.552,.062,.034,.059,.051)
        -.0043*lobe(thigh+.041,.628,.097,.010,.115,.047)
        -.0036*lobe(thigh-.036,.609,.074,.011,.116,.054)
        +.005*lobe(.101,.641,-.082,.037,.117,.044)
        +.0058*lobe(.167,.672,-.075,.032,.122,.055)
        -.0032*lobe(.135,.618,-.091,.013,.104,.05))
    relief-=.0035*lobe(.13,.489,.077,.037,.028,.023)
    relief+=.0045*lobe(.132,.431,.042,.016,.097,.019)
    relief+=.0043*lobe(.16,.327,.033,.025,.091,.029)
    relief+=.008*lobe(.107,.346,-.062,.041,.081,.073)
    relief+=.006*lobe(.174,.357,-.06,.042,.069,.057)
    relief-=.0036*lobe(.149,.292,-.084,.011,.072,.034)
    relief-=.0024*lobe(.136,.164,-.032,.079,.043,.068)
    # Foot arch and toe tendons.
    relief+=.0019*bell(y,.049,.022)*bell(z,.113,.056)*np.cos(246*(a-.125))
    relief-=.004*lobe(.109,.019,.047,.026,.021,.053)
    palms(p,n,joints,weights)
    p+=n*relief[:,None]

def transitions(p,triangles,seam,joints,weights):
    # Smooth weights across welded material seams without blending between
    # distinct facing surfaces (in particular the armpit and upper arm).
    x,y,z=p.T
    domain=ramp(abs(x),.119,.20)*ramp(abs(x),.38,.302)*ramp(y,1.181,1.255)*ramp(y,1.59,1.5)
    arm=(domain>0)
    indices=np.unique(seam[arm])
    row=np.full(seam.max()+1,-1,dtype=int)
    row[indices]=np.arange(len(indices))
    links=row[seam[triangles]]
    links=links[(links>=0).all(axis=1)]
    a=links.ravel()
    b=np.roll(links,1,axis=1).ravel()
    rows=row[seam[arm]]
    col=np.repeat(rows,4)
    field=np.zeros((len(indices),len(bones)))
    np.add.at(field,(col,joints[arm].ravel()),weights[arm].ravel())
    field/=field.sum(1,keepdims=True)
    count=np.bincount(a,minlength=len(indices)).clip(min=1)
    for _ in range(7):
        adjacent=np.zeros_like(field)
        np.add.at(adjacent,a,field[b])
        field=.4*field+.6*adjacent/count[:,None]
    blend=field[rows]*domain[arm,None]
    np.add.at(blend,(np.repeat(np.arange(len(rows)),4),joints[arm].ravel()),(weights[arm]*(1-domain[arm,None])).ravel())
    best=np.argsort(-blend,axis=1)[:,:4]
    w=np.take_along_axis(blend,best,axis=1)
    joints[arm]=best
    weights[arm]=w/w.sum(1,keepdims=True)

def cavity(p,n,triangles,seam):
    # Diffusion on the welded surface estimates local cavity shadows. Fine
    # details stay attached to the mesh without an extra sampler on iPhone.
    idx,first=np.unique(seam,return_index=True)
    q=p[first]
    tris=seam[triangles]
    i=tris.ravel()
    j=np.roll(tris,1,axis=1).ravel()
    area=np.bincount(i,minlength=len(q)).clip(min=1)
    smooth=q.copy()
    tone=np.zeros(len(q))
    for k in range(13):
        neighbor=np.column_stack([np.bincount(i,weights=c[j],minlength=len(q)) for c in smooth.T])
        smooth=.46*smooth+.54*neighbor/area[:,None]
        if k in [2,12]:
            offset=np.sum((smooth-q)*n[first],axis=1)
            tone+=np.clip(offset*(124 if k==2 else 61),-.05,.42)
    return np.clip(1.-np.maximum(0,tone+.013),.36,1.)[seam]


assert len(g['skins'][0]['joints'])==38 and g['animations'][0]['name']=='LatPulldown'
# The example's blue and orange are baked into the source materials.
# Restore the neutral A pose palette by original material name.
with source.with_name('FitTrack-Base.glb').open('rb') as f:
    f.seek(12)
    size,_=struct.unpack('<I4s',f.read(8))
    original={m['name']:m for m in json.loads(f.read(size))['materials']}
g['materials']=[original.get(m['name'],m) for m in g['materials']]
ambient=bytearray()
bones=[g['nodes'][j]['name'] for j in g['skins'][0]['joints']]
for mesh in g['meshes'][:2]:
    accs=[p['attributes'] for p in mesh['primitives']]
    positions=[array(a['POSITION']) for a in accs]
    normals=[array(a['NORMAL']) for a in accs]
    p=np.vstack(positions).astype('float64')
    n=np.vstack(normals).astype('float64')
    _,seam=np.unique(np.round(p,6),axis=0,return_inverse=True)
    seam=seam.reshape(-1)
    def shared(field):
        avg=np.zeros_like(field)
        np.add.at(avg,seam,field)
        return avg[seam]/np.maximum(1e-12,np.linalg.norm(avg[seam],axis=1)[:,None])
    joints=np.vstack([array(a['JOINTS_0']) for a in accs])
    skin=np.vstack([array(a['WEIGHTS_0']) for a in accs])
    sculpt(p,shared(n),mesh['name']=='cloth',joints,skin)
    faces=[]
    recalculated=np.zeros_like(p)
    offset=0
    for prim,attr,pos in zip(mesh['primitives'],accs,positions):
        triangles=array(prim['indices']).astype('int64').reshape((-1,3))+offset
        faces.append(triangles)
        v=p[triangles]
        cross=np.cross(v[:,1]-v[:,0],v[:,2]-v[:,0])
        for k in range(3):
            np.add.at(recalculated,triangles[:,k],cross)
        pos[:]=p[offset:offset+len(pos)]
        meta=g['accessors'][attr['POSITION']]
        meta['min']=pos.min(axis=0).tolist()
        meta['max']=pos.max(axis=0).tolist()
        offset+=len(pos)
    n=shared(.16*n+.84*shared(recalculated))
    if mesh["name"]=="skin":transitions(p,np.vstack(faces),seam,joints,skin)
    ao=cavity(p,n,np.vstack(faces),seam)
    offset=0
    for normal,attr in zip(normals,accs):
        sl=slice(offset,offset+len(normal))
        normal[:]=n[sl]
        array(attr['JOINTS_0'])[:]=joints[sl]
        array(attr['WEIGHTS_0'])[:]=skin[sl]
        rgba=np.full((len(normal),4),255,dtype=np.uint8)
        rgba[:,:3]=np.rint(255*ao[sl,None]).astype(np.uint8)

        view={'buffer':0,'byteOffset':len(data)+len(ambient),'byteLength':rgba.nbytes,'target':34962}
        g['bufferViews'].append(view)
        ambient.extend(rgba.tobytes())
        attr['COLOR_0']=len(g['accessors'])
        g['accessors'].append(dict(componentType=5121,type='VEC4',count=len(normal),
             bufferView=len(g['bufferViews'])-1,normalized=True))
        offset+=len(normal)

# Blender's first sample is frame 1, at t=1/24 s. Rebase all samplers
# together (including the cable) to avoid a duplicated hold on every loop.
sampler_inputs={s['input'] for s in g['animations'][0]['samplers']}
t0=min(float(array(i)[0,0]) for i in sampler_inputs)
for i in sampler_inputs:
    t=array(i)
    t-=t0
    g['accessors'][i].update(min=[float(t.min())],max=[float(t.max())])

# Losslessly retain the original rest axes, bone hierarchy, labels and machine
# tracks. Quantize weights (largest influence absorbs rounding, sum = 65535).
binary=bytearray()
weight_ids={prim['attributes']['WEIGHTS_0'] for mesh in g['meshes'][:2] for prim in mesh['primitives']}
weights={}
for i in weight_ids:
    w=array(i)
    q=np.rint(w*65535).astype('int64')
    q[np.arange(len(q)),np.argmax(w,axis=1)]+=65535-q.sum(axis=1)
    assert np.min(q)>=0 and np.max(q)<=65535
    a=g['accessors'][i]
    weights[a['bufferView']]=q.astype('<u2').tobytes()
    a.update(componentType=5123,normalized=True)
data=data+ambient
for i,view in enumerate(g['bufferViews']):
    o=view.get('byteOffset',0)
    block=weights.get(i,data[o:o+view['byteLength']])
    view.update(byteOffset=len(binary),byteLength=len(block))
    binary.extend(block)
    binary.extend(bytes(-len(binary)%4))
g['buffers'][0]['byteLength']=len(binary)
meta=json.dumps(g,separators=(',',':')).encode()
meta+=b' '*(-len(meta)%4)
target.parent.mkdir(exist_ok=True,parents=True)
target.write_bytes(struct.pack('<4sIII4s',magic,2,len(meta)+len(binary)+28,len(meta),b'JSON')+meta+
                   struct.pack('<I4s',len(binary),kind)+binary)
print(target,target.stat().st_size)
