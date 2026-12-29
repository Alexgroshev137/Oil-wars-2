import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
const OW=globalThis.OW, host=document.querySelector('#view');
const scene=new THREE.Scene();scene.background=new THREE.Color('#24465a');scene.fog=new THREE.Fog('#24465a',38,100);
const camera=new THREE.OrthographicCamera(-18,18,12,-12,.1,180);camera.position.set(24,34,28);camera.lookAt(0,0,0);
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.35));renderer.shadowMap.enabled=false;renderer.outputColorSpace=THREE.SRGBColorSpace;host.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xe4f0ff,0x59644b,2.1));const sun=new THREE.DirectionalLight(0xffedcf,2.2);sun.position.set(-15,30,12);scene.add(sun);
const root=new THREE.Group();scene.add(root);const ray=new THREE.Raycaster(),pointer=new THREE.Vector2(),meshes=[];let state=null,selected=null,mode='move',strength=1,drag=null,zoom=1;
const colors=['#d85c55','#3e9bc3','#d0a43b','#8b65b5','#5b9b61','#d17aab','#6eabb0','#b17d52','#8398d0','#9caa4a'];
const mat=(c)=>new THREE.MeshStandardMaterial({color:c,roughness:.92});
const hexGeo=new THREE.CylinderGeometry(1,1,.28,6,1,false);hexGeo.rotateY(Math.PI/6);
function pos(q,r){return {x:Math.sqrt(3)*(q+r/2),z:1.5*r}}
function clear(){while(root.children.length){const o=root.children[root.children.length-1];root.remove(o);if(o.geometry&&o.geometry!==hexGeo)o.geometry.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose()}meshes.length=0}
function ownerColor(c){if(c.owner<0)return '#71836b';return state.players[c.owner]?.color||colors[c.owner%colors.length]}
function draw(){
 if(!state)return;clear();
 for(const key of state.cellList){const c=state.cells[key], [q,r]=key.split(',').map(Number),p=pos(q,r);
  const base=new THREE.Mesh(hexGeo,mat(ownerColor(c)));base.position.set(p.x,-.14,p.z);base.userData.key=key;base.receiveShadow=true;root.add(base);meshes.push(base);
  const top=new THREE.Mesh(new THREE.CylinderGeometry(.965,.965,.055,6),mat(c.oil?'#b68b2d':(c.owner<0?'#82936e':ownerColor(c))));top.position.set(p.x,.025,p.z);top.userData.key=key;root.add(top);meshes.push(top);
  if(c.oil){const rig=new THREE.Group();const stem=new THREE.Mesh(new THREE.CylinderGeometry(.045,.07,.8,5),mat('#252c30'));stem.position.y=.48;rig.add(stem);const beam=new THREE.Mesh(new THREE.BoxGeometry(.8,.07,.08),mat('#252c30'));beam.position.set(.1,.83,0);rig.add(beam);rig.position.set(p.x,0,p.z);root.add(rig)}
  if(c.terrain==='mountain'||c.type==='cliff'||c.obstacle){const m=new THREE.Mesh(new THREE.ConeGeometry(.72,1.35,6),mat('#858b87'));m.position.set(p.x,.68,p.z);root.add(m)}
  if(c.tower){const t=new THREE.Mesh(new THREE.BoxGeometry(.42,.9,.42),mat('#d1c5a5'));t.position.set(p.x,.48,p.z);root.add(t)}
  if((state.capitals||[]).some(x=>x.key===key)){const b=new THREE.Mesh(new THREE.BoxGeometry(.85,.65,.85),mat('#c4b79c'));b.position.set(p.x,.36,p.z);root.add(b);const roof=new THREE.Mesh(new THREE.ConeGeometry(.7,.5,4),mat('#a84d3e'));roof.position.set(p.x,.94,p.z);root.add(roof)}
  if(c.army){const a=c.army, own=a.owner===0, col=state.players[a.owner]?.color||'#eee';const unit=new THREE.Group();unit.position.set(p.x,0,p.z);unit.userData.own=own;unit.userData.phase=(Math.abs(q*17+r*31)%19)/19*Math.PI*2;const body=new THREE.Mesh(new THREE.CapsuleGeometry(own?.23:.19,own?.48:.42,3,7),mat(own?'#f4d34f':col));body.position.y=.57;unit.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.17,10,8),mat('#d6ae88'));head.position.y=1.03;unit.add(head);if(own){const marker=new THREE.Mesh(new THREE.ConeGeometry(.19,.32,4),mat('#fff0a0'));marker.position.set(0,1.35,0);marker.rotation.y=Math.PI/4;unit.add(marker)}const ring=new THREE.Mesh(new THREE.TorusGeometry(own?.49:.38,own?.075:.045,6,20),mat(own?'#fff16a':(a.moved?'#666d70':'#d7d1b4')));ring.rotation.x=-Math.PI/2;ring.position.y=.09;unit.add(ring);unit.traverse(o=>{if(o.isMesh)o.userData.unit=true});root.add(unit)}
 }
 if(selected){const [q,r]=selected.split(',').map(Number),p=pos(q,r);const ring=new THREE.Mesh(new THREE.TorusGeometry(1.02,.06,6,6),mat('#fff2a1'));ring.rotation.x=-Math.PI/2;ring.position.set(p.x,.12,p.z);root.add(ring)}
 updateStats();
}
function updateStats(){const mine=state.cellList.filter(k=>state.cells[k].owner===0).length;document.querySelector('#stats').textContent=`Раунд ${state.round} · ${Math.floor(OW.economyOf(state,0).gold||state.players[0].gold)} 🪙 · ${mine} провинций`;document.querySelector('#status').textContent=selected?`Выбрано ${selected} · ${state.cells[selected]?.army?`армия ${state.cells[selected].army.str}`:'провинция'}`:'Кликните по своей армии, затем по клетке назначения.'}
function resize(){const w=host.clientWidth,h=host.clientHeight,half=17/zoom;camera.left=-half*w/h;camera.right=half*w/h;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();renderer.setSize(w,h,false)}window.addEventListener('resize',resize);resize();
const target=new THREE.Vector3();function cameraUpdate(){const a=16/zoom,asp=host.clientWidth/host.clientHeight;camera.left=-a*asp;camera.right=a*asp;camera.top=a;camera.bottom=-a;camera.position.set(target.x+24,target.y+34,target.z+28);camera.lookAt(target);camera.updateProjectionMatrix()}cameraUpdate();
function pick(e){const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-((e.clientY-rect.top)/rect.height)*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(meshes,false)[0];return hit?.object.userData.key||null}
renderer.domElement.addEventListener('pointerdown',e=>{renderer.domElement.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,moved:false}});
renderer.domElement.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;if(drag.moved){camera.updateMatrixWorld(true);const right=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,0);const up=new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld,1);right.y=0;up.y=0;right.normalize();up.normalize();const scale=32/zoom/host.clientHeight;target.addScaledVector(right,-dx*scale);target.addScaledVector(up,dy*scale);cameraUpdate()}drag.x=e.clientX;drag.y=e.clientY});
renderer.domElement.addEventListener('pointerup',e=>{if(!drag)return;if(!drag.moved){const key=pick(e);if(key)handleCell(key)}drag=null});
renderer.domElement.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.55,Math.min(2.5,zoom*(e.deltaY<0?1.1:.9)));cameraUpdate()},{passive:false});
let pinch=0;renderer.domElement.addEventListener('touchmove',e=>{if(e.touches.length===2){e.preventDefault();const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);if(pinch)zoom=Math.max(.55,Math.min(2.5,zoom*d/pinch));pinch=d;cameraUpdate()}},{passive:false});renderer.domElement.addEventListener('touchend',()=>pinch=0);
function say(t){document.querySelector('#status').textContent=t}
function handleCell(key){
 const c=state.cells[key];
 if(selected&&state.cells[selected]?.army?.owner===0&&selected!==key){const res=OW.actions.move(state,selected,key);if(res.ok){selected=key;draw();say('Ход выполнен.')}else say(res.msg);return}
 if(mode==='hire'){const res=OW.actions.deployUnit(state,key,0,strength);say(res.ok?'Войско нанято.':res.msg);if(res.ok){mode='move';document.querySelector('#hire').textContent='Найм: крестьянин';}draw();return}
 selected=key;draw();
}
function newGame(){state=OW.newGame();OW.state=state;selected=null;mode='move';draw();say('Партия создана. Выберите свою армию или включите найм.')}
document.querySelector('#new').addEventListener('click',newGame);
document.querySelector('#hire').addEventListener('click',()=>{mode=mode==='hire'?'move':'hire';strength=strength%4+1;document.querySelector('#hire').textContent=mode==='hire'?`Найм: ${OW.UNITS[strength].name}`:'Найм: крестьянин';say(mode==='hire'?'Выберите свою провинцию для найма или соседнюю для атаки.':'Режим найма выключен.')});
document.querySelector('#end').addEventListener('click',()=>{if(!state)return;try{OW.endTurn(state);OW.state=state;selected=null;draw();say(state.phase==='over'?'Партия завершена.':'Ход завершён.')}catch(e){console.error(e);say('Ошибка завершения хода: '+e.message)}});
newGame();const clock=new THREE.Clock();function animate(){requestAnimationFrame(animate);const t=clock.getElapsedTime();for(const obj of root.children){if(obj.userData.own){const phase=obj.userData.phase||0;obj.position.y=.12+.24*(.5+.5*Math.sin(t*5+phase));obj.rotation.y=.07*Math.sin(t*2.5+phase)}}renderer.render(scene,camera)}animate();
