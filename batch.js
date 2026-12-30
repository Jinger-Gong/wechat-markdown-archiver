"use strict";
const $=s=>document.getElementById(s);
const params=new URLSearchParams(location.search);
const single=params.has("tab");
const targetTab=Number(params.get("tab"));
const permission={origins:[wechatOrigin]};
const rows=[];
let busy=false,duplicates=0;
for (const id of ["mode","category","status"]) {
  if ([...$(id).options].some(o=>o.value===params.get(id))) $(id).value=params.get(id);
}
for (const id of ["text","pictures"]) $(id).checked=params.get(id)!=="false";
function config() {
  return {category:$("category").value,status:$("status").value,mode:$("mode").value,
    text:$("text").checked,pictures:$("pictures").checked,headings:params.get("headings")!=="false"};
}
function show(message,bad=false) {
  $("message").textContent=message;
  $("message").classList.toggle("error",bad);
}
function append(parent,tag,text="",cls="") {
  const x=document.createElement(tag);x.className=cls;x.textContent=text;parent.append(x);return x;
}
function ready(row) {return !!row.article && isDate(row.article.publishedAt);}
function selected() {return rows.filter(row=>ready(row)&&row.picked);}
function update() {
  const count=selected().length, n=rows.filter(ready).length;
  const fail=rows.filter(r=>r.error).length, undated=rows.filter(r=>r.article&&!ready(r)).length;
  $("all").checked=n>0 && count===n;
  $("all").indeterminate=count>0 && count<n;
  $("all").disabled=busy||!n;
  $("total").textContent=["已选 "+count+" / "+rows.length+" 篇",duplicates?"重复 "+duplicates+" 页":"",
    undated?"待补日期 "+undated+" 篇":"",fail?"未读取 "+fail+" 篇":""].filter(Boolean).join(" · ");
  $("save").disabled=$("folder").disabled=busy||!count;
  $("save").textContent=single?"保存 Markdown":"下载 ZIP（"+count+"）";
  $("retry").hidden=!fail;
  for(const key of ["refresh","retry","category","status","mode","text","pictures","authorize","direct"]) $(key).disabled=busy;
  $("text").disabled=$("pictures").disabled=busy||$("mode").value==="full";
  $("list").inert=busy;
}
function rowInfo(row) {
  const a=row.article;
  const blocks=row.blocks;
  const removed=blocks.filter(b=>b.omit || (b.reason && blockValue(b)!==b.original)).length;
  const count=(articleBody(blocks).match(/!\[/g)||[]).length;
  row.meta.textContent=(a.author||"公众号待核验")+" · "+(a.publishedAt||"请补填发布日期")+" · 保留 "+count+"/"+a.imageCount+" 张图 · 清理 "+removed+" 项";
  if(row.preview?.open) row.pre.textContent=articleBody(blocks);
}
function imagePreview(content,b) {
  for (const src of b.urls) {
    try {
      const u=new URL(src);
      if (u.protocol==="https:" && /(^|\.)q(?:pic|logo)\.cn$/.test(u.hostname)) {
        const img=append(content,"img");img.loading="lazy";img.alt="原图（预览可能受微信限制）";
        img.referrerPolicy="no-referrer";img.src=src;
      } else append(content,"span","图片 "+(b.id+1));
    } catch {append(content,"span","图片链接不可预览");}
  }

}
function renderRow(row) {
  const card=row.card;card.replaceChildren();row.preview=null;
  const line=append(card,"div","","line");
  const entry=append(line,"div","","entry");
  const pick=row.check=append(entry,"input");pick.type="checkbox";pick.checked=row.picked;pick.disabled=!ready(row);
  pick.setAttribute("aria-label","选择此文");
  pick.onchange=()=>{row.picked=pick.checked;update();};
  const main=append(entry,"div");
  append(main,"strong",row.article?.title||row.tab.title||"微信文章");
  if (!row.article) {
    append(main,"div",row.error||"等待读取…",row.error?"error":"meta");return;
  }
  row.meta=append(main,"div","","meta");
  const a=row.article;
  if (!ready(row) || row.manual) {
    const label=append(line,"label","发布日期");
    const input=append(label,"input");input.type="date";input.value=a.publishedAt;
    input.onchange=()=>{
      row.manual=true;
      a.publishedAt=input.value;row.picked=ready(row);pick.disabled=!ready(row);pick.checked=row.picked;
      rowInfo(row);update();
    };
  }
  const changes=row.blocks.filter(b=>b.reason);
  if(changes.length) {
    const d=append(card,"details");
    append(d,"summary","查看清理项（"+changes.length+"）· 勾选可恢复");
    const box=append(d,"div");
    d.ontoggle=()=>{
      if(!d.open||box.childElementCount) return;
      for(const b of changes) {
        const item=append(box,"div","","change");
        const lab=append(item,"label");
        const check=append(lab,"input");check.type="checkbox";check.checked=b.restore;
        lab.append("恢复 · "+b.reason);
        const content=append(item,"div",b.text||"");
        if (b.value) append(content,"p","保留："+b.value);
        imagePreview(content,b);
        check.onchange=()=>{b.restore=check.checked;rowInfo(row);};
      }
    };
  }
  const optional=row.blocks.filter(b=>!b.reason && !b.text && b.urls.length===1 && !b.original.trim().startsWith("|"));
  if(optional.length && $("mode").value!=="full") {
    const gallery=append(card,"details");
    append(gallery,"summary","检查独立配图（"+optional.length+"）· 可手动排除");
    const grid=append(gallery,"div","","gallery");
    gallery.ontoggle=()=>{
      if(!gallery.open||grid.childElementCount) return;
      for (const b of optional) {
        const tile=append(grid,"label");
        const picture=append(tile,"span");
        imagePreview(picture,b);
        const label=append(tile,"span");
        const omit=append(label,"input");omit.type="checkbox";omit.checked=!!b.omit;
        label.append(" 排除第 "+(optional.indexOf(b)+1)+" 张");
        omit.onchange=()=>{
          b.omit=omit.checked;
          if (!articleBody(row.blocks)) {
            b.omit=omit.checked=false;show("至少保留一段正文或一张图。",true);
          }
          rowInfo(row);
        };
      }
    };
  }
  const p=row.preview=append(card,"details");
  append(p,"summary","预览 Markdown 正文");
  row.pre=append(p,"pre");
  p.ontoggle=()=>{row.pre.textContent=p.open?articleBody(row.blocks):"";};
  rowInfo(row);
  if (single) p.open=true;
}
$("all").onchange=()=>{
  for (const row of rows) if (ready(row)) row.check.checked=row.picked=$("all").checked;
  update();
};
for (const id of ["mode","text","pictures"]) $(id).onchange=()=>{
  for(const row of rows) if(row.article) {
    const omitted=new Set(row.blocks.filter(b=>b.omit).map(b=>b.id));
    const restored=new Set(row.blocks.filter(b=>b.restore).map(b=>b.id));
    row.blocks=planArticle(row.article,config());
    for(const b of row.blocks) {
      b.restore=restored.has(b.id);
      b.omit=!b.reason && $("mode").value!=="full" && omitted.has(b.id);
    }
    renderRow(row);
  }
  update();show("已按当前选项重新整理，导出前可展开各篇查看。");
};
async function limited(task,ms=18000) {
  let timer;
  try {
    return await Promise.race([task,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error("读取超时，请在原页加载完成后重试")),ms);
    })]);
  } finally {clearTimeout(timer);}
}
async function processRow(row) {
  row.error="";
  // 同一链接在多个标签中打开时，优先读取正常加载的副本。
  for (const candidate of row.candidates) {
    try {
      const tab=await archiveAPI.tab(candidate.id);
      if (articleKey(tab.url)!==row.key) throw Error("原标签已切换，请重新扫描");
      const article=await limited(readArticle(tab,config()));
      if(single&&!article.publishedAt && isDate(params.get("date"))) article.publishedAt=params.get("date");
      const blocks=planArticle(article,config());
      Object.assign(row,{article,blocks,picked:isDate(article.publishedAt),error:""});break;
    } catch(e) {row.error=e.message || "无法读取，请检查原页";}
  }
  renderRow(row);
}

async function scan(retry=false) {
  if (busy) return;
  busy=true;update();show("检查可读取的标签页…");
  try {
    if (single ? !archiveAPI.preview : !archiveAPI.batch) {
      show(archiveAPI.notice,true);return;
    }
    if (!single && !await archiveAPI.contains(permission)) {
      $("grant").hidden=false;show("点击上方按钮允许读取微信站点。");return;
    }
    $("grant").hidden=true;
    if (!retry) {
      const tabs=single?[await archiveAPI.tab(targetTab)]:await archiveAPI.articles();
      const seen=new Map();
      rows.length=0;duplicates=0;$("list").replaceChildren();
      for (const tab of tabs) {
        if (!single && tab.incognito) continue;
        const key=articleKey(tab.url);
        if(!key) continue;
        if(seen.has(key)) {seen.get(key).candidates.push(tab);duplicates++;continue;}
        const row={tab,key,candidates:[tab],card:append($("list"),"article"),picked:false};
        rows.push(row);seen.set(key,row);renderRow(row);
      }
    }
    if(!rows.length){show("没有可读取的微信文章。请打开微信文章详情页，完成验证后重新扫描。",true);return;}
    const list=retry?rows.filter(r=>r.error):rows;
    let next=0,done=0;
    const bar=$("progress");bar.max=list.length;bar.value=0;bar.hidden=false;
    const worker=async()=>{
      while(next<list.length) {
        const row=list[next++];
        row.candidates.sort((a,b)=>Number(!!a.discarded)-Number(!!b.discarded));
        await processRow(row);
        bar.value=++done;show("已检查 "+done+" / "+list.length+" 篇");update();
      }
    };
    await Promise.all(Array.from({length:Math.min(3,list.length)},worker));
    const missing=rows.some(r=>!ready(r));
    show(missing?"请检查未读取或缺少发布日期的文章。也可直接保存已选部分。":
      "已就绪。可取消勾选、查看清理项或直接保存。",missing);
  } catch(e) {show("扫描失败："+e.message+(single?"。可回到正文直接下载。":"。请检查微信站点授权，或改用单篇下载。"),true);}
  finally {busy=false;$("progress").hidden=true;update();}
}
async function save(folder) {
  if (busy) return;
  const list=selected();if(!list.length)return;
  busy=true;update();show("正在准备导出…");
  let saved=0,destination="";
  try {
    const now=new Date();
    const name="微信文章-"+dateNow()+"-"+[now.getHours(),now.getMinutes(),now.getSeconds()].map(x=>String(x).padStart(2,"0")).join("")+"-"+list.length+"篇";
    const used=new Set();
    const files=list.map(r=>makeFile(r,config(),used));
    if (folder) {
      const parent=await window.showDirectoryPicker({mode:"readwrite"});
      const dir=await newDirectory(parent,name);
      destination=dir.name;
      for (const f of files) {
        // 新建独立批次目录，碰到同名文件则停止，绝不替换已有笔记。
        try {await dir.getFileHandle(f.name);throw Error("已有同名文件："+f.name);}
        catch(e) {if (e.name!=="NotFoundError") throw e;}
        await writeFile(await dir.getFileHandle(f.name,{create:true}),f.content);
        show("已写入 "+(++saved)+" / "+files.length+" 篇");
      }
      show("已保存 "+saved+" 篇到所选位置的「"+destination+"」文件夹。");
    } else {
      const filename=single?files[0].name:name+".zip";
      const blob=single?new Blob([files[0].content],{type:"text/markdown;charset=utf-8"}):zipFiles(files);
      if (archiveAPI.picker && !$("direct").checked) {
        const handle=await window.showSaveFilePicker({suggestedName:filename});
        await writeFile(handle,blob);
        show("已保存 "+files.length+" 篇 · "+handle.name);
      } else {
        blobDownload(blob,filename);
        show("已请求浏览器下载 "+filename+"，请在下载记录中确认。");
      }
    }
  } catch(e) {
    const note=saved?"已写入 "+saved+" 篇，位于「"+destination+"」。":"";
    const help=folder ? "可改用「下载 ZIP」。" :
      archiveAPI.picker && !$("direct").checked ? "可勾选「使用浏览器下载」后重试。" : "请查看浏览器下载记录或换个保存位置。";
    show(note+(e.name==="AbortError"?"已取消保存。":"保存失败："+e.message+"。"+help),true);
  } finally {busy=false;update();}
}
$("authorize").onclick=async()=>{
  try {
    if (await archiveAPI.request(permission)) await scan();
    else show("未获得微信站点权限，仍能在原页使用单篇下载。",true);
  } catch(e) {show("批量授权失败："+e.message+"。可在原文页使用单篇下载。",true);}
};
$("refresh").onclick=()=>scan();
$("retry").onclick=()=>scan(true);
$("folder").onclick=()=>save(true);
$("save").onclick=()=>save(false);
$("folder").hidden=single||!archiveAPI.folder;
$("directLabel").hidden=!archiveAPI.picker;
function saveHint() {
  const kind=single?"Markdown":"ZIP";
  $("saveHint").textContent=(!single&&!archiveAPI.folder?"当前环境不提供文件夹选择器。":"")+
    (archiveAPI.picker&&!$("direct").checked ? "若无法选择保存位置，勾选「使用浏览器下载」可直接下载 "+kind+"。"
      : kind+" 将交给浏览器下载，请在下载记录中确认。");
}
$("direct").onchange=saveHint;
saveHint();
if(single) {
  $("title").textContent="单篇预览";$("scope").textContent="仅预览刚才打开的微信文章，不读取其他标签页。";
}
scan();
