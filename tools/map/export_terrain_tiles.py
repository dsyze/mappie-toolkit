"""Export existing Albers DEM + unlit map palette as local 3D Tiles 1.1.

No satellite texture or baked hillshade. Coordinates: source CRS -> WGS84
-> ECEF, glTF Y-up compensation; each tile keeps a double precision origin.
"""
import argparse
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from pyproj import Transformer
from scipy.ndimage import map_coordinates
from compose_basemap import hypso_color, water_mask, SEA_DEEP, SEA_SHALLOW


def glb(path, positions, normals, uv, indices, texture, detail=None):
    chunks, views, accessors = [], [], []
    def add(data):
        offset = sum(map(len, chunks))
        raw = data if isinstance(data, bytes) else data.tobytes()
        views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(raw)})
        chunks.append(raw + b'\0' * (-len(raw) % 4))
        return len(views)-1
    for arr, kind, typ in [(positions,5126,'VEC3'),(normals,5126,'VEC3'),
                            (uv,5126,'VEC2'),(indices,5125,'SCALAR')]:
        acc={'bufferView':add(arr), 'componentType':kind, 'count':len(arr), 'type':typ}
        if typ=='VEC3':
            acc.update(min=arr.min(axis=0).tolist(), max=arr.max(axis=0).tolist())
        accessors.append(acc)
    png=io.BytesIO(); texture.save(png,format='PNG')
    pic=add(png.getvalue())
    images=[{'bufferView':pic,'mimeType':'image/png'}]
    if detail:
        for im in detail:
            data=io.BytesIO(); im.save(data,format='PNG')
            images.append({'bufferView':add(data.getvalue()),'mimeType':'image/png'})
    blob=b''.join(chunks)
    doc={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],
         'nodes':[{'mesh':0}], 'buffers':[{'byteLength':len(blob)}],
         'bufferViews':views,'accessors':accessors,
         'images':images,
         'samplers':[{'wrapS':33071,'wrapT':33071,'minFilter':9987,'magFilter':9729}],
         'textures':[{'source':i,'sampler':0} for i in range(len(images))],
         'materials':[{'doubleSided':False,'pbrMetallicRoughness':{
             'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':.95}}],
         'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},
                                   'indices':3,'material':0}]}]}
    if detail:
        doc['materials'][0]['normalTexture']={'index':1,'scale':1.0}
        doc['materials'][0]['pbrMetallicRoughness']['metallicRoughnessTexture']={'index':2}
        doc['materials'][0]['pbrMetallicRoughness']['roughnessFactor']=1.0
    js=json.dumps(doc,separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
    path.write_bytes(struct.pack('<III',0x46546c67,2,28+len(js)+len(blob))+
                     struct.pack('<II',len(js),0x4e4f534a)+js+
                     struct.pack('<II',len(blob),0x004e4942)+blob)


def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--source',type=Path,required=True)
    ap.add_argument('--out',type=Path,required=True)
    ap.add_argument('--detail',action='store_true',help='Full-resolution DEM normal detail and subtle achromatic surface grain')
    ap.add_argument('--overview-tiles',type=Path,help='Existing clean overview tileset; replace with detailed tiles only near camera')
    ap.add_argument('--mesh-step',type=int,default=8,choices=[2,4,8],help='DEM pixel stride outside the full-resolution Jingzhang tile')
    args=ap.parse_args()
    args.out.mkdir(parents=True,exist_ok=True)
    meta=json.loads((args.source/'basemap.meta.json').read_text())
    elev=np.load(args.source/'elevation.npy',mmap_mode='r')
    h,w=elev.shape
    # Keep the original palette, coast/lake masks and nearshore treatment,
    # but deliberately exclude Blender/numpy shade multiplication.
    texmeta={**meta,'width':w//2,'height':h//2,
             'transform':[meta['transform'][0]*2,0,meta['transform'][2],
                          0,meta['transform'][4]*2,meta['transform'][5]]}
    water=water_mask(texmeta)
    color=hypso_color(np.maximum(elev[::2,::2],0))
    near=np.asarray(Image.fromarray((~water*255).astype('uint8')).filter(
        ImageFilter.GaussianBlur(max(w/600,4))),dtype=np.float32)/255
    near=np.clip(near*2.5,0,1)[...,None]
    sea=SEA_DEEP*(1-near)+SEA_SHALLOW*near
    color[water]=sea[water]
    albedo=Image.fromarray(np.clip(color,0,255).astype('uint8'))
    albedo.save(args.out/'albedo.png'); del color,sea,near
    togeo=Transformer.from_crs(meta['crs'],'EPSG:4326',always_xy=True)
    toecef=Transformer.from_crs('EPSG:4979','EPSG:4978',always_xy=True)
    tosource=Transformer.from_crs('EPSG:4326',meta['crs'],always_xy=True)
    jx,jy=tosource.transform(115.5,40.4)
    jc=(jx-meta['transform'][2])/meta['transform'][0]-.5
    jr=(jy-meta['transform'][5])/meta['transform'][4]-.5
    children=[]; total=0; allmin=np.full(3,np.inf); allmax=-allmin
    for r0 in range(0,h-1,2048):
        for c0 in range(0,w-1,2048):
            r1=min(r0+2048,h-1); c1=min(c0+2048,w-1)
            local_detail=c0-128<=jc<=c1+128 and r0-128<=jr<=r1+128
            step=(1 if args.detail else 2) if local_detail else args.mesh_step
            rs=np.unique(np.r_[np.arange(r0,r1,step),r1])
            cs=np.unique(np.r_[np.arange(c0,c1,step),c1])
            cc,rr=np.meshgrid(cs,rs)
            x=meta['transform'][2]+(cc+.5)*meta['transform'][0]
            y=meta['transform'][5]+(rr+.5)*meta['transform'][4]
            lon,lat=togeo.transform(x,y)
            z=np.maximum(elev[np.ix_(rs,cs)],0).astype('float64')
            xyz=np.stack(toecef.transform(lon,lat,z),axis=-1)
            # Row heads south, column heads east: east x south points inward.
            dr,dc=np.gradient(xyz,axis=(0,1)); normal=np.cross(dr,dc)
            normal/=np.linalg.norm(normal,axis=-1,keepdims=True)
            assert np.all(np.sum(normal*xyz,axis=-1)>0), 'Inverted terrain normals'
            flat=xyz.reshape(-1,3); center=(flat.min(0)+flat.max(0))/2
            local=flat-center; low=local.min(0); high=local.max(0)
            allmin=np.minimum(allmin,flat.min(0)); allmax=np.maximum(allmax,flat.max(0))
            # inverse of mandated glTF Y-up -> 3D Tiles Z-up transform
            pos=local[:,[0,2,1]]*[1,1,-1]
            normals=normal.reshape(-1,3)[:,[0,2,1]]*[1,1,-1]
            uv=np.stack(((cc-c0)/(c1-c0),(rr-r0)/(r1-r0)),axis=-1).reshape(-1,2)
            nr,nc=cc.shape; grid=np.arange(nr*nc).reshape(nr,nc)
            a=grid[:-1,:-1].ravel(); b=a+1; d=a+nc; e=d+1
            faces=np.stack([a,d,b,b,d,e],axis=1).reshape(-1).astype('<u4')
            if args.detail:
                # Close cracks between independently quantized tile origins and
                # coarse/fine tile borders. Skirts are below the actual surface.
                edge=np.r_[grid[0,:],grid[1:,-1],grid[-1,-2::-1],grid[-2:0:-1,0]]
                radial=flat[edge]/np.linalg.norm(flat[edge],axis=1,keepdims=True)
                skirtlocal=local[edge]-radial*800
                skpos=skirtlocal[:,[0,2,1]]*[1,1,-1]
                base=len(pos); ns=len(edge); k=np.arange(ns); nxt=(k+1)%ns
                sf=np.stack([edge[k],edge[nxt],base+k,edge[nxt],base+nxt,base+k],axis=1).ravel()
                pos=np.concatenate([pos,skpos]); normals=np.concatenate([normals,normals[edge]])
                uv=np.concatenate([uv,uv[edge]]); faces=np.r_[faces,sf].astype('<u4')
                low=np.minimum(low,skirtlocal.min(0)); high=np.maximum(high,skirtlocal.max(0))
                allmin=np.minimum(allmin,low+center); allmax=np.maximum(allmax,high+center)
            texture=albedo.crop((c0//2,r0//2,c1//2+1,r1//2+1))
            detail=None
            if args.detail:
                # Full source resolution, with a halo for seamless derivatives.
                pad=24
                rr0=max(r0-pad,0); cc0=max(c0-pad,0)
                patch=np.maximum(np.asarray(elev[rr0:min(r1+pad+1,h),cc0:min(c1+pad+1,w)],dtype=np.float32),0)
                gy,gx=np.gradient(patch,meta['metersPerPixel'])
                sl=(slice(r0-rr0,r1-rr0+1),slice(c0-cc0,c1-cc0+1))
                fine=patch[sl]; gy=gy[sl]; gx=gx[sl]
                # Subtract the mesh slopes already represented by vertex normals.
                coarse_y,coarse_x=np.gradient(z,rs*meta['metersPerPixel'],cs*meta['metersPerPixel'])
                tr,tc=np.meshgrid(np.arange(r0,r1+1),np.arange(c0,c1+1),indexing='ij')
                coord=np.array([np.interp(tr,rs,np.arange(len(rs))),np.interp(tc,cs,np.arange(len(cs)))])
                dx=gx-map_coordinates(coarse_x,coord,order=1,mode='nearest')
                dy=gy-map_coordinates(coarse_y,coord,order=1,mode='nearest')
                wm=water[np.minimum(tr//2,water.shape[0]-1),np.minimum(tc//2,water.shape[1]-1)]
                dx[wm]=0; dy[wm]=0
                normalmap=np.stack([-dx,-dy,np.ones_like(dx)],axis=-1)
                normalmap/=np.linalg.norm(normalmap,axis=-1,keepdims=True)
                normalmap=Image.fromarray(np.clip((normalmap*.5+.5)*255,0,255).astype('uint8'))
                # Seed-free smooth value noise in source-map coordinates. This is
                # decorative material variation, never a land-use/historical layer.
                def noise(scale):
                    xx=tc/scale; yy=tr/scale; ix=np.floor(xx); iy=np.floor(yy)
                    fx=xx-ix; fy=yy-iy; fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy)
                    def rand(x,y):
                        v=np.sin(x*127.1+y*311.7)*43758.5453
                        return v-np.floor(v)
                    return ((1-fy)*((1-fx)*rand(ix,iy)+fx*rand(ix+1,iy))+
                            fy*((1-fx)*rand(ix,iy+1)+fx*rand(ix+1,iy+1)))-.5
                grain=noise(24)*.55+noise(7)*.3+noise(2.8)*.15
                plain=np.exp(-np.hypot(gx,gy)*12)
                strength=.09+.17*plain
                rgb=hypso_color(fine)
                rgb*=1+(grain*strength)[...,None]
                old=np.asarray(texture.resize((c1-c0+1,r1-r0+1),Image.Resampling.BILINEAR))
                rgb[wm]=old[wm]
                texture=Image.fromarray(np.clip(rgb,0,255).astype('uint8'))
                rough=np.clip(.93+grain*.10,.87,.99); rough[wm]=.95
                mr=np.zeros((*rough.shape,3),dtype='uint8'); mr[...,0]=255; mr[...,1]=(rough*255).astype('uint8')
                detail=(normalmap,Image.fromarray(mr))
            name=f'terrain_{r0}_{c0}.glb'
            glb(args.out/name,pos.astype('<f4'),normals.astype('<f4'),uv.astype('<f4'),faces,texture,detail)
            ext=(high-low)/2+2; mid=(high+low)/2
            transform=np.eye(4); transform[:3,3]=center
            children.append({'boundingVolume':{'box':[*mid,ext[0],0,0,0,ext[1],0,0,0,ext[2]]},
                'transform':transform.T.flatten().tolist(),'geometricError':0,'content':{'uri':name}})
            total+=len(faces)//3
            print(name, 'step',step,'triangles',len(faces)//3,flush=True)
    mid=(allmin+allmax)/2; ext=(allmax-allmin)/2+2
    if args.overview_tiles:
        import os
        old=json.loads(args.overview_tiles.read_text())
        lookup={t['content']['uri']:t for t in old['root']['children']}
        nested=[]
        for child in children:
            name=child['content']['uri']; parent=lookup[name]
            pc=np.array(parent['transform']).reshape(4,4).T[:3,3]
            nc=np.array(child['transform']).reshape(4,4).T[:3,3]
            transform=np.eye(4); transform[:3,3]=nc-pc
            child['transform']=transform.T.flatten().tolist()
            parent['content']['uri']=Path(os.path.relpath(args.overview_tiles.parent/name,args.out)).as_posix()
            parent['geometricError']=500; parent['refine']='REPLACE'; parent['children']=[child]
            box=np.array(parent['boundingVolume']['box'],dtype=float)
            # Conservative parent bounds include the below-surface skirts.
            box[[3,7,11]]+=1000; parent['boundingVolume']['box']=box.tolist()
            nested.append(parent)
        children=nested
    tiles={'asset':{'version':'1.1'},'geometricError':1e7,'root':{
        'boundingVolume':{'box':[*mid,ext[0],0,0,0,ext[1],0,0,0,ext[2]]},
        'geometricError':1e7,'refine':'ADD','children':children}}
    (args.out/'tileset.json').write_text(json.dumps(tiles),encoding='utf-8')
    report={'source':args.source.as_posix(),'source_meta':meta,'triangles':total,
        'tiles':len(children),'height_exaggeration':1,'baked_shading':False,
        'palette':'tools/map/compose_basemap.py HYPSO/SEA_DEEP/SEA_SHALLOW',
        'horizontal':'source Albers -> WGS84 ECEF, meters',
        'vertical':'Original DEM heights retained; geoid-to-ellipsoid correction not yet applied; visual study only.',
        'coverage':'Original 001 map rectangle, not full China or global coverage.',
        'mesh_spacing_m':{'overview':meta['metersPerPixel']*args.mesh_step,'jingzhang':meta['metersPerPixel']*(1 if args.detail else 2)},
        'detail':{'enabled':args.detail,'normal_source':'DEM residual slopes, no baked light',
                  'overview_tiles':str(args.overview_tiles) if args.overview_tiles else None,
                  'skirts_m':800 if args.detail else 0,
                  'grain':'Decorative achromatic value noise; no historical or land-use meaning',
                  'palette_changed':False,'roughness':'0.87–0.99 land, 0.95 water'}}
    (args.out/'source.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False),flush=True)


if __name__=='__main__': main()
