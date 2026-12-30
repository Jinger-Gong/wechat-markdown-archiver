"use strict";
// 标准 ZIP (STORE)；不依赖网络或外部压缩库。每个条目仅为 UTF-8 Markdown。
function zipFiles(files) {
  const bytes=new TextEncoder();
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let bit=0;bit<8;bit++) n=(n>>>1)^((n&1)?0xedb88320:0);
    return n>>>0;
  });
  const crc32=data=>{
    let sum=0xffffffff;
    for(const b of data) sum=(sum>>>8)^crcTable[(sum^b)&255];
    return (sum^0xffffffff)>>>0;
  };
  function header(size,values) {
    const a=new Uint8Array(size), v=new DataView(a.buffer);
    for (const [offset,width,n] of values) {
      if (width===4) v.setUint32(offset,n,true);
      else v.setUint16(offset,n,true);
    }
    return a;
  }
  const now=new Date(), time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1);
  const day=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
  const entries=[],central=[];
  let offset=0,length=0;
  if (!files.length || files.length>=65535) throw Error("请选取 1 至 65534 篇文章");
  for (const f of files) {
    const name=bytes.encode(f.name), data=bytes.encode(f.content);
    const n=data.length, m=name.length;
    if (m>65535 || offset+n+length+2*m+98>=0xffffffff) throw Error("文件过大，请分批导出");
    const attrs=[[4,2,20],[6,2,0x800],[10,2,time],[12,2,day],[14,4,crc32(data)],[18,4,n],[22,4,n],[26,2,m]];
    entries.push(header(30,[[0,4,0x04034b50],...attrs]),name,data);
    central.push(header(46,[[0,4,0x02014b50],[4,2,20],...attrs.map(([i,w,v])=>[i+2,w,v]),[42,4,offset]]),name);
    offset+=30+n+m;
    length+=46+m;
  }
  const end=header(22,[[0,4,0x06054b50],[8,2,files.length],[10,2,files.length],[12,4,length],[16,4,offset]]);
  return new Blob([...entries,...central,end],{type:"application/zip"});
}
async function writeFile(handle,data) {
  const writer=await handle.createWritable();
  try {await writer.write(data);await writer.close();}
  catch(e) {await writer.abort().catch(()=>{});throw e;}
}
function blobDownload(blob,name) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=name;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
async function newDirectory(parent,base) {
  for(let n=1;n<=1000;n++) {
    const name=n===1?base:base+" ("+n+")";
    try {await parent.getDirectoryHandle(name);}
    catch(e) {
      if (e.name==="NotFoundError") return await parent.getDirectoryHandle(name,{create:true});
      if (e.name!=="TypeMismatchError") throw e;
    }
  }
  throw Error("同名文件夹过多，请另选目录");
}
