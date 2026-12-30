const $ = (selector) => document.querySelector(selector);

function setMessage(text, isError = false) {
  const message = $("#message");
  message.textContent = text;
  message.classList.toggle("error", isError);
}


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
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      if (!articleKey(tab?.url)) throw Error("请先打开一篇微信文章");
      args.set("tab",String(tab.id));
      if ($("#manualDate").value) args.set("date",$("#manualDate").value);
    }
    await chrome.tabs.create({url:chrome.runtime.getURL("batch.html")+"?"+args});
  } catch (e) {setMessage(e.message,true);}
}
$("#batch").onclick=()=>launch(false);
$("#preview").onclick=()=>launch(true);
$("#exportButton").onclick=async()=>{
  const button=$("#exportButton");
  button.disabled=true;
  setMessage("正在读取当前文章…");
  try {
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const config=options();
    const article=await readArticle(tab,config);
    article.publishedAt=article.publishedAt || $("#manualDate").value;
    const blocks=planArticle(article,config);
    const {name:filename,content:markdown}=makeFile({article,blocks},config);
    const downloadResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (content, downloadName) => {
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
      args: [markdown, filename]
    });
    if (!downloadResults?.[0]?.result) throw new Error("浏览器未能启动下载，请刷新文章后重试。");

    setMessage("已发起下载："+filename+"，清理 "+blocks.filter(b=>b.reason).length+" 项。");
  } catch(e) {setMessage(e.message,true);}
  finally {button.disabled=false;}
};
