import * as T from 'three';
import {prewarmShelf} from './shelf-prewarm.mjs';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {loadApplianceAppliance as loadFreezer} from './appliance.mjs';
import {createCryobox,createCryovial,createTubeRack,createPaxgeneTube} from './labware-assets.mjs';
const el=id=>document.getElementById(id),sidebar=el('sidebar'), viewport=el('viewport');
const renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.10;renderer.setPixelRatio(Math.max(2,Math.min(3,devicePixelRatio||2)));viewport.prepend(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color('#aab9c0');const camera=new T.PerspectiveCamera(40,1,.001,60);const controls=new OrbitControls(camera,renderer.domElement);controls.minDistance=.025;controls.maxDistance=12;controls.enableDamping=false;
const hemi=new T.HemisphereLight('#edf2f2','#53616a',2);scene.add(hemi);const key=new T.DirectionalLight('#fffdf8',2.65);key.position.set(-3.5,5.2,4.1);scene.add(key);const rim=new T.PointLight('#83c6d2',5,9,2);rim.position.set(2.6,2.8,-1.3);scene.add(rim);const fill=new T.PointLight('#258992',3,8,2);fill.position.set(-3.4,.5,1.8);scene.add(fill);
const floor=new T.Mesh(new T.PlaneGeometry(12,12),new T.MeshStandardMaterial({color:'#ffffff',roughness:.68}));floor.rotation.x=-Math.PI/2;floor.position.y=.02;scene.add(floor);
const detail=new T.Group();scene.add(detail);let seatMetrics={},rackMap=[],rackHighlight=null,data,freezer,model,stock,view='overview',activeBox=null,selection=null,targets=[],navFrame=0,navEpoch=0,stockReady=false,stockTask=null,stockIdle=0,stockWaiters=[];
const motion=matchMedia('(prefers-reduced-motion: reduce)'),rows='ABCDEFGHI',ray=new T.Raycaster(),pointer=new T.Vector2();
let renderFrame=0,renderCount=0,renderRequests=0;
function drawNow(){renderFrame=0;if(document.hidden)return;updateCapView();sortTransparentInstances();renderer.render(scene,camera);renderCount++}
function render(){renderRequests++;if(!renderFrame&&!document.hidden)renderFrame=requestAnimationFrame(drawNow)}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(renderFrame);renderFrame=0}else render()});
window.addEventListener('pagehide',()=>{cancelAnimationFrame(renderFrame);cancelAnimationFrame(navFrame);controls.dispose();renderer.dispose();renderer.forceContextLoss()});
controls.addEventListener('change',render);controls.addEventListener('start',()=>{cancelAnimationFrame(navFrame);setShelfMoving(false)});
let sizedW=0,sizedH=0;function resize(){const w=Math.max(1,viewport.clientWidth),h=Math.max(1,viewport.clientHeight);if(w===sizedW&&h===sizedH)return;sizedW=w;sizedH=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();render()}
new ResizeObserver(resize).observe(viewport);
function visible(root){let points=[];root.updateMatrixWorld(true);root.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;let g=o.geometry;if(!g?.attributes?.position)return;let b;if(o.isInstancedMesh){if(!o.boundingBox)o.computeBoundingBox();b=o.boundingBox}else{if(!g.boundingBox)g.computeBoundingBox();b=g.boundingBox}if(!b||b.isEmpty())return;for(let x of [b.min.x,b.max.x])for(let y of [b.min.y,b.max.y])for(let z of [b.min.z,b.max.z])points.push(new T.Vector3(x,y,z).applyMatrix4(o.matrixWorld))});return points}
function bounds(root){return new T.Box3().setFromPoints(visible(root))}
function pose(target,dir,d,snap=false,duration=720,onDone=()=>{}){cancelAnimationFrame(navFrame);let n=new T.Vector3(...dir).normalize(),startT=controls.target.clone(),off=camera.position.clone().sub(startT),startD=off.length();
 function set(t,pos){controls.target.copy(t);camera.position.copy(pos);controls.update();render()}
 if(snap||motion.matches||startD<.001){set(target,target.clone().addScaledVector(n,d));onDone();return}
 let n0=off.normalize(),q=new T.Quaternion().setFromUnitVectors(n0,n),t0=performance.now();function tick(t){let a=Math.min(1,(t-t0)/duration),u=a*a*(3-2*a),v=startT.clone().lerp(target,u),dir=n0.clone().applyQuaternion(new T.Quaternion().identity().slerp(q,u));set(v,v.clone().addScaledVector(dir,startD+(d-startD)*u));if(a<1)navFrame=requestAnimationFrame(tick);else{navFrame=0;onDone()}}navFrame=requestAnimationFrame(tick)}
function fit(root,dir=[.35,.2,1],snap=true,margin=1.13,duration=720,onDone=()=>{}){const pts=visible(root);if(!pts.length)return;let box=new T.Box3().setFromPoints(pts),center=box.getCenter(new T.Vector3()),n=new T.Vector3(...dir).normalize(),r=new T.Vector3(0,1,0).cross(n).normalize(),u=n.clone().cross(r).normalize(),tv=Math.tan(20*Math.PI/180),th=tv*camera.aspect,d=0;for(let p of pts){let v=p.clone().sub(center);d=Math.max(d,v.dot(n)+Math.max(Math.abs(v.dot(r))/th,Math.abs(v.dot(u))/tv))}pose(center,dir,Math.max(.04,d*margin),snap,duration,onDone)}
function label(text,w=.1,h=.027){let c=document.createElement('canvas');c.width=512;c.height=128;let x=c.getContext('2d');x.fillStyle='#f7fafaff';x.beginPath();x.roundRect(3,3,506,122,14);x.fill();x.fillStyle='#193541';x.font='bold 42px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(text,256,64,490);let tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;let m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;return m}
function appendText(tag,text,klass=''){let x=document.createElement(tag);x.textContent=text;if(klass)x.className=klass;sidebar.append(x);return x}
function stats(values){let s=document.createElement('div');s.className='stats';for(let [label,val] of values){let x=document.createElement('div'),n=document.createElement('strong');n.textContent=val;x.append(n,document.createTextNode(label));s.append(x)}sidebar.append(s)}
function note(s){appendText('div',s,'note')}
function switchNav(v){setShelfMoving(false);navEpoch++;cancelAnimationFrame(navFrame);model?.stopDoors();view=v;const isOverview=['overview','shelf','layout'].includes(v);document.querySelector('main').classList.toggle('overview-mode',isOverview);sidebar.hidden=isOverview;el('overviewInfo').hidden=!isOverview;el('overviewInfo').setAttribute('aria-expanded','false');if(v==='shelf')requestAnimationFrame(resize);else resize();for(let id of ['overview','shelf','rack'])el(id).classList.toggle('active',id===v||(id==='shelf'&&(v==='box'||v==='layout')));el('back').hidden=!(v==='box'||v==='layout');el('layout').hidden=!(v==='shelf'||v==='layout');sidebar.replaceChildren();targets=[];selection=null;el('freezerNav').hidden=!(v==='overview'||v==='shelf');el('viewportViews').hidden=el('freezerNav').hidden;el('viewportViews').open=false}
function displayName(s){return String(s??'').replace(/_+/g,' ').replace(/\s+/g,' ').trim()}
function short(b){return (b.phase==='Validation'?'V':'D')+'-'+(b.kind.startsWith('Normal')?'N':'A')+b.name.split('_').at(-1)}
const rowFor=b=>b.phase==='Discovery'?(b.kind.startsWith('Normal')?0:2):(b.kind.startsWith('Normal')?1:3);
const colFor=b=>Number(b.name.split('_').at(-1))-1;
const sortV=new T.Vector3(),sortDir=new T.Vector3(),sortPos=new T.Vector3();
let shelfMoving=false;
const cameraBoxMin=new T.Vector3(-.5,1.65,1.0),cameraBoxMax=new T.Vector3(1.6,2.25,4.8),cameraLocal=new T.Vector3();
function makeFrontVariant(o,g){
 if(!o.isInstancedMesh||o.material.side!==T.FrontSide||o.castShadow)return null;
 const a=o.instanceMatrix.array,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],basis=new T.Matrix4().fromArray(a).setPosition(0,0,0),linear=new T.Matrix3().setFromMatrix4(basis);if(basis.determinant()<.99999||basis.determinant()>1.00001)return null;const x=new T.Vector3().setFromMatrixColumn(basis,0),y=new T.Vector3().setFromMatrixColumn(basis,1),z=new T.Vector3().setFromMatrixColumn(basis,2);if([x,y,z].some(v=>Math.abs(v.lengthSq()-1)>1e-6)||Math.max(Math.abs(x.dot(y)),Math.abs(x.dot(z)),Math.abs(y.dot(z)))>1e-6)return null;
 for(let i=0;i<o.count;i++){
  const m=a.subarray(i*16,i*16+16);
  if([0,1,2,4,5,6,8,9,10].some(k=>Math.abs(m[k]-a[k])>1e-6))return null;
  for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],m[12+j]);hi[j]=Math.max(hi[j],m[12+j])}
 }
 const min=[cameraBoxMin.x-hi[0],cameraBoxMin.y-hi[1],cameraBoxMin.z-hi[2]],max=[cameraBoxMax.x-lo[0],cameraBoxMax.y-lo[1],cameraBoxMax.z-lo[2]];
 const n=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),variant=g.clone();
 pruneTriangles(variant,(a,b,c)=>{
  n.subVectors(b,a).cross(u.subVectors(c,a));if(n.lengthSq()===0)return true;n.applyMatrix3(linear).normalize();a=a.clone().applyMatrix4(basis);
  v.set(n.x>=0?max[0]:min[0],n.y>=0?max[1]:min[1],n.z>=0?max[2]:min[2]);
  return n.dot(v.sub(a))<-.000001;
 });
 capPruning.viewBefore=(capPruning.viewBefore||0)+(g.index?.count||g.attributes.position.count)/3;
 capPruning.viewAfter=(capPruning.viewAfter||0)+variant.index.count/3;
 return variant
}
function updateCapView(){
 if(!stock||!stockReady||!stock.userData.motionMeshes)return;
 camera.updateMatrixWorld(true);
 for(const m of stock.userData.motionMeshes){if(!m.compact)continue;
  m.o.updateWorldMatrix(true,false);cameraLocal.setFromMatrixPosition(camera.matrixWorld);m.o.worldToLocal(cameraLocal);
  const inside=cameraLocal.x>=cameraBoxMin.x&&cameraLocal.x<=cameraBoxMax.x&&cameraLocal.y>=cameraBoxMin.y&&cameraLocal.y<=cameraBoxMax.y&&cameraLocal.z>=cameraBoxMin.z&&cameraLocal.z<=cameraBoxMax.z;
  m.o.geometry=shelfMoving?(inside&&m.frontCompact?m.frontCompact:m.compact):(inside&&m.frontExact?m.frontExact:m.exact);
 }
}
function setShelfMoving(on){
 if(!stock||!stockReady)return;
 if(!stock.userData.motionMeshes){
  const list=[];
  stock.traverse(o=>{if(!o.isMesh||!o.visible)return;
   const g=o.geometry,tri=(g.index?.count||g.attributes.position.count)/3*(o.count||1);
   if(o.name==='Ribbed external screw cap'&&g.parameters?.points&&o.isInstancedMesh){
    const q=g.parameters,compact=removeDegenerateCap(new T.LatheGeometry(q.points,32,q.phiStart,q.phiLength));
    list.push({o,exact:g,compact,frontExact:makeFrontVariant(o,g),frontCompact:makeFrontVariant(o,compact),visible:o.visible});
   }else if(o.isInstancedMesh&&((!o.name&&o.count>10000&&tri>100000)||o.name==='81 curved lower vial-centering seats'||o.name==='deep 81 individual compartment walls')){
    list.push({o,visible:o.visible});
   }
  });stock.userData.motionMeshes=list
 }
 if(shelfMoving===on){updateCapView();return}shelfMoving=on;
 for(const m of stock.userData.motionMeshes){if(!m.compact)m.o.visible=on?false:m.visible}
 updateCapView();render()
}
function sortTransparentInstances(){scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);camera.getWorldDirection(sortDir);camera.getWorldPosition(sortPos);scene.traverse(o=>{const list=o.userData.sortedInstances;if(!list)return;for(let p=o;p;p=p.parent)if(!p.visible)return;for(const entry of list){sortV.setFromMatrixPosition(entry.matrix).applyMatrix4(o.matrixWorld).sub(sortPos);entry.depth=sortV.dot(sortDir)}list.sort((a,b)=>b.depth-a.depth);for(let i=0;i<list.length;i++){o.setMatrixAt(i,list[i].matrix);o.userData.lookup[i]=list[i].id}o.instanceMatrix.needsUpdate=true})}
function compactRib(w,h,d,r){const half=[w/2,h/2,d/2],points=[];for(let i=0;i<3;i++)for(let a of [-1,1])for(let b of [-1,1])for(let c of [-1,1]){const signs=[a,b,c];const v=half.map((x,j)=>(x-(i===j?0:r))*signs[j]);points.push(new T.Vector3(...v))}return new ConvexGeometry(points)}
// Eliminate triangles that provably never contribute a pixel. Preserve all
// surviving vertices, normals, UVs, material, external silhouette and full DPR.
const capPruning={ribBefore:0,ribAfter:0,latheBefore:0,latheAfter:0};
function pruneTriangles(g,reject){
 const p=g.attributes.position,i=g.index,n=i?i.count:p.count,out=[];
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
 for(let k=0;k<n;k+=3){const ia=i?i.getX(k):k,ib=i?i.getX(k+1):k+1,ic=i?i.getX(k+2):k+2;
  a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic);
  if(u.subVectors(b,a).cross(v.subVectors(c,a)).lengthSq()<=1e-32||reject?.(a,b,c))continue;
  out.push(ia,ib,ic)
 }
 g.setIndex(out);return [n/3,out.length/3]
}
function removeDegenerateCap(g){const [a,b]=pruneTriangles(g);capPruning.latheBefore+=a;capPruning.latheAfter+=b;return g}
function optimizeRepeatedCapRibs(root){root.traverse(o=>{
 if(!o.isMesh)return;
 if(o.name==='Ribbed external screw cap'){removeDegenerateCap(o.geometry);return}
 if(!o.isInstancedMesh||o.count!==32||!o.material?.color)return;
 const g=o.geometry;if(g.type!=='RoundedBoxGeometry')return;g.computeBoundingBox();
 const size=g.boundingBox.getSize(new T.Vector3());if(size.y<.004||size.y>.007||size.x>.001)return;
 const next=compactRib(size.x,size.y,size.z,.000055);
 // This known 32-way radial pattern sits on two cylindrical parts of the cap.
 // Use the smallest inscribed radius of the 32-segment motion shell as the bound.
 // All vertices in this convex cylinder implies the whole triangle is buried.
 const mx=new T.Matrix4();o.getMatrixAt(0,mx);const center=new T.Vector3().setFromMatrixPosition(mx),r=Math.hypot(center.x,center.z);
 const y0=center.y-size.y/2,y1=center.y+size.y/2;
 let bound=0;
 if(Math.abs(r-.00654)<1e-6&&y0>=.0325&&y1<=.0393)bound=.00655;
 if(Math.abs(r-.00635)<1e-6&&y0>=.0405&&y1<=.04595)bound=.00635;
 if(bound){const insideRadius=bound*Math.cos(Math.PI/32)-.000002;
  const inside=v=>Math.hypot(v.x,v.z+r)<insideRadius;
  const [a,b]=pruneTriangles(next,(a,b,c)=>inside(a)&&inside(b)&&inside(c));
  capPruning.ribBefore+=a;capPruning.ribAfter+=b
 }
 o.geometry=next;g.dispose()
})}
function pickMeshes(root,placements,parent,kind){const b=bounds(root),size=b.getSize(new T.Vector3()),center=b.getCenter(new T.Vector3()),g=new T.BoxGeometry(size.x,size.y,size.z).translate(center.x,center.y,center.z),m=new T.MeshBasicMaterial();return placements.map(p=>{const o=new T.Mesh(g,m);o.name='Selection bounds';o.matrixAutoUpdate=false;o.matrix.copy(p.matrix);o.visible=false;o.userData.kind=kind;o.userData.pick=p.id;parent.add(o);return o})}
function* repeatExactSteps(root,placements,parent,kind){root.updateMatrixWorld(true);let meshes=[];root.traverse(o=>{if(o.isMesh&&o.visible)meshes.push(o)});let hits=[];
 for(let m of meshes){for(let p=m;p;p=p.parent)if(!p.visible){m=null;break}if(!m)continue;
  let parts=[];if(m.isInstancedMesh){for(let i=0;i<m.count;i++){let mx=new T.Matrix4();m.getMatrixAt(i,mx);parts.push(m.matrixWorld.clone().multiply(mx))}}else parts=[m.matrixWorld.clone()];
  const trans=(Array.isArray(m.material)?m.material:[m.material]).some(a=>a.transparent||a.transmission>0||a.opacity<1);
  let mesh=new T.InstancedMesh(m.geometry,m.material,placements.length*parts.length),lookup=[],sort=[];let index=0;
  for(let j=0;j<placements.length;j++)for(let k=0;k<parts.length;k++){
   // The seat guide under an occupied vial is hidden by that vial and compartment.
   // Retain the exact seat geometry in empty shelf slots and in every inspected box.
   if(kind==='box'&&m.name==='81 curved lower vial-centering seats'&&parts.length===81&&data.boxes[placements[j].id]?.slots[rows[Math.floor(k/9)]+String(k%9+1)])continue;
   const mx=placements[j].matrix.clone().multiply(parts[k]);mesh.setMatrixAt(index++,mx);lookup.push(placements[j].id);if(trans)sort.push({matrix:mx,id:placements[j].id,depth:0});if(index%2048===0)yield;
  }mesh.count=index;
  mesh.name=m.name;mesh.renderOrder=m.renderOrder;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.userData.lookup=lookup;mesh.userData.kind=kind;if(trans)mesh.userData.sortedInstances=sort;parent.add(mesh);hits.push(mesh);yield

 }
 return hits
}
function repeatExact(...args){const iter=repeatExactSteps(...args);let result;do{result=iter.next()}while(!result.done);return result.value}
function floorSeat(box){box.updateMatrixWorld(true);let floorMesh;box.traverse(o=>{if(o.isMesh&&/white molded base plate/i.test(o.name))floorMesh=o});if(!floorMesh)throw Error('Exact box floor not found');return new T.Box3().setFromObject(floorMesh).max.y+.00018}
function matrix(x,y,z,scale=1){return new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion(),new T.Vector3(scale,scale,scale))}
function makePaxAssembly(kind='pax'){
 const group=new T.Group();group.name='PAXgene tube rack';
 const rack=createTubeRack(T),tube=createPaxgeneTube(T,{filled:true});group.add(rack);
 const rb=bounds(rack),tb=bounds(tube),center=tb.getCenter(new T.Vector3()),sx=205/209,sz=98/99,small=[];
 for(const z of [-36,0,36])for(const x of [-90.6,-54.4,-18.1,18.1,54.4,90.6])small.push({x:x*.001*sx,z:z*.001*sz,r:.0085});
 const assigned=data.paxgene.map((x,index)=>({...x,index})).filter(x=>x.location==='-80_TUBERACK');if(assigned.length!==16)throw Error('Rack assignment mismatch');
 const bottomY=rb.min.y+.0015,topY=bottomY+tb.max.y-tb.min.y;
 const map=small.map((h,i)=>({...h,slot:'ABC'[Math.floor(i/6)]+String(i%6+1),record:assigned[i]??null,topY}));
 const placements=map.filter(h=>h.record).map(h=>({id:h.record.index,matrix:matrix(h.x-center.x,bottomY-tb.min.y,h.z-center.z)}));
 const hits=repeatExact(tube,placements,group,kind);
 if(kind==='rack')rack.traverse(o=>{if(o.isMesh){o.userData.kind='rack';o.userData.pick=0;hits.push(o)}});
 const picks=pickMeshes(tube,placements,group,kind);return {group,hits,map,rb,picks}
}
function* makeShelfSteps(){stock=new T.Group();stock.name='Proposed 2nd shelf box arrangement';stock.visible=false;freezer.add(stock);yield;
 const template=createCryobox(T,{lidOpen:false}),b=bounds(template),size=b.getSize(new T.Vector3());if(Math.abs(size.x-.133)>.012)throw Error('Cryobox scale outside verified model');const cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2;
 yield;const templateBottom=b.min.y;let placements=data.boxes.map((b,i)=>{let x=(colFor(b)-2)*.14,z=.17-rowFor(b)*.14,y=1.17;let p={matrix:matrix(x-cx,y-templateBottom,z-cz),id:i};let text=label(short(b)+' • '+Object.keys(b.slots).length,.095,.023);text.position.set(x,y+.055,z);stock.add(text);return p});
 yield;stock.userData.hits=yield* repeatExactSteps(template,placements,stock,'box');stock.userData.pickTargets=pickMeshes(template,placements,stock,'box');yield;
 // Exact visible V28 cap surfaces through closed lids. Full vial bodies are rendered when box opens.
 const vial=createCryovial(T,{capColor:0xf0c32c,filled:true,plasmaAppearance:'clear'}),vb=bounds(vial),vc=vb.getCenter(new T.Vector3()),seat=floorSeat(template),pitch=.124/9;
 const capVial=createCryovial(T,{capColor:0xf0c32c,filled:true,plasmaAppearance:'clear'});let capCount=0;
 capVial.traverse(o=>{if(!o.isMesh)return;const colors=(Array.isArray(o.material)?o.material:[o.material]).map(m=>m.color?.getHexString());o.visible=/cap|knurl|closure/i.test(o.name)||colors.includes('f0c32c');if(o.visible)capCount++});if(!capCount)throw Error('V28 cap geometry missing');
 optimizeRepeatedCapRibs(capVial);yield;let caps=[];for(let i=0;i<data.boxes.length;i++){const bb=data.boxes[i],x=(colFor(bb)-2)*.14-cx,z=.17-rowFor(bb)*.14-cz,y=1.17-b.min.y;
 for(let coord of Object.keys(bb.slots)){let row=rows.indexOf(coord[0]),col=Number(coord.slice(1))-1;caps.push({matrix:matrix(x+(col-4)*pitch-vc.x,y+seat-vb.min.y,z+(row-4)*pitch-vc.z),id:i})}}
 yield;stock.userData.hits.push(...(yield* repeatExactSteps(capVial,caps,stock,'box')));seatMetrics={floorY:+seat.toFixed(4),topY:+(seat+vb.max.y-vb.min.y).toFixed(4),diameter:+vb.getSize(new T.Vector3()).x.toFixed(4),shelfOccupied:caps.length,capMeshes:capCount};
 if(seatMetrics.topY>.053||.01075>pitch-.0019||.0135>pitch)throw Error('Vial exceeds physical cryobox dimensions: '+JSON.stringify(seatMetrics));yield;const pax=makePaxAssembly('rack');pax.group.name='PAXgene rack on Shelf 2';const rackPick=pickMeshes(pax.group,[{matrix:matrix(0,0,0),id:0}],pax.group,'rack');pax.group.position.set(.21,1.17-pax.rb.min.y,-.25);stock.add(pax.group);stock.userData.hits.push(...pax.hits);stock.userData.pickTargets.push(...pax.picks,...rackPick);stock.userData.rackOnShelf2=true;stock.userData.rackTubeCount=16;if(stock)stock.visible=false;
}
function chooseBoxList(){let select=document.createElement('select');select.id='boxSelect';select.setAttribute('aria-label','Select box');let empty=document.createElement('option');empty.value='';empty.textContent='Select a cryobox to inspect';select.append(empty);for(let i=0;i<data.boxes.length;i++){const b=data.boxes[i],o=document.createElement('option');o.value=String(i);o.textContent=short(b)+' | '+displayName(b.name)+' ('+Object.keys(b.slots).length+'/81)';select.append(o)}select.onchange=()=>{if(select.value!=='')openBox(Number(select.value))};sidebar.append(select)}
function syncFreezerNav(){let st=model.doorState();el('doorToggle').textContent=st.opened?'Close freezer':'Open freezer';el('innerDoor').hidden=!st.opened;el('innerDoor').value=String(st.slot);el('slideFreezerRack').hidden=!(st.opened&&st.slot===1);el('slideFreezerRack').textContent=st.pulled?'Return rack':'Slide rack'}
let shelfWarm={ready:false,passes:0,ms:[]},warmTask=null;
function ensureShelfWarm(){
 if(shelfWarm.ready)return Promise.resolve();
 if(warmTask)return warmTask;
 const eligible=()=>stockReady&&!document.hidden&&!stock.visible&&(view==='overview'||view==='shelf');
 warmTask=prewarmShelf({renderer,scene,camera,group:stock,moving:setShelfMoving,canRun:eligible}).then(r=>{shelfWarm=r;warmTask=null}).catch(()=>{warmTask=null});
 return warmTask
}
function ensureStock(onReady){if(stockReady){onReady?.();return}if(onReady)stockWaiters.push(onReady);if(!stockTask)stockTask=makeShelfSteps();scheduleStock()}
function scheduleStock(){if(stockReady||stockIdle)return;if(document.hidden)return;const cb=deadline=>{stockIdle=0;if(document.hidden)return;const start=performance.now();try{let result;do{result=stockTask.next();if(result.done){stockReady=true;stockTask=null;const callbacks=stockWaiters.splice(0);for(const fn of callbacks)fn();if(view==='overview')ensureShelfWarm();return}}while(performance.now()-start<8&&deadline.timeRemaining()>2);scheduleStock()}catch(e){stockTask=null;stockWaiters=[];el('status').hidden=false;el('status').textContent='Could not load shelf. Reload to try again.';console.error(e)}};
 stockIdle=typeof requestIdleCallback==='function'?requestIdleCallback(cb,{timeout:80}):setTimeout(()=>cb({timeRemaining:()=>8}),16)}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&stockTask)scheduleStock()});
function restoreStockParent(){if(stock&&stock.parent!==freezer)freezer.attach(stock)}
function showOverview(){restoreStockParent();switchNav('overview');detail.visible=false;freezer.visible=true;if(stock)stock.visible=false;floor.visible=true;model.resetDoors(motion.matches,()=>fit(freezer,[.35,.2,1],false));el('hint').textContent='Freezer';appendText('h2','Inventory');stats([['Boxes',17],['Vials',1139],['PAXgene',16]]);note('Demo IDs. Box and tube positions are illustrative.');syncFreezerNav();fit(freezer,[.34,.19,1],true)}
function showShelf(){restoreStockParent();switchNav('shelf');const epoch=navEpoch;detail.visible=false;freezer.visible=true;if(stock)stock.visible=false;floor.visible=true;targets=[];el('hint').textContent='Shelf 2';appendText('h2','Shelf 2 • 17 cryoboxes + PAXgene rack');stats([['Normal',10],['Activated',7],['Empty slots',238]]);note('Illustrative box and tube positions.');chooseBoxList();appendText('p','Tap a box or select it from the list.');
 const alive=()=>view==='shelf'&&navEpoch===epoch;
 const begin=()=>{if(!alive())return;restoreStockParent();model.openShelf2(motion.matches,()=>{if(!alive())return;
   // Fit against exact geometry, then use the light visible surfaces only during movement.
   stock.visible=true;setShelfMoving(false);fit(stock,[-.09,.25,1],false,1.20,600,()=>{if(alive())setShelfMoving(false)});if(!motion.matches)setShelfMoving(true);stock.visible=false
  },()=>{if(!alive())return;stock.visible=true;targets=stock.userData.pickTargets;render()},()=>{if(alive()){syncFreezerNav();if(motion.matches)setShelfMoving(false)}});syncFreezerNav()};
 const warmed=()=>{if(!alive())return;if(shelfWarm.ready){begin();return}el('hint').textContent='Preparing Shelf 2…';ensureShelfWarm().finally(()=>{if(alive()){el('hint').textContent='Shelf 2';begin()}})};
 if(stockReady)warmed();else{if(!model.doorState().opened)model.toggleDoor(motion.matches,()=>{});ensureStock(warmed)}
 render()
}
function showLayout(){if(!stockReady){const epoch=navEpoch;ensureStock(()=>{if(navEpoch===epoch)showLayout()});return}switchNav('layout');detail.visible=false;scene.attach(stock);stock.visible=true;freezer.visible=false;floor.visible=false;targets=stock.userData.pickTargets;el('hint').textContent='Shelf 2 • Top view';appendText('h2','Shelf 2 • Top view');stats([['Boxes',17],['Vials',1139],['Empty slots',238]]);note('Illustrative arrangement.');chooseBoxList();appendText('p','Tap a box to view its vials.');fit(stock,[.005,1,.005],true,1.10)}
function clearDetail(){const g=new Set(),m=new Set(),t=new Set();detail.traverse(o=>{if(!o.isMesh)return;if(o.geometry)g.add(o.geometry);for(const a of [].concat(o.material||[])){m.add(a);for(const v of Object.values(a))if(v?.isTexture)t.add(v)}if(o.isInstancedMesh)o.dispose()});for(const c of [...detail.children])detail.remove(c);for(const x of g)x.dispose();for(const x of m)x.dispose();for(const x of t)x.dispose();detail.visible=true}
function slotSelect(coord){if(activeBox===null)return;const b=data.boxes[activeBox],v=b.slots[coord];selection=coord;const id=el('selectedID');if(id)id.textContent=v?coord+' · '+v:coord+' · empty';const cp=el('copyID');if(cp){cp.disabled=!v;cp.onclick=()=>{if(v)navigator.clipboard?.writeText(v).catch(()=>{})}}for(let n of document.querySelectorAll('.grid button'))n.classList.toggle('chosen',n.dataset.slot===coord)}
function openBox(index){if(!Number.isInteger(index)||!data.boxes[index])return;switchNav('box');activeBox=index;freezer.visible=false;if(stock)stock.visible=false;floor.visible=false;clearDetail();
 const b=data.boxes[index],box=createCryobox(T,{lidOpen:true});detail.add(box);if(typeof box.setLidPose==='function')box.setLidPose('removed');const vial=createCryovial(T,{capColor:0xf0c32c,filled:true,plasmaAppearance:'clear'}),bb=bounds(vial),center=bb.getCenter(new T.Vector3()),pitch=.124/9,seat=floorSeat(box);
 let placements=Object.keys(b.slots).map(coord=>{const row=rows.indexOf(coord[0]),col=Number(coord.slice(1))-1;return{matrix:matrix((col-4)*pitch-center.x,seat-bb.min.y,(row-4)*pitch-center.z),id:coord}});
 optimizeRepeatedCapRibs(vial);repeatExact(vial,placements,detail,'vial');targets=pickMeshes(vial,placements,detail,'vial');el('hint').textContent=displayName(b.name);
 appendText('h2',displayName(b.name));stats([['Occupied',placements.length],['Empty',81-placements.length],['Slots',81]]);if(b.alias)note('Box label: '+displayName(b.alias));appendText('p','Tap a slot to view its ID.');
 const grid=document.createElement('div');grid.className='grid';for(const r of rows)for(let c=1;c<=9;c++){const coord=r+c,o=document.createElement('button');o.dataset.slot=coord;o.textContent=coord;o.className=b.slots[coord]?'used':'empty';o.setAttribute('aria-label',coord+(b.slots[coord]?' '+b.slots[coord]:' empty'));o.onclick=()=>slotSelect(coord);grid.append(o)}sidebar.append(grid);let id=appendText('div','Select a slot','idbox');id.id='selectedID';let copy=document.createElement('button');copy.id='copyID';copy.textContent='Copy specimen ID';copy.disabled=true;sidebar.append(copy);fit(detail,[.08,1,.35],true,1.10)
}
function selectPax(index){
 const item=data.paxgene[index];if(!item)return;selection=index;
 const mapped=rackMap.find(h=>h.record?.index===index);
 el('selectedRack').textContent=item.specimenId+' · tube '+item.tubeId+' · '+(mapped?'Slot '+mapped.slot:(item.location||'No location'));
 if(rackHighlight){rackHighlight.visible=!!mapped;if(mapped)rackHighlight.position.set(mapped.x,mapped.topY+.001,mapped.z)}
 for(const button of sidebar.querySelectorAll('[data-pax]'))button.classList.toggle('active',Number(button.dataset.pax)===index);
 render()
}
function showRack(){
 switchNav('rack');activeBox=null;freezer.visible=false;if(stock)stock.visible=false;floor.visible=false;clearDetail();rackHighlight=null;
 const assembly=makePaxAssembly('pax');detail.add(assembly.group);rackMap=assembly.map;targets=assembly.picks;
 const unassigned=data.paxgene.map((x,index)=>({...x,index})).filter(x=>x.location!=='-80_TUBERACK');
 rackHighlight=new T.Mesh(new T.RingGeometry(.010,.012,48),new T.MeshBasicMaterial({color:0x17a9c8,side:T.DoubleSide,depthTest:false,transparent:true,opacity:.9}));rackHighlight.rotation.x=-Math.PI/2;rackHighlight.visible=false;rackHighlight.renderOrder=500;detail.add(rackHighlight);
 el('hint').textContent='PAXgene rack';
 appendText('h2','PAXgene tube rack');stats([['Rack tubes',16],['Small holes',18],['Unlocated',10]]);
 note('Tube positions are illustrative. 10 tubes have no assigned location.');
 let val=appendText('div','Tap a tube or select an ID','idbox');val.id='selectedRack';
 let list=document.createElement('div');list.className='list';let g=document.createElement('div');g.className='group';g.textContent='Rack positions';list.append(g);
 for(const h of rackMap){if(!h.record)continue;let b=document.createElement('button');b.dataset.pax=h.record.index;b.textContent=h.slot+' · '+h.record.specimenId;b.onclick=()=>selectPax(h.record.index);list.append(b)}
 let e=document.createElement('div');e.className='group';e.textContent='Empty compatible positions: C5, C6';list.append(e);
 let u=document.createElement('div');u.className='group';u.textContent='Unassigned tubes';list.append(u);
 for(const x of unassigned){let b=document.createElement('button');b.dataset.pax=x.index;b.textContent=x.specimenId+' · unassigned';b.onclick=()=>selectPax(x.index);list.append(b)}
 sidebar.append(list);fit(detail,[.45,.65,1],true,1.11)
}
function closedView(fn){setShelfMoving(false);navEpoch++;cancelAnimationFrame(navFrame);if(view!=='overview'&&view!=='shelf')showOverview();restoreStockParent();detail.visible=false;freezer.visible=true;if(stock)stock.visible=false;floor.visible=true;model.resetDoors(motion.matches,()=>{syncFreezerNav();fn()});syncFreezerNav()}
el('panelView').onclick=()=>closedView(()=>pose(new T.Vector3(-.16,1.28,.48),[0,0,1],Math.max(.94,.43/(Math.tan(20*Math.PI/180)*camera.aspect)),false));
el('rearView').onclick=()=>closedView(()=>fit(freezer,[-.08,.13,-1],false));
el('bottomView').onclick=()=>closedView(()=>{floor.visible=false;fit(freezer,[.5,-1,.6],false)});
el('doorToggle').onclick=()=>{setShelfMoving(false);navEpoch++;cancelAnimationFrame(navFrame);restoreStockParent();if(!freezer.visible)showOverview();floor.visible=true;model.toggleDoor(motion.matches,()=>{if(!model.doorState().opened)if(stock)stock.visible=false;syncFreezerNav();fit(freezer,[.34,.19,1],false)});syncFreezerNav()};
el('innerDoor').onchange=()=>{let n=Number(el('innerDoor').value);if(n===2){showShelf();return}setShelfMoving(false);navEpoch++;cancelAnimationFrame(navFrame);if(stock)stock.visible=false;model.selectInner(n,motion.matches,()=>{syncFreezerNav();fit(freezer,[-.1,.18,1],false)});syncFreezerNav()};
el('slideFreezerRack').onclick=()=>{model.slideRack(motion.matches,()=>fit(freezer,[-.12,.18,1],false));syncFreezerNav()};
el('overviewInfo').onclick=()=>{if(!['overview','shelf','layout'].includes(view))return;sidebar.hidden=!sidebar.hidden;el('overviewInfo').setAttribute('aria-expanded',String(!sidebar.hidden))};
el('overview').onclick=showOverview;el('shelf').onclick=showShelf;el('back').onclick=showShelf;el('rack').onclick=showRack;el('layout').onclick=showLayout;el('closer').onclick=()=>zoom(.84);el('farther').onclick=()=>zoom(1/.84);
function zoom(f){const off=camera.position.clone().sub(controls.target);pose(controls.target.clone(),off.normalize().toArray(),Math.max(.025,Math.min(12,off.length()*f)),true)}
let start=null;renderer.domElement.addEventListener('pointerdown',e=>start=[e.clientX,e.clientY]);renderer.domElement.addEventListener('pointerup',e=>{if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(pointer,camera);scene.updateMatrixWorld(true);const hit=ray.intersectObjects(targets,false)[0];if(!hit)return;let id=hit.object.userData.lookup?hit.object.userData.lookup[hit.instanceId]:hit.object.userData.pick;if(hit.object.userData.kind==='box')openBox(id);else if(hit.object.userData.kind==='vial')slotSelect(id);else if(hit.object.userData.kind==='pax')selectPax(id);else if(hit.object.userData.kind==='rack')showRack()});
(async()=>{try{let res=await fetch('./data/inventory.json');if(!res.ok)throw Error('inventory unavailable');data=await res.json();if(data.boxes.length!==17||data.boxes.reduce((a,b)=>a+Object.keys(b.slots).length,0)!==1139)throw Error('inventory map mismatch');
 model=await loadFreezer(render);freezer=model.group;scene.add(freezer);resize();showOverview();el('status').hidden=true;setTimeout(()=>{if(!document.hidden&&view==='overview')ensureStock()},350);
 window.inventoryPreview={renderer,scene,camera,controls,model,freezer,get stock(){return stock},get stockReady(){return stockReady},get shelfMoving(){return shelfMoving},get prewarm(){return shelfWarm},data,get seatMetrics(){return seatMetrics},get performance(){return {renderCount,renderRequests,capPruning:{...capPruning,frontActive:stock?.userData.motionMeshes?.some(m=>m.frontExact&&m.o.geometry===m.frontExact||m.frontCompact&&m.o.geometry===m.frontCompact)}}},get view(){return view},get activeBox(){return activeBox},showShelf,showLayout,openBox,showRack,slotSelect,selectPax,get rackMap(){return rackMap},get selection(){return selection}};
}catch(e){el('status').textContent='Unable to load freezer: '+e.message;console.error(e)}})();
