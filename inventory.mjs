import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {loadApplianceAppliance as loadFreezer} from './appliance.mjs';
import {createCryobox,createCryovial,createTubeRack,createPaxgeneTube} from './labware-assets.mjs';
const el=id=>document.getElementById(id),sidebar=el('sidebar'), viewport=el('viewport');
const renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.10;renderer.setPixelRatio(Math.max(2,Math.min(3,devicePixelRatio||2)));viewport.prepend(renderer.domElement);
const scene=new T.Scene();scene.background=new T.Color('#aab9c0');const camera=new T.PerspectiveCamera(40,1,.001,60);const controls=new OrbitControls(camera,renderer.domElement);controls.minDistance=.025;controls.maxDistance=12;controls.enableDamping=false;
const hemi=new T.HemisphereLight('#edf2f2','#53616a',2);scene.add(hemi);const key=new T.DirectionalLight('#fffdf8',2.65);key.position.set(-3.5,5.2,4.1);scene.add(key);const rim=new T.PointLight('#83c6d2',5,9,2);rim.position.set(2.6,2.8,-1.3);scene.add(rim);const fill=new T.PointLight('#258992',3,8,2);fill.position.set(-3.4,.5,1.8);scene.add(fill);
const floor=new T.Mesh(new T.PlaneGeometry(12,12),new T.MeshStandardMaterial({color:'#ffffff',roughness:.68}));floor.rotation.x=-Math.PI/2;floor.position.y=.02;scene.add(floor);
const detail=new T.Group();scene.add(detail);let seatMetrics={},rackMap=[],rackHighlight=null,data,freezer,model,stock,view='overview',activeBox=null,selection=null,targets=[],navFrame=0;
const motion=matchMedia('(prefers-reduced-motion: reduce)'),rows='ABCDEFGHI',ray=new T.Raycaster(),pointer=new T.Vector2();
let renderFrame=0,renderCount=0,renderRequests=0;
function drawNow(){renderFrame=0;if(document.hidden)return;renderer.render(scene,camera);renderCount++}
function render(){renderRequests++;if(!renderFrame&&!document.hidden)renderFrame=requestAnimationFrame(drawNow)}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(renderFrame);renderFrame=0}else render()});
window.addEventListener('pagehide',()=>{cancelAnimationFrame(renderFrame);cancelAnimationFrame(navFrame);controls.dispose();renderer.dispose();renderer.forceContextLoss()});
controls.addEventListener('change',render);controls.addEventListener('start',()=>cancelAnimationFrame(navFrame));
function resize(){const w=Math.max(1,viewport.clientWidth),h=Math.max(1,viewport.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();render()}
new ResizeObserver(resize).observe(viewport);
function visible(root){let points=[];root.updateMatrixWorld(true);root.traverse(o=>{if(!o.isMesh)return;for(let p=o;p;p=p.parent)if(!p.visible)return;let g=o.geometry;if(!g?.attributes?.position)return;let b;if(o.isInstancedMesh){if(!o.boundingBox)o.computeBoundingBox();b=o.boundingBox}else{if(!g.boundingBox)g.computeBoundingBox();b=g.boundingBox}if(!b||b.isEmpty())return;for(let x of [b.min.x,b.max.x])for(let y of [b.min.y,b.max.y])for(let z of [b.min.z,b.max.z])points.push(new T.Vector3(x,y,z).applyMatrix4(o.matrixWorld))});return points}
function bounds(root){return new T.Box3().setFromPoints(visible(root))}
function pose(target,dir,d,snap=false){cancelAnimationFrame(navFrame);let n=new T.Vector3(...dir).normalize(),startT=controls.target.clone(),off=camera.position.clone().sub(startT),startD=off.length();
 function set(t,pos){controls.target.copy(t);camera.position.copy(pos);controls.update();render()}
 if(snap||motion.matches||startD<.001){set(target,target.clone().addScaledVector(n,d));return}
 let n0=off.normalize(),q=new T.Quaternion().setFromUnitVectors(n0,n),t0=performance.now();function tick(t){let a=Math.min(1,(t-t0)/720),u=a*a*(3-2*a),v=startT.clone().lerp(target,u),dir=n0.clone().applyQuaternion(new T.Quaternion().identity().slerp(q,u));set(v,v.clone().addScaledVector(dir,startD+(d-startD)*u));if(a<1)navFrame=requestAnimationFrame(tick)}navFrame=requestAnimationFrame(tick)}
function fit(root,dir=[.35,.2,1],snap=true,margin=1.13){const pts=visible(root);if(!pts.length)return;let box=new T.Box3().setFromPoints(pts),center=box.getCenter(new T.Vector3()),n=new T.Vector3(...dir).normalize(),r=new T.Vector3(0,1,0).cross(n).normalize(),u=n.clone().cross(r).normalize(),tv=Math.tan(20*Math.PI/180),th=tv*camera.aspect,d=0;for(let p of pts){let v=p.clone().sub(center);d=Math.max(d,v.dot(n)+Math.max(Math.abs(v.dot(r))/th,Math.abs(v.dot(u))/tv))}pose(center,dir,Math.max(.04,d*margin),snap)}
function label(text,w=.1,h=.027){let c=document.createElement('canvas');c.width=512;c.height=128;let x=c.getContext('2d');x.fillStyle='#f7fafaff';x.beginPath();x.roundRect(3,3,506,122,14);x.fill();x.fillStyle='#193541';x.font='bold 42px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(text,256,64,490);let tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;let m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false}));m.rotation.x=-Math.PI/2;return m}
function appendText(tag,text,klass=''){let x=document.createElement(tag);x.textContent=text;if(klass)x.className=klass;sidebar.append(x);return x}
function stats(values){let s=document.createElement('div');s.className='stats';for(let [label,val] of values){let x=document.createElement('div'),n=document.createElement('strong');n.textContent=val;x.append(n,document.createTextNode(label));s.append(x)}sidebar.append(s)}
function note(s){appendText('div',s,'note')}
function switchNav(v){view=v;for(let id of ['overview','shelf','rack'])el(id).classList.toggle('active',id===v||(id==='shelf'&&(v==='box'||v==='layout')));el('back').hidden=!(v==='box'||v==='layout');el('layout').hidden=!(v==='shelf'||v==='layout');sidebar.replaceChildren();targets=[];selection=null;el('freezerNav').hidden=!(v==='overview'||v==='shelf')}
function short(b){return (b.phase==='Validation'?'V':'D')+'-'+(b.kind.startsWith('Normal')?'N':'A')+b.name.split('_').at(-1)}
const rowFor=b=>b.phase==='Discovery'?(b.kind.startsWith('Normal')?0:2):(b.kind.startsWith('Normal')?1:3);
const colFor=b=>Number(b.name.split('_').at(-1))-1;
function repeatExact(root,placements,parent,kind){root.updateMatrixWorld(true);let meshes=[];root.traverse(o=>{if(o.isMesh&&o.visible)meshes.push(o)});let hits=[];
 for(let m of meshes){for(let p=m;p;p=p.parent)if(!p.visible){m=null;break}if(!m)continue;
  let parts=[];if(m.isInstancedMesh){for(let i=0;i<m.count;i++){let mx=new T.Matrix4();m.getMatrixAt(i,mx);parts.push(m.matrixWorld.clone().multiply(mx))}}else parts=[m.matrixWorld.clone()];
  const trans=(Array.isArray(m.material)?m.material:[m.material]).some(a=>a.transparent||a.transmission>0||a.opacity<1);
  if(trans&&kind!=='rack'){for(let j=0;j<placements.length;j++)for(let mat of parts){let mesh=new T.Mesh(m.geometry,m.material);mesh.matrixAutoUpdate=false;mesh.matrix.copy(placements[j].matrix.clone().multiply(mat));mesh.name=m.name;mesh.renderOrder=m.renderOrder;mesh.userData.pick=placements[j].id;mesh.userData.kind=kind;parent.add(mesh);hits.push(mesh)}}
  else{let mesh=new T.InstancedMesh(m.geometry,m.material,placements.length*parts.length),lookup=[];let index=0;for(let j=0;j<placements.length;j++)for(let mat of parts){mesh.setMatrixAt(index++,placements[j].matrix.clone().multiply(mat));lookup.push(placements[j].id)}mesh.name=m.name;mesh.renderOrder=m.renderOrder;mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.userData.lookup=lookup;mesh.userData.kind=kind;parent.add(mesh);hits.push(mesh)}
 }
 return hits
}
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
 return {group,hits,map,rb}
}
function makeShelf(){stock=new T.Group();stock.name='Proposed 2nd shelf box arrangement';freezer.add(stock);
 const template=createCryobox(T,{lidOpen:false}),b=bounds(template),size=b.getSize(new T.Vector3());if(Math.abs(size.x-.133)>.012)throw Error('Cryobox scale outside verified model');const cx=(b.min.x+b.max.x)/2,cz=(b.min.z+b.max.z)/2;
 const templateBottom=b.min.y;let placements=data.boxes.map((b,i)=>{let x=(colFor(b)-2)*.14,z=.17-rowFor(b)*.14,y=1.17;let p={matrix:matrix(x-cx,y-templateBottom,z-cz),id:i};let text=label(short(b)+' • '+Object.keys(b.slots).length,.095,.023);text.position.set(x,y+.055,z);stock.add(text);return p});
 stock.userData.hits=repeatExact(template,placements,stock,'box');
 // Exact visible V28 cap surfaces through closed lids. Full vial bodies are rendered when box opens.
 const vial=createCryovial(T,{capColor:0xf0c32c,filled:true,plasmaAppearance:'clear'}),vb=bounds(vial),vc=vb.getCenter(new T.Vector3()),seat=floorSeat(template),pitch=.124/9;
 const capVial=createCryovial(T,{capColor:0xf0c32c,filled:true,plasmaAppearance:'clear'});let capCount=0;
 capVial.traverse(o=>{if(!o.isMesh)return;const colors=(Array.isArray(o.material)?o.material:[o.material]).map(m=>m.color?.getHexString());o.visible=/cap|knurl|closure/i.test(o.name)||colors.includes('f0c32c');if(o.visible)capCount++});if(!capCount)throw Error('V28 cap geometry missing');
 let caps=[];for(let i=0;i<data.boxes.length;i++){const bb=data.boxes[i],x=(colFor(bb)-2)*.14-cx,z=.17-rowFor(bb)*.14-cz,y=1.17-b.min.y;
 for(let coord of Object.keys(bb.slots)){let row=rows.indexOf(coord[0]),col=Number(coord.slice(1))-1;caps.push({matrix:matrix(x+(col-4)*pitch-vc.x,y+seat-vb.min.y,z+(row-4)*pitch-vc.z),id:i})}}
 stock.userData.hits.push(...repeatExact(capVial,caps,stock,'box'));seatMetrics={floorY:+seat.toFixed(4),topY:+(seat+vb.max.y-vb.min.y).toFixed(4),diameter:+vb.getSize(new T.Vector3()).x.toFixed(4),shelfOccupied:caps.length,capMeshes:capCount};
 if(seatMetrics.topY>.053||.01075>pitch-.0019||.0135>pitch)throw Error('Vial exceeds physical cryobox dimensions: '+JSON.stringify(seatMetrics));const pax=makePaxAssembly('rack');pax.group.name='PAXgene rack on Shelf 2';pax.group.position.set(.21,1.17-pax.rb.min.y,-.25);stock.add(pax.group);stock.userData.hits.push(...pax.hits);stock.userData.rackOnShelf2=true;stock.userData.rackTubeCount=16;if(stock)stock.visible=false;
}
function chooseBoxList(){let select=document.createElement('select');select.id='boxSelect';select.setAttribute('aria-label','Select box');let empty=document.createElement('option');empty.value='';empty.textContent='Select a cryobox to inspect';select.append(empty);for(let i=0;i<data.boxes.length;i++){const b=data.boxes[i],o=document.createElement('option');o.value=String(i);o.textContent=short(b)+' | '+b.name+' ('+Object.keys(b.slots).length+'/81)';select.append(o)}select.onchange=()=>{if(select.value!=='')openBox(Number(select.value))};sidebar.append(select)}
function syncFreezerNav(){let st=model.doorState();el('doorToggle').textContent=st.opened?'Close freezer':'Open freezer';el('innerDoor').hidden=!st.opened;el('innerDoor').value=String(st.slot);el('slideFreezerRack').hidden=!(st.opened&&st.slot===1);el('slideFreezerRack').textContent=st.pulled?'Return rack':'Slide rack'}
function ensureStock(){if(!stock)makeShelf()}
function restoreStockParent(){if(stock&&stock.parent!==freezer)freezer.attach(stock)}
function showOverview(){restoreStockParent();switchNav('overview');detail.visible=false;freezer.visible=true;if(stock)stock.visible=false;floor.visible=true;model.resetDoors(motion.matches,()=>fit(freezer,[.35,.2,1],false));el('hint').textContent='V72 freezer • select Shelf 2 to inspect recorded box maps';appendText('h2','Cryostorage overview');stats([['Boxes',17],['Mapped slots',1139],['Rack IDs',16]]);note('Dummy specimen identifiers. Shelf 2 is recorded; physical box ordering is proposed.');appendText('p','Open Shelf 2 to inspect cryoboxes and PAXgene rack. The tracker is not edited.');syncFreezerNav();fit(freezer,[.34,.19,1],true)}
function showShelf(){ensureStock();restoreStockParent();switchNav('shelf');detail.visible=false;freezer.visible=true;stock.visible=true;floor.visible=true;targets=stock.userData.hits;el('hint').textContent='Shelf 2 • cryoboxes + PAXgene rack (order proposed)';appendText('h2','2nd shelf · 17 cryoboxes + PAXgene rack');stats([['Normal',10],['Activated',7],['Empty slots',238]]);note('PAXgene rack on Shelf 2 as directed. Individual box and tube order remains proposed.');chooseBoxList();appendText('p','Tap a box or select its name. D = Discovery, V = Validation, N = Normal, A = Activated.');
 const final=()=>{syncFreezerNav();fit(stock,[-.09,.25,1],false,1.20)};
 if(!model.doorState().opened)model.toggleDoor(motion.matches,()=>model.selectInner(2,motion.matches,final));else model.selectInner(2,motion.matches,final);render()
}
function showLayout(){ensureStock();switchNav('layout');detail.visible=false;scene.attach(stock);stock.visible=true;freezer.visible=false;floor.visible=false;targets=stock.userData.hits;el('hint').textContent='Isolated shelf inspection · top view (proposed arrangement)';appendText('h2','Shelf 2 · top-view map including PAXgene');stats([['Boxes',17],['Mapped slots',1139],['Empty slots',238]]);note('Virtual isolated shelf for inspection. No physical location or movement is claimed.');chooseBoxList();appendText('p','Tap any labeled box to inspect the dummy specimen IDs.');fit(stock,[.005,1,.005],true,1.10)}
function clearDetail(){const g=new Set(),m=new Set(),t=new Set();detail.traverse(o=>{if(!o.isMesh)return;if(o.geometry)g.add(o.geometry);for(const a of [].concat(o.material||[])){m.add(a);for(const v of Object.values(a))if(v?.isTexture)t.add(v)}if(o.isInstancedMesh)o.dispose()});for(const c of [...detail.children])detail.remove(c);for(const x of g)x.dispose();for(const x of m)x.dispose();for(const x of t)x.dispose();detail.visible=true}
function slotSelect(coord){if(activeBox===null)return;const b=data.boxes[activeBox],v=b.slots[coord];selection=coord;const id=el('selectedID');if(id)id.textContent=v?coord+' · '+v:coord+' · empty';const cp=el('copyID');if(cp){cp.disabled=!v;cp.onclick=()=>{if(v)navigator.clipboard?.writeText(v).catch(()=>{})}}for(let n of document.querySelectorAll('.grid button'))n.classList.toggle('chosen',n.dataset.slot===coord)}
function openBox(index){if(!Number.isInteger(index)||!data.boxes[index])return;switchNav('box');activeBox=index;freezer.visible=false;if(stock)stock.visible=false;floor.visible=false;clearDetail();
 const b=data.boxes[index],box=createCryobox(T,{lidOpen:true});detail.add(box);if(typeof box.setLidPose==='function')box.setLidPose('removed');const vial=createCryovial(T,{capColor:0xf0c32c,filled:true,plasmaAppearance:'clear'}),bb=bounds(vial),center=bb.getCenter(new T.Vector3()),pitch=.124/9,seat=floorSeat(box);
 let placements=Object.keys(b.slots).map(coord=>{const row=rows.indexOf(coord[0]),col=Number(coord.slice(1))-1;return{matrix:matrix((col-4)*pitch-center.x,seat-bb.min.y,(row-4)*pitch-center.z),id:coord}});
 targets=repeatExact(vial,placements,detail,'vial');el('hint').textContent=b.name+' · lifted-box inspection';
 appendText('h2',b.name);stats([['Occupied',placements.length],['Empty',81-placements.length],['Slots',81]]);if(b.alias)note('Recorded physical label alias: '+b.alias);appendText('p','Select any slot to reveal its dummy specimen ID. Cap color and physical grid orientation are illustrative.');
 const grid=document.createElement('div');grid.className='grid';for(const r of rows)for(let c=1;c<=9;c++){const coord=r+c,o=document.createElement('button');o.dataset.slot=coord;o.textContent=coord;o.className=b.slots[coord]?'used':'empty';o.setAttribute('aria-label',coord+(b.slots[coord]?' '+b.slots[coord]:' empty'));o.onclick=()=>slotSelect(coord);grid.append(o)}sidebar.append(grid);let id=appendText('div','Select a slot','idbox');id.id='selectedID';let copy=document.createElement('button');copy.id='copyID';copy.textContent='Copy specimen ID';copy.disabled=true;sidebar.append(copy);fit(detail,[.08,1,.35],true,1.10)
}
function selectPax(index){
 const item=data.paxgene[index];if(!item)return;selection=index;
 const mapped=rackMap.find(h=>h.record?.index===index);
 el('selectedRack').textContent=item.specimenId+' · tube '+item.tubeId+' · '+(mapped?'Proposed '+mapped.slot:(item.location||'No recorded location'));
 if(rackHighlight){rackHighlight.visible=!!mapped;if(mapped)rackHighlight.position.set(mapped.x,mapped.topY+.001,mapped.z)}
 for(const button of sidebar.querySelectorAll('[data-pax]'))button.classList.toggle('active',Number(button.dataset.pax)===index);
 render()
}
function showRack(){
 switchNav('rack');activeBox=null;freezer.visible=false;if(stock)stock.visible=false;floor.visible=false;clearDetail();rackHighlight=null;
 const assembly=makePaxAssembly('pax');detail.add(assembly.group);rackMap=assembly.map;targets=assembly.hits;
 const unassigned=data.paxgene.map((x,index)=>({...x,index})).filter(x=>x.location!=='-80_TUBERACK');
 rackHighlight=new T.Mesh(new T.RingGeometry(.010,.012,48),new T.MeshBasicMaterial({color:0x17a9c8,side:T.DoubleSide,depthTest:false,transparent:true,opacity:.9}));rackHighlight.rotation.x=-Math.PI/2;rackHighlight.visible=false;rackHighlight.renderOrder=500;detail.add(rackHighlight);
 el('hint').textContent='PAXgene · 16 filled tubes in proposed rack positions';
 appendText('h2','PAXgene tube rack');stats([['Rack tubes',16],['Small holes',18],['Unlocated',10]]);
 note('Proposed hole assignment only. Shelf 2 placement confirmed by owner; individual tube holes are proposed. The ten unlocated tubes are not placed.');
 let val=appendText('div','Tap a tube or select its dummy ID','idbox');val.id='selectedRack';
 let list=document.createElement('div');list.className='list';let g=document.createElement('div');g.className='group';g.textContent='Proposed rack positions';list.append(g);
 for(const h of rackMap){if(!h.record)continue;let b=document.createElement('button');b.dataset.pax=h.record.index;b.textContent=h.slot+' · '+h.record.specimenId;b.onclick=()=>selectPax(h.record.index);list.append(b)}
 let e=document.createElement('div');e.className='group';e.textContent='Empty compatible positions: C5, C6';list.append(e);
 let u=document.createElement('div');u.className='group';u.textContent='Location unassigned';list.append(u);
 for(const x of unassigned){let b=document.createElement('button');b.dataset.pax=x.index;b.textContent=x.specimenId+' · unassigned';b.onclick=()=>selectPax(x.index);list.append(b)}
 sidebar.append(list);fit(detail,[.45,.65,1],true,1.11)
}
function closedView(fn){if(view!=='overview'&&view!=='shelf')showOverview();restoreStockParent();detail.visible=false;freezer.visible=true;if(stock)stock.visible=false;floor.visible=true;model.resetDoors(motion.matches,()=>{syncFreezerNav();fn()});syncFreezerNav()}
el('panelView').onclick=()=>closedView(()=>pose(new T.Vector3(-.16,1.28,.48),[0,0,1],Math.max(.94,.43/(Math.tan(20*Math.PI/180)*camera.aspect)),false));
el('rearView').onclick=()=>closedView(()=>fit(freezer,[-.08,.13,-1],false));
el('bottomView').onclick=()=>closedView(()=>{floor.visible=false;fit(freezer,[.5,-1,.6],false)});
el('doorToggle').onclick=()=>{restoreStockParent();if(!freezer.visible)showOverview();floor.visible=true;model.toggleDoor(motion.matches,()=>{if(!model.doorState().opened)if(stock)stock.visible=false;syncFreezerNav();fit(freezer,[.34,.19,1],false)});syncFreezerNav()};
el('innerDoor').onchange=()=>{let n=Number(el('innerDoor').value);if(n===2){showShelf();return}if(stock)stock.visible=false;model.selectInner(n,motion.matches,()=>{syncFreezerNav();fit(freezer,[-.1,.18,1],false)});syncFreezerNav()};
el('slideFreezerRack').onclick=()=>{model.slideRack(motion.matches,()=>fit(freezer,[-.12,.18,1],false));syncFreezerNav()};
el('overview').onclick=showOverview;el('shelf').onclick=showShelf;el('back').onclick=showShelf;el('rack').onclick=showRack;el('layout').onclick=showLayout;el('closer').onclick=()=>zoom(.84);el('farther').onclick=()=>zoom(1/.84);
function zoom(f){const off=camera.position.clone().sub(controls.target);pose(controls.target.clone(),off.normalize().toArray(),Math.max(.025,Math.min(12,off.length()*f)),true)}
let start=null;renderer.domElement.addEventListener('pointerdown',e=>start=[e.clientX,e.clientY]);renderer.domElement.addEventListener('pointerup',e=>{if(!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>5)return;const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(targets,false)[0];if(!hit)return;let id=hit.object.userData.lookup?hit.object.userData.lookup[hit.instanceId]:hit.object.userData.pick;if(hit.object.userData.kind==='box')openBox(id);else if(hit.object.userData.kind==='vial')slotSelect(id);else if(hit.object.userData.kind==='pax')selectPax(id);else if(hit.object.userData.kind==='rack')showRack()});
(async()=>{try{let res=await fetch('./data/inventory.json');if(!res.ok)throw Error('inventory unavailable');data=await res.json();if(data.boxes.length!==17||data.boxes.reduce((a,b)=>a+Object.keys(b.slots).length,0)!==1139)throw Error('inventory map mismatch');
 model=await loadFreezer(render);freezer=model.group;scene.add(freezer);resize();showOverview();el('status').hidden=true;
 window.inventoryPreview={renderer,scene,camera,controls,model,freezer,get stock(){return stock},data,get seatMetrics(){return seatMetrics},get performance(){return {renderCount,renderRequests}},get view(){return view},get activeBox(){return activeBox},showShelf,showLayout,openBox,showRack,slotSelect,selectPax,get rackMap(){return rackMap},get selection(){return selection}};
}catch(e){el('status').textContent='Prototype could not load: '+e.message;console.error(e)}})();
