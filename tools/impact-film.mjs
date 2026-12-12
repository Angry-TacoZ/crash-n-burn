// Fixed-tick paired recordings. Both versions load the same GLBs and lighting.
// Separate controlled skin loads from mount loads so folds stay visible before release.
import fs from 'node:fs';
import {execFileSync,spawnSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';
const [url='http://127.0.0.1:5175',out='output/paired-final']=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
fs.mkdirSync('output/control13',{recursive:true});
const input=execFileSync('git',['archive','13ce288','src'],{maxBuffer:20000000});
if(spawnSync('tar',['-x','-C','output/control13'],{input}).status)throw Error('archive failed');
const browser=await chromium.launch({channel:'chromium'});
try {
  const page=await browser.newPage({viewport:{width:1440,height:450}});
  await page.route('**/__film',r=>r.fulfill({contentType:'text/html',body:'<style>*{margin:0}canvas{width:720px;height:406px}</style>'}));
  await page.goto(url+'/__film');
  await page.evaluate(async()=>{
    const screen=document.createElement('canvas');screen.width=1440;screen.height=450;
    const ctx=screen.getContext('2d');
    const builds=[];
    for(const path of ['/output/control13/src','/src']){
      const {View}=await import(path+'/view.js'),{loadBodies}=await import(path+'/vehicles.js');
      const race=await import(path+'/race.js');
      await race.readyPhysics;
      const canvas=document.body.appendChild(document.createElement('canvas'));
      const view=new View(canvas,await loadBodies());
      builds.push({view,canvas,...race,...await import(path+'/circuits.js'),...await import(path+'/panels.js'),...await import(path+'/ground.js')});
    }
    window.draw=(model,kind,frame)=>{
      ctx.fillStyle='#15191e';ctx.fillRect(0,0,1440,450);
      for(const [index,b] of builds.entries()){
        const {view,canvas,Race,circuits,panelSpecs,stressPart,shedPanel,chassisPose}=b;
        if(frame===0){
          b.race?.dispose();b.race=new Race(circuits[1],model);
          b.race.place(b.race.player,71,0,0);
          for(const c of b.race.cars)if(c!==b.race.player)c.collider.setEnabled(false);
          if(b.loose)view.garage.remove(b.loose);
          b.loose=null;view.selectModel(model);view.render();
        }
        const race=b.race,c=race.player,car=view.showcar,corner=kind==='corner';
        const key=({front:'hood',rear:'tail',side:'doorL',corner:'nose'})[kind];
        const anchor=chassisPose(race.track,c),q=anchor.rotation.clone().invert();
        const origin=car.position.clone().set(c.x,anchor.y,c.z);
        for(let step=0;step<4;step++){
          const tick=frame*4+step;
          if(tick>=20 && tick<=170 && (tick-20)%30===0){
            const n=(tick-20)/30;
            const speed=[9,12,16,20,26,31][n];
            const s=n%2?-1:1;
            const hit=({front:[0,.5,2.2,0,-1],rear:[0,.5,-2.2,0,1],side:[1,.48,0,-1,0],corner:[s,.5,1.6,-s*.7,-.7]})[kind];
            c.cage.hit(...hit,speed);
            if(b.updateTireMounts)b.updateTireMounts(c);
            else{
              const {skinWeights}=b;
              c.tires.forEach((t,i)=>{
                t.mount.fill(0);
                for(const [node,w] of skinWeights(...panelSpecs['wheel'+i].center))
                  for(let k=0;k<3;k++)t.mount[k]+=w*c.cage.frameOffset[node+k];
              });
            }
            if(stressPart(c,key,.84*panelSpecs[key].strength)){
              c.lostParts.add(key);race.debris.push(shedPanel(c,key,{x:1,speed:10},race.track));
              car.userData.updateDamage(c.cage,c.releasedOffsets);
              b.loose=car.userData.panels.get(key);view.garage.add(b.loose);
            }
          }
          c.cage.step(1/60);
          if(b.loose)race.stepContacts();
        }
        car.userData.updateDamage(c.cage,c.releasedOffsets);
        car.userData.updatePanelMounts(c);car.userData.updateWheels(0,0,c);
        if(b.loose){
          const part=race.debris[0];
          b.loose.position.copy(part.position).sub(origin).applyQuaternion(q);
          b.loose.quaternion.copy(q).multiply(part.orient);
        }
        view.camera.position.set(kind==='side'?7:5,2.7,kind==='rear'?-5:kind==='side'?1:5);
        view.camera.lookAt(0,.7,0);view.camera.fov=29;view.camera.updateProjectionMatrix();
        view.renderer.render(view.garage,view.camera);
        ctx.drawImage(canvas,index*720,44,720,406);
        ctx.fillStyle='#eeeeeb';ctx.font='bold 19px sans-serif';
        ctx.fillText((index?'Revised':'13ce288')+'   /   '+c.spec.name+'   /   '+kind+'   /   hit '+Math.min(6,Math.floor((frame*4+10)/30)),index*720+18,29);
      }
      return screen.toDataURL('image/jpeg',.93).split(',')[1];
    };
    for(const [i,b] of builds.entries())b.skinWeights=(await import((i?'/src':'/output/control13/src')+'/softbody.js')).skinWeights;
  });
  for(const [model,name] of ['kestrel','vector','hauler'].entries()){
    const proc=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','15','-vcodec','mjpeg','-i','-','-c:v','libx264','-threads','4','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart',out+'/'+name+'.mp4'],{stdio:['pipe','ignore','inherit']});
    const done=once(proc,'close');
    try{
      for(const kind of ['front','rear','side','corner']){
        for(let frame=0;frame<60;frame++){
          const bytes=Buffer.from(await page.evaluate(args=>window.draw(...args),[model,kind,frame]),'base64');
          if(!proc.stdin.write(bytes))await once(proc.stdin,'drain');
          if([11,40,54].includes(frame))fs.writeFileSync(out+'/'+name+'-'+kind+'-'+frame+'.jpg',bytes);
        }
        console.log(name,kind);
      }
    }finally{proc.stdin.end();}
    if((await done)[0])throw Error('ffmpeg failed');
  }
}finally{await browser.close();}
