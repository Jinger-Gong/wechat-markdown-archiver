"use strict";
// 只处理微信文章详情页，短链接按文章 ID，长链接按公众号、消息和文章序号去重。
const wechatOrigin = "https://mp.weixin.qq.com/*";
function articleKey(link) {
  try {
    const url = new URL(link);
    if (url.origin !== "https://mp.weixin.qq.com") return "";
    const slug = url.pathname.match(/^\/s\/([\w-]+)\/?$/);
    if (slug) return "s/" + slug[1];
    if (!/^\/s\/?$/.test(url.pathname)) return "";
    const [biz,mid,idx,sn] = ["__biz","mid","idx","sn"].map(key=>url.searchParams.get(key));
    if (biz && mid && idx) return JSON.stringify([biz,mid,idx]);
    return sn ? "sn/"+sn : "";
  } catch {return "";}
}

async function readArticle(tab,options) {
  if (!articleKey(tab.url)) throw Error("请先打开微信文章详情页");
  if (tab.discarded || tab.status === "loading") throw Error("标签页未加载，请切到原页，加载完成后重试");
  const [{result} = {}] = await chrome.scripting.executeScript({
    target:{tabId:tab.id}, func:extractArticle, args:[{recognizeHeadings:options.headings}]
  });
  if (!result?.ok) throw Error(result?.error || "无法读取，请检查文章是否已正常打开");
  if (articleKey(result.url)!==articleKey(tab.url)) throw Error("页面已切换，请重新扫描");
  if (!isDate(result.publishedAt)) result.publishedAt="";
  return result;
}
function isDate(date) {
  return /^20\d\d-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0,10) === date;
}
function dateNow() {
  return new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
}
function fileName(article, used=new Set()) {
  const title = article.title.normalize("NFC").replace(/[\x00-\x1f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/g,"_").replace(/\s+/g," ").trim() || "未命名";
  const prefix = article.publishedAt.replaceAll("-",".")+" ";
  const enc = new TextEncoder();
  let base = prefix;
  for (const ch of title) {
    if (enc.encode(base+ch).length > 228) break;
    base+=ch;
  }
  let name=base+".md", n=1;
  while (used.has(name.toLowerCase())) name=base+" ("+(++n)+").md";
  used.add(name.toLowerCase());
  return name;
}

const picturePattern = /!\[[^\n]*?\]\(([^)\n]+)\)/g;
const imageKey = src=>src.split(/[?#]/)[0];
const plainText = s=>s.replace(picturePattern,"").replace(/\[([^\]]*)\]\([^)]+\)/g,"$1").replace(/^[#>\s]+|[*_]/g,"").trim();
const protectedText = /数据来源|资料来源|统计口径|样本范围|样本说明|研究方法|风险提示|风险因素|投资风险|不及预期|存在风险|尚未.{0,10}确认|尚未披露|未经.{0,10}证实|参考文献|文献来源|参考来源|参考资料|图表\s*\d|^图\s*\d|^表\s*\d|^本文数据/;
const adTitle = /^(?:[<【\s\-—+＋]*)(?:PAST[·\s]*)?(?:公司回顾|你或许还想看|往期回顾|往期精彩(?:必读|回顾)?|近期热门|推荐阅读|相关阅读|延伸阅读|相关推荐|猜你喜欢|往期推荐|精彩推荐|作者介绍|关于作者|关注我们|扫码关注|更多精彩|推荐关注|往期文章|关于我们|历史文章)[】\s：:>·\-—↓]*$/i;
const promotion = /^(?:请|欢迎|记得|点击|长按|扫描|下方|识别|扫码|添加|关注|点亮|求|一键三连|别忘|设为|转发|点赞|分享给|将.{1,18}设为|公众号记得|星标|订阅|更多精彩|看完点个|视频更精彩|阅读原文|好文|感谢您)/;
const promotionAction = /扫码|二维码|咨询客服|关注(?:我们|公众号|本号|我|下方)|联系(?:我|客服)|加(?:入|群|微信)|点赞|点个赞|在看|点个爱心|转发|求分享|星标|推荐给|点击头像|一键三连|第一时间.{0,6}推送|视频更精彩|查看(?:往期|研报原文)|获取(?:资料|完整版|更多)|阅读原文|感谢您的耐心阅读/;
const ends = /^(?:[\s【—\-]*(?:全文完|THE\s*END|END|FIN|完)[】\s。~\-—]*)$/i;
function planArticle(article, options) {
  const clean = options.mode!=="full";
  const textClean=clean && options.text;
  const imageClean=clean && options.pictures;
  const info=new Map(article.images.map(im=>[im.src,im]));
  const freq=new Map();
  for (const im of article.images) {
    const k=imageKey(im.src);
    freq.set(k,(freq.get(k)||0)+1);
  }
  const blocks=article.body.split(/\n{2,}/).map((s,id)=>{
    const urls=Array.from(s.matchAll(picturePattern), m=>m[1]);
    return {id,original:s,value:s,text:plainText(s),urls,reason:"",restore:false,tinyOrnament:!!info.get(urls[0])?.tinyOrnament};
  });
  const pure=blocks.every(b=>!b.text);
  const positions=blocks.filter(b=>b.text).map(b=>b.id);
  const last=positions.at(-1)??0;
  let adRun=false, references=false, bio=false, afterEnd=false;
  for (const b of blocks) {
    const {text:t,id:i,original:s}=b;
    const head=i <= (positions[2]??positions[0]??0);
    const tail=i>=last*.64;
    const next=blocks[i+1], prev=blocks[i-1];
    const mark=(reason,value="")=>{b.reason=reason;b.value=value;};
    if (!t || /^\s*\|.*\|[ \t]*\n/.test(s)) continue;
    if (clean && options.headings && /^(?:Q|问)[：:]?$/i.test(t) && next?.text && next.text.length<85 && /[？?]$/.test(next.text) && !next.urls.length && !b.urls.length) {
      b.value="";
      next.value="### "+next.text;
      continue;
    }
    if (clean && options.headings && /^(?:A|答)[：:]?$/i.test(t) && !b.urls.length && /^[Q问][：:]?$/i.test(blocks[i-2]?.text||"") && /[？?]$/.test(prev?.text||"")) {
      b.value="**答：**";continue;
    }
    if (!textClean || b.urls.length) continue;
    if (/^(?:参考(?:资料|文献|来源)|数据来源与口径|资料来源|主要来源|参考链接)\s*[：:]?$/i.test(t)) references=true;
    if (protectedText.test(t) || /^\[\d+\]/.test(t)) {adRun=bio=false;continue;}
    if (head && t===article.title && positions.length>1) {mark("与笔记标题重复");continue;}
    if (adTitle.test(t) && (tail || /^(?:关于我们|关于作者|作者介绍)$/.test(t) || /\]\(https?:|扫码|关注/.test(next?.original||""))) {
      adRun=true;references=false;bio=/作者|我们/.test(t);
      mark("推广栏目");continue;
    }
    if (head && article.author && t.startsWith(article.author) && /^[\d A-Za-z._-]{0,18}$/.test(t.slice(article.author.length)) && positions.length>2) {
      mark("与公众号名称重复");continue;
    }
    if (head && /^我们这个账号[，,]只做一件事/.test(t) && t.length<100) {mark("账号介绍");continue;}
    if (tail && /^(?:加星标.{0,24}推送|好文.{0,15}点.{0,4}推荐|求(?:分享|点赞|在看|推荐)|如果你觉得.{0,30}(?:点赞|转发)|回复.{0,20}免费|如果你正.{0,80}免费做|.*商务合作[:：])/.test(t) && t.length<110) {mark("互动或业务推广");continue;}
    if ((bio || adRun) && t.length<65 && /^(?:△\s*|《.{1,35}》作者|.{1,28}顾问，专注)/.test(t)) {mark("推广栏目内容");continue;}
    if (tail && ends.test(t)) {mark("结束标记");afterEnd=true;continue;}
    if (bio && t.length<480 && /文化传播|品牌服务|咨询服务|打造品牌|个人IP|图书创作|专注于|商务合作|作者简介/.test(t)) {mark("机构或作者宣传");continue;}
    if (head && (/^(?:原创日更|日更)\s*[·•]?\s*第\s*\d+\s*天/.test(t) || /^.{0,35}(?:预计阅读|约\s*[\d,]+\s*字).{0,18}$/.test(t) || /^(?:｜|\|).{2,22}(?:｜|\|)$/.test(t))) {
      mark("账号口号或阅读提示");continue;
    }
    if ((t.length<125 && promotion.test(t) && promotionAction.test(t)) ||
        (t.length<170 && /(?:加入|发布在|欢迎订阅|更多.{0,26})(?:我们的?)?知识星球|^（?联系我\s*[:：]|^扫码.{0,12}加入|^点击小程序查看研报原文|^今天是.{0,30}第\d+期内容.{0,10}欢迎关注/.test(t))) {
      mark("关注或付费推广");continue;
    }
    if (tail && t.length<240 && /^(?:未经授权禁止转载|版权声明[：:]?|版权所有[，。]|(?:注[：:])?本文素材来源于互联网|免责声明[：:]|如有侵权)/.test(t) &&
        /转载|侵权|版权所有|版权归|不代表|联系删除/.test(t)) {mark("通用转载声明");continue;}
    if (tail && /^(?:我是|我们是).{1,32}[，,].{0,105}(?:专注分享|关注我|下篇见|转发支持)/.test(t)) {mark("账号推广");continue;}
    const linked = s.replace(/\[[^\]]+\]\(https?:\/\/[^)]+\)/g,"").replace(/[\s*#>👉🏻△·\-—|★⭐↓]/gu,"")==="";
    if (tail && (s.match(/\]\(https?:/g)||[]).length>=3 && /search_scene|appmsgalbum|#\S+\]\(/.test(s) && !references) {mark("话题标签");continue;}
    if ((adRun || afterEnd) && linked && !references && /\]\(https?:/.test(s)) {mark("推荐链接");continue;}
    if (tail && !references && linked && /mp\.weixin\.qq\.com\/s/.test(s) && [prev,next].some(q=>q && /\]\(https?:\/\/mp\.weixin\.qq\.com\/s/.test(q.original)) &&
        blocks.slice(i).every(q=>!q.text || /^\s*(?:[△👉🏻\s*]*)\[[^\]]+\]\(https?:\/\/mp\.weixin\.qq\.com\/s[^)]*\)\s*$/u.test(q.original))) {mark("末尾连续推荐");continue;}
    if (tail) {
      const shorter=s.replace(/(?:欢迎在评论区(?:分享|留下|发表|说说).{0,38}|想让品牌出现在每一次.{0,120}官网.{0,60}|我们[^。]{1,15}专注[^。]{0,28}官网.{0,65})[。！!\s*]*$/,"").trim();
      if (shorter!==s) {mark("句末导流",shorter);continue;}
    }
    if (!linked) adRun=bio=false;
  }
  // 不按首图、尾图、1×1 占位、图片数量等单一因素删除图片。
  if (imageClean && !pure) {
    for (const b of blocks) {
      if (b.urls.length!==1 || b.text || /^\|/.test(b.original)) continue;
      const i=b.id, src=b.urls[0], im=info.get(src)||{};
      const adj=[blocks[i-1],blocks[i+1]].filter(Boolean);
      const near=adj.map(x=>x.text).join(" ");
      if (/图表|示意图|图解|架构图|产业链图|数据来源|^图\s*\d|^表\s*\d|核心参与企业/.test(near)) continue;
      const qr=/qrcode|qr_code|wxcode|二维码|扫码关注|关注公众号|长按识别|官方微信/i.test((im.label||"")+" "+src);
      const prev=blocks[i-1], next=blocks[i+1];
      const prompt=!!prev && /(?:下方|以下|长按|扫描|扫码|识别).{0,12}(?:扫码|二维码|加入|关注)/.test(prev.text) && prev.text.length<42 &&
        !/上方|上图|前图/.test(prev.text);
      const nextPrompt=!!next && /(?:上方|上图).{0,12}(?:扫码|二维码|加入|关注)/.test(next.text) && next.text.length<42;
      const promoCard = i>last*.55 && /^\[!\[/.test(b.original) && /\]\(https?:\/\/mp\.weixin\.qq\.com\/s/.test(b.original) &&
        blocks.slice(Math.max(0,i-16),i).some(q=>/^(推广栏目|结束标记|推荐链接)$/.test(q.reason));
      const lastPromo=blocks.slice(Math.max(0,i-20),i).reverse().find(q=>q.text);
      const footer=!!lastPromo && i>last*.65 && /^(?:结束标记|关注或付费推广|互动或业务推广|推荐链接|推广栏目内容|通用转载声明)$/.test(lastPromo.reason)
        && !blocks.slice(i).some(q=>q.text && !q.reason && !/^\s*(?:★|\[)/.test(q.original));
      const lead = i<2 && next?.reason==="推广栏目" && /关于我们|关注我们|作者介绍/.test(next.text);
      const banner = im.wide && (i===0 || i===blocks.length-1) && article.images.length>1 && !/参数|图表|数据|走势|趋势|产品|市场|统计|图谱|价格|营收/.test(im.label||"");
      const promoRepeat = freq.get(imageKey(src))>=2 && adj.some(q=>q.reason==="关注或付费推广");
      const floatingDecoration = im.bg && i<5 && i<positions[0] && blocks.slice(0,5).filter(q=>q.urls.length && info.get(q.urls[0])?.bg).length>=2;
      const divider=(freq.get(imageKey(src))||0)>=3 && (im.wide || im.bg) && adj.some(x=>/^(?:#+ |[一二三四五六七八九十\d]+[\.、 ]|引言|结语)/.test(x.original));
      const caption=adj.find(x=>/^(?:题图来源|封面(?:图)?来源|图源|图片来源)\s*[:：]\s*(?:豆包AI|视觉中国|界面新闻|摄图网|图虫|AI生成|定焦AI|pexels|unsplash)\s*$/i.test(x.text));
      if (qr || prompt || nextPrompt || promoCard || footer || lead || banner || promoRepeat || floatingDecoration || divider || (caption && i<=1) ||
          (im.bg && adj.some(x=>x.reason && /推广/.test(x.reason)))) {
        b.reason=divider?"重复分隔图":caption?"装饰题图":banner||floatingDecoration?"横幅或装饰背景":"二维码或推广图";b.value="";
        if (caption) {caption.reason="对应图注";caption.value="";caption.parent=b;}
      }
    }
  }
  if (clean && !pure) refineTemplates(blocks,options);
  if (!blocks.some(b=>b.value.trim())) for (const b of blocks) {
    b.value=b.original;b.reason="";delete b.parent;
  }
  return blocks;
}

function blockValue(b) {
  if (b.omit) return "";
  return (b.restore || b.parent?.restore) ? b.original : b.value;
}
function articleBody(blocks) {
  return blocks.map(blockValue).filter(Boolean).join("\n\n").trim();
}
function makeFile(row,settings,used) {
  const a=row.article;
  if (!isDate(a.publishedAt)) throw Error("请补填发布日期，或取消勾选此文");
  const body=articleBody(row.blocks);
  if (!body) throw Error("《"+a.title+"》正文为空，请复核");
  const fields={title:a.title,"公众号名称":a.author||"待核验","发布日期":a.publishedAt,"原文链接":a.url,
    "文章分类":settings.category,"抓取日期":dateNow(),"抓取状态":settings.status};
  if (a.description) fields["摘要"]=a.description;
  if (a.cover) fields["封面图"]=a.cover;
  const yaml=Object.entries(fields).map(([k,v])=>k+": "+JSON.stringify(v)).join("\n");
  return {name:fileName(a,used),content:"---\n"+yaml+"\n---\n\n"+body+"\n"};
}

// 对明显成组的模板做第二次判断。保留原始块供预览和逐项恢复，不截去其后的整个文档。
function refineTemplates(blocks,options) {
  if (options.mode==="full" || blocks.length<2) return;
  const n=blocks.length;
  const label=b=>b?.text?.replace(/^[•●▍▸▷▶▲△👉🏻★\s]+/u,"").trim()||"";
  const linked=b=>!!b && /^[\s*•▍▸▷▶►△▼☞👉🏻★\-—]*\[[^\]\n]+\]\(https?:\/\/mp\.weixin\.qq\.com\/s[/?][^)]+\)[\s*]*$/u.test(b.original);
  const picture=b=>b?.urls.length===1 && !b.text && !b.original.startsWith("|");
  const bar=b=>!!b && !b.urls.length && /^(?:[-—_*]{3,}|[.\s…]{4,})$/.test(b.original.trim());
  const hasEvidence=t=>protectedText.test(t) || /^研报[：:]|^原报告|^来源[：:]|^\[\d+\]|^附录|^注[：:]|^参考链接|^相关文献|^引用|^风险|报告发布(?:日期|时间)/.test(t);
  const drop=(b,why)=>{
    if (!b || b.reason || (b.urls.length?(!options.pictures||!picture(b)):!options.text)) return;
    b.reason=why; b.value="";
  };
  const boundary=i=>{if(bar(blocks[i-1])) drop(blocks[i-1],"推广分隔线");};
  let reference=false;
  for (let i=0;i<n;i++) {
    const b=blocks[i],t=label(b),prev=blocks[i-1],next=blocks[i+1];
    if (/^(?:参考资料|参考来源|来源|主要参考|主要来源|参考链接|参考文献|数据来源|引用文献|报告链接|注释|资料来源|附录)[：:\s]*/.test(t)) reference=true;
    if (/^(?:相关阅读推荐|往期精选|你可能还想看|猜你还想看|更多好文|前文回顾|推荐阅读|往期回顾|系列文章推荐|相关精彩文章|往期文章回顾)[：:\s]*$/.test(t)) {
      reference=false;
      if (linked(next)) {
        boundary(i);drop(b,"推荐栏目");
        let j=i+1;
        while (linked(blocks[j]) && !hasEvidence(label(blocks[j]))) drop(blocks[j++],"推荐链接");
        for (; j<n && j>=n-3; j++) {
          const q=label(blocks[j]);
          if (!hasEvidence(q) && q.length<90 && /[|｜].*[|｜]|^🏷/.test(q)) drop(blocks[j],"账号推广签名");
        }
      }
      continue;
    }
    if (i===1 && picture(b) && picture(prev) && !picture(next) && n>7 &&
        prev.urls.length===1 && blocks.every(q=>q.id<2||!q.urls.length) && b.tinyOrnament) {
      drop(b,"首图旁的小型装饰条");
    }
    if (i<4 && /^(?:点击链接联系|点击下方链接联系|商务合作请点击|点击咨询|点击下方链接咨询)[：:\s]*$/.test(t) && next && /^\s*[*]*\[[^\]]+\]\(https?:/.test(next.original) && !hasEvidence(next.text)) {
      drop(b,"开篇联络引导");drop(next,"联络推广链接");continue;
    }
    if (i<4 && bar(b) && blocks.slice(0,i).every(q=>q.reason)) drop(b,"开篇装饰线");
    if (i>=n-6 && /^(?:关于作者|作者介绍)[：:]?$/.test(t) &&
        blocks.slice(i+1).some(q=>q.reason && /关注|订阅|推广/.test(q.reason))) {
      for (const q of blocks.slice(i+1)) {
        if (!hasEvidence(q.text) && q.text.length<90 && /[|｜].*[|｜]|^🏷/.test(q.text)) drop(q,"账号推广签名");
      }
    }
    if (i<n*.55 || hasEvidence(t)) continue;
    if (!reference && linked(b) && /^[▸▷▶►☞★△]/.test(b.original.trim()) && (linked(next)||linked(prev))) {
      drop(b,"成组的往期文章");continue;
    }
    if (t.length<90 && /^(?:下期继续|下期预告|下一篇预告|下篇预告|下期内容|下一期预告|未完待续)[：:，,。！\s]/.test(t)) {
      drop(b,"下期引导");boundary(i);
      if (i===n-2 && picture(next)) drop(next,"预告后的导流图");
      continue;
    }
    if (t.length<85 && /^(?:关注.{1,24}[，,].{0,10}(?:每日|每周|每月|每天|第一时间)|收藏这篇[，,]|喜欢本文.{0,12}转发|评论区告诉我|下方留言|转发给需要的朋友)/.test(t)) {
      drop(b,"互动或订阅引导");continue;
    }
    if (i>=n-6 && !reference && (b.original.match(/#[^\s#]+/g)||[]).length>=3 && !b.original.includes("](") && !/^#{2,6} /.test(b.original)) {
      drop(b,"文末话题标签");continue;
    }
    if (i>=n-4 && /^作者提示[：:]\s*个人观点[，,]\s*仅供参考[。！]?$/.test(t)) {
      drop(b,"平台提示");
      if (/^[\u4e00-\u9fff]{2,8}[,，]\s*\d{1,2}月\d{1,2}日[,，]?$/.test(label(next))) drop(next,"平台地点时间");
    }
    // 区别研究员署名和“研究员名单 + 客户访问入口 + 机构法律声明”组合。
    if (/^(?:研究员|联系人|分析师)[：:]/.test(t) && /S\d{9,}/.test(t)) {
      const rest=blocks.slice(i,i+18);
      if (rest.some(x=>/访问权限[：:]|机构客户专享|对口客户经理/.test(x.text)) &&
          rest.some(x=>/研究所(?:国内|海外)站|研究Portal|研究服务平台/.test(x.text))) {
        boundary(i);
        for(let j=i;j<n;j++) {
          const x=blocks[j],q=label(x);
          if (x.reason && /推广|联络|访问模块/.test(x.reason)) continue;
          if (picture(x)) {drop(x,"机构联络图");continue;}
          if (bar(x) || /^(?:(?:研究员|联系人|分析师)[：:]|https?:\/\/\S+$|访问权限[：:]|添加权限请联系|.{1,15}研究所(?:国内|海外)站)/.test(q)) {
            drop(x,"机构客户访问模块");continue;
          }
          break;
        }
      }
    }
    if (/^(?:免责申明|免责声明|版权及免责申明|版权与免责声明)[：:]?/.test(t)) {
      if (t.length<155 && /侵权|版权/.test(t) && /联系删除|留言联系|联系处理/.test(t)) {
        drop(b,"版权联系模板");
        if (picture(prev) && bar(blocks[i-2])) {drop(prev,"声明区装饰");drop(blocks[i-2],"声明分隔线");}
        if (n-i<=7 && blocks.slice(i+1).every(x=>picture(x)||bar(x))) {
          for(const x of blocks.slice(i+1)) drop(x,"版权模板尾图");
        }
      } else if (/^(?:免责申明|免责声明)[：:]?$/.test(t) && blocks.slice(i+1,i+6).some(q=>/本公众号.{0,70}(?:研究报告|客户|发布平台|版权|不构成)/.test(q.text))) {
        drop(b,"机构通用声明");boundary(i);
        for(let j=i+1;j<n;j++) {
          const x=blocks[j], q=label(x);
          const concrete=q.replace(/(?:自行|独立)承担投资风险/g,"");
          if (hasEvidence(concrete) || !/^(?:向上滑动阅览|本公众号|在任何情况下，本公众号|本订阅号|本微信号|未经.{0,20}书面许可)/.test(q)) break;
          drop(x,"机构通用声明");
        }
      }
    }
  }
}
