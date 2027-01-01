// Geometry checks with generated pages and four colour marks. No server or ECG required.
// node tests/photo-geometry.test.mjs [app directory or JS snippet]
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=process.argv[2]||fileURLToPath(new URL("..",import.meta.url));
const html=fs.readFileSync(fs.statSync(root).isDirectory()?path.join(root,"index.html"):root,"utf8");
const geometry=html.match(/\/\/ ECG preview geometry start[\s\S]*?\/\/ ECG preview geometry end/);
assert.ok(geometry,"Missing photo geometry helper");
const browser=await chromium.launch();
try {
  const page=await browser.newPage();
  await page.addScriptTag({content:geometry[0]});
  const passed=await page.evaluate(async()=>{
    const tests=[],check=(test,name)=>{if(!test)throw Error(name);tests.push(name)};
    const W=640,H=400;
    const rect=[[64,60],[576,60],[576,340],[64,340]];
    const skew=[[80,42],[550,65],[600,335],[49,350]];
    const lean=[[108,24],[574,87],[545,355],[79,292]];
    const norm=p=>p.map(([x,y])=>[x/W,y/H]);
    const colors=["#d92222","#149e28","#3227cc","#ea9b23"];
    async function input(points,bg="#222",fg="#f9ebde"){
      const c=document.createElement("canvas");c.width=W;c.height=H;const g=c.getContext("2d");
      g.fillStyle=bg;g.fillRect(0,0,W,H);
      if(points){
        g.beginPath();points.forEach(([x,y])=>g.lineTo(x,y));g.closePath();g.fillStyle=fg;g.fill();
        points.forEach(([x,y],i)=>{
          g.fillStyle=colors[i];g.beginPath();g.arc(x,y,9,0,2*Math.PI);g.fill();
        });
      }
      const im=new Image();im.src=c.toDataURL();await im.decode();return im;
    }
    async function unpack(res){
      if(!(res.blob instanceof Blob)||res.blob.type!=="image/jpeg")throw Error("Missing JPEG "+JSON.stringify(res));
      const b=await createImageBitmap(res.blob);
      const c=document.createElement("canvas");c.width=b.width;c.height=b.height;
      const g=c.getContext("2d");g.drawImage(b,0,0);b.close();
      return {w:c.width,h:c.height,color:(x,y)=>{
        const [r,q,t]=g.getImageData(Math.floor(x),Math.floor(y),1,1).data;
        return q>r+40&&q>t+40?1:t>q+60&&t>r+60?2:r>q+30&&q>t+50?3:r>q+60&&r>t+60?0:-1;
      }};
    }
    const fn=window.__ecgRectify,raw=await input(rect),original=raw.src;
    const noEdges=await input(rect,"#f9ebde"),empty=await input(null,"#fff");
    const keep=await fn(noEdges,0,null);
    check(!keep.blob&&keep.kind==="original","No rotation or supporting edges keeps original");
    const flat=await fn(empty,0,null);
    check(!flat.blob&&/glare/i.test(flat.caution)&&/blur/i.test(flat.caution),"Blank page warns about glare and low detail");
    for(const angle of [90,180,270,-90,17.5]){
      const r=await fn(noEdges,angle,null),out=await unpack(r),a=angle*Math.PI/180;
      const C=Math.cos(a),S=Math.sin(a);
      check(r.kind==="rotated"&&out.w===Math.ceil(W*Math.abs(C)+H*Math.abs(S)-1e-8)&&out.h===Math.ceil(W*Math.abs(S)+H*Math.abs(C)-1e-8),"Full size at "+angle+" degrees");
      check(rect.every(([x,y],i)=>out.color(out.w/2+(x-W/2)*C-(y-H/2)*S,out.h/2+(x-W/2)*S+(y-H/2)*C)===i),"Corner positions at "+angle+" degrees");
    }
    for(const [pts,auto,turn,name] of [[rect,false,0,"crop"],[lean,true,0,"auto deskew"],[skew,false,0,"perspective"],[skew,true,90,"perspective plus turn"]]){
      const r=await fn(await input(pts),turn,auto?null:norm(pts)),out=await unpack(r);
      const pad=Math.round(Math.min(out.w,out.h)*.05/1.1);
      const coords=[[pad,pad],[out.w-pad,pad],[out.w-pad,out.h-pad],[pad,out.h-pad]];
      check(r.kind==="straightened"&&out.w*out.h<W*H&&pad>9&&/original/i.test(r.caution),"Validated "+name+" with margin and review warning");
      check(coords.every(([x,y],i)=>out.color(x,y)===(i+4-turn/90)%4),"Correct corner order for "+name);
    }
    const cases=[[...rect].reverse(),[rect[0],rect[2],rect[1],rect[3]],[rect[0],rect[0],rect[2],rect[3]],[[0,0],[W,0],[W,H],[0,H]],[[90,90],[150,90],[150,150],[90,150]],[[140,30],[580,30],[590,390],[530,390]]];
    for(const [i,corners] of [...cases.map(norm),[[NaN,0],[1,0],[1,1],[0,1]],[],[[-.5,0],[1,0],[1,1],[0,1]]].entries()){
      const r=await fn(raw,0,corners);
      check(!r.blob&&r.kind==="original"&&r.caution.includes("uncertain"),"Reject unsafe quadrilateral "+(i+1));
    }
    const low=await fn(await input(rect,"#eddfcf"),0,norm(rect));
    check(!low.blob&&low.caution.includes("uncertain"),"Decline low-contrast corner suggestion");
    const sheet=document.createElement("canvas");sheet.width=W;sheet.height=H;
    const ctx=sheet.getContext("2d");ctx.drawImage(raw,0,0);ctx.fillStyle="#eee";ctx.fillRect(80,2,450,24);
    const extra=await fn(sheet,0,norm(rect));
    check(!extra.blob&&extra.caution.includes("uncertain"),"Do not discard a second visible area of paper");
    const many=await Promise.all([fn(noEdges,270,null),fn(noEdges,0,null),fn(raw,180,norm(rect))]);
    check(many.map(x=>x.kind).join()==="rotated,original,straightened"&&(await unpack(many[0])).w===H&&(await unpack(many[2])).w>H,"Keep three simultaneous corrections independent");
    const invalid=await fn(raw,90,norm(cases[0]));
    check(invalid.kind==="rotated"&&(await unpack(invalid)).w===H&&invalid.caution.includes("uncertain"),"Questionable crop never changes a requested quarter turn");
    const blank=await fn(raw,NaN,null);
    check(!blank.blob&&!!blank.caution&&raw.src===original,"Preserve original on invalid rotation");
    return tests;
  });
  console.log("PASS",passed.length,"synthetic photo checks");
}finally{await browser.close()}
