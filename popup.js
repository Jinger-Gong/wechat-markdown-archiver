const $ = (selector) => document.querySelector(selector);

function setMessage(text, isError = false) {
  const message = $("#message");
  message.textContent = text;
  message.classList.toggle("error", isError);
}


$("#batch").disabled=!archiveAPI.batch;
$("#preview").disabled=!archiveAPI.preview;
$("#exportButton").disabled=!archiveAPI.single;
$("#compatNotice").textContent=archiveAPI.notice;
$("#compatNotice").hidden=!archiveAPI.notice;
$("#compatDetails").textContent=archiveAPI.notice || "已检测到单篇和批量接口。仅扫描本浏览器同一用户配置的普通窗口。"
  + (archiveAPI.folder ? "可尝试保存到文件夹。" : "未提供文件夹选择器，请下载 ZIP。");

function options() {
  return {
    mode:$("#mode").value, category:$("#category").value,status:$("#status").value,
    text:$("#trimTail").checked,pictures:$("#removeDecorative").checked,headings:$("#recognizeHeadings").checked
  };
}
$("#mode").onchange=()=>{
  $("#trimTail").disabled=$("#removeDecorative").disabled=$("#mode").value==="full";
};
async function launch(single) {
  try {
    const args=new URLSearchParams(options());
    if (single) {
      const tab=await archiveAPI.currentTab();
      if (!articleKey(tab?.url)) throw Error("请先打开一篇微信文章");
      args.set("tab",String(tab.id));
      if ($("#manualDate").value) args.set("date",$("#manualDate").value);
    }
    await archiveAPI.open("batch.html?"+args);
  } catch (e) {setMessage(e.message,true);}
}
$("#batch").onclick=()=>launch(false);
$("#preview").onclick=()=>launch(true);
$("#exportButton").onclick=async()=>{
  const button=$("#exportButton");
  button.disabled=true;
  setMessage("正在读取当前文章…");
  try {
    const tab=await archiveAPI.currentTab();
    const config=options();
    const article=await readArticle(tab,config);
    article.publishedAt=article.publishedAt || $("#manualDate").value;
    const blocks=planArticle(article,config);
    const {name:filename,content:markdown}=makeFile({article,blocks},config);
    const downloadResults = await archiveAPI.execute({
      target: { tabId: tab.id },
      func: (content, downloadName, originalURL) => {
        if (location.href !== originalURL) return false;
        const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = blobUrl;
        link.download = downloadName;
        link.style.display = "none";
        document.body.appendChild(link);
        link.click();
        window.setTimeout(() => {
          URL.revokeObjectURL(blobUrl);
          link.remove();
        }, 1500);
        return true;
      },
      args: [markdown, filename, article.url]
    });
    if (!downloadResults?.[0]?.result) throw new Error("原页已切换或下载未启动，请回到文章，使用预览页保存。");

    setMessage("已发起下载："+filename+"，清理 "+blocks.filter(b=>b.reason).length+" 项。");
  } catch(e) {setMessage(e.message,true);}
  finally {button.disabled=false;}
};
