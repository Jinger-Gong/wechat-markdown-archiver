// 此函数由 Chrome 复制到当前页面的隔离环境。只读页面，所有改动均在克隆副本上。
function extractArticle(options = {}) {
  if (location.origin !== "https://mp.weixin.qq.com" ||
      !/^\/s(?:\/[\w-]+\/?|\/?)$/.test(location.pathname))
    return {ok:false, error:"仅支持微信文章详情页"};
  try {
    const clean = (value) => String(value || "").replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    const normalizeEmphasis = (value) => {
      let result = String(value || "");
      let previous = "";
      // 相邻的网页加粗节点会被依次转为 **甲****乙**；合并为一段合法 Markdown，避免 Obsidian 错位渲染。
      while (result !== previous) {
        previous = result;
        result = result.replace(/\*\*([^*\n]+)\*\*\s*\*\*([^*\n]+)\*\*/g, "**$1$2**");
      }
      return result;
    };
    // executeScript 只注入本函数；因此页面端所需的辅助函数必须写在函数内部。
    const escapeMarkdownInPage = (value) => String(value || "").replace(/\\/g, "\\\\").replace(/([\[\]])/g, "\\$1");
    const inlineMarkdownInPage = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.replace(/\s+/g, " ");
      if (node.nodeType !== Node.ELEMENT_NODE) return "";
      const tag = node.tagName.toLowerCase();
      if (tag === "img") {
        const src = node.dataset.markdownSrc || node.getAttribute("data-src") || node.getAttribute("data-original") || node.src;
        return src ? `![${escapeMarkdownInPage(clean(node.alt) || "图片")}](${src})` : "";
      }
      const content = [...node.childNodes].map(inlineMarkdownInPage).join("");
      if (tag === "br") return "\n";
      if (tag === "strong" || tag === "b") return content.trim() ? `**${content.trim()}**` : "";
      if (tag === "em" || tag === "i") return content.trim() ? `*${content.trim()}*` : "";
      if (tag === "a") {
        const href = node.href || node.getAttribute("data-linktype") || "";
        return href && content.trim() ? `[${content.trim()}](${href})` : content;
      }
      return content;
    };
    const titleNode = document.querySelector("#activity-name, .rich_media_title, .article-title, h1");
    const content = document.querySelector("#js_content, .rich_media_content, .article-content, article");
    if (!titleNode || !content || document.querySelector("#js_verify, #verify_container")?.getClientRects().length) {
      return { ok: false, error: "未找到微信文章的标题或正文容器", pageTitle: document.title, href: location.href };
    }

    const title = clean(titleNode.innerText);
    if (!title) return { ok: false, error: "已找到标题容器，但标题为空", pageTitle: document.title, href: location.href };
    const author = clean(document.querySelector("#js_name, .profile_nickname, .account_nickname")?.innerText);
    const formatDate = (year, month, day) => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const textDate = (value) => {
      const match = String(value || "").match(/(20\d{2})[年.\-/](\d{1,2})[月.\-/](\d{1,2})/);
      return match ? formatDate(match[1], match[2], match[3]) : "";
    };
    const dateCandidates = [
      document.querySelector("#publish_time")?.innerText,
      ...[...document.querySelectorAll(".rich_media_meta, .rich_media_meta_text, time")].map((node) => node.innerText),
      document.querySelector('meta[property="article:published_time"]')?.content,
      document.querySelector('meta[name="publish_time"]')?.content
    ];
    let publishedAt = dateCandidates.map(textDate).find(Boolean) || "";
    if (!publishedAt) {
      const source = document.documentElement.innerHTML;
      const timestamp = source.match(/\b(?:var\s+)?ct\s*[:=]\s*["']?(\d{10,13})/i)?.[1];
      if (timestamp) {
        const milliseconds = Number(timestamp.length === 10 ? `${timestamp}000` : timestamp);
        const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" })
          .formatToParts(new Date(milliseconds)).reduce((result, part) => ({ ...result, [part.type]: part.value }), {});
        publishedAt = `${parts.year}-${parts.month}-${parts.day}`;
      }
    }
    const description = document.querySelector('meta[name="description"]')?.content || "";
    const cover = document.querySelector('meta[property="og:image"]')?.content || "";
    const clone = content.cloneNode(true);
    // 克隆节点不再具有原页面的计算样式，先从原文记录短标题的视觉层级。
    const sourceNodes = [...content.querySelectorAll("*")];
    const cloneNodes = [...clone.querySelectorAll("*")];
    sourceNodes.forEach((node, index) => {
      if (!/^(P|SECTION|DIV)$/.test(node.tagName) || node.closest("table, figure") || node.querySelector("p, section, div, img, table")) return;
      const text = clean(node.innerText);
      if (!text || text.length > 60 || /[。！？；;]$/.test(text)) return;
      const styled = [node, ...node.querySelectorAll("span, strong, b")].filter(n => clean(n.textContent) === text);
      if (styled.some(n => {
        const style = getComputedStyle(n);
        const blockStyle = getComputedStyle(node);
        const distinctColor = style.color !== getComputedStyle(node.parentElement).color;
        const spaced = Math.max(parseFloat(blockStyle.marginTop) || 0, parseFloat(blockStyle.marginBottom) || 0) >= 18;
        return (Number.parseFloat(style.fontSize) >= 18 || (distinctColor && spaced)) && (Number.parseInt(style.fontWeight, 10) >= 600 || style.fontWeight === "bold");
      })) cloneNodes[index].dataset.markdownHeading = "2";
    });
    // 音视频不导出；不能按 js_uneditable 类名整体删除正文图片卡片。
    clone.querySelectorAll("script, style, iframe, video, audio, mp-common-mpaudio, mpvoice, mp-common-videosnap").forEach((node) => node.remove());

    // 一些公众号把正文图片放在 data-src、data-original 或 CSS 背景中；统一转成 img，避免漏图。
    const sourceFromNode = (node) => {
      const attributeSource = node.getAttribute?.("data-src") || node.getAttribute?.("data-original") || node.getAttribute?.("data-croporisrc") || node.getAttribute?.("data-url") || node.getAttribute?.("src");
      if (attributeSource && !attributeSource.startsWith("data:")) return attributeSource;
      const background = node.style?.backgroundImage || "";
      return background.match(/url\(["']?(.+?)["']?\)/i)?.[1] || "";
    };
    clone.querySelectorAll("[data-src], [data-original], [data-croporisrc], [data-url], [style*='background-image']").forEach((node) => {
      if (node.tagName.toLowerCase() === "img") return;
      const source = sourceFromNode(node);
      if (!source || !/^https?:\/\/|^\/\//i.test(source)) return;
      if (node.getAttribute("data-url") === source && !/qpic\.cn\/|qlogo\.cn\/|\.(?:png|jpe?g|gif|webp)(?:[?#]|$)/i.test(source)) return;
      if ([...node.querySelectorAll("img")].some(img => sourceFromNode(img) === source)) return;
      const marker = document.createElement("img");
      marker.dataset.markdownSrc = source;
      marker.alt = node.getAttribute("alt") || "图片";
      if (node.style.backgroundImage) marker.dataset.background = "1";
      if (node.childElementCount || clean(node.textContent).length) node.insertBefore(marker, node.firstChild);
      else node.replaceWith(marker);
    });

    const images = [];
    for (const image of clone.querySelectorAll("img")) {
      const src = image.dataset.markdownSrc || sourceFromNode(image);
      if (!src || !/^(?:https?:)?\/\//i.test(src)) { image.remove(); continue; }
      image.dataset.markdownSrc = src.startsWith("//") ? "https:" + src : src;
      const w = Number(image.getAttribute("data-w") || image.getAttribute("width"));
      const h = Number(image.getAttribute("height")) || w * Number(image.getAttribute("data-ratio"));
      images.push({src:image.dataset.markdownSrc, label:[image.alt,image.getAttribute("aria-label")].join(" "),
        tinyOrnament:w>=35 && w<=160 && h>=8 && h<=55 && w/h>=2.8,
        bg:!!image.dataset.background, wide:w>50 && h>0 && w/h>=6});
    }

    function tableToMarkdown(table) {
    const rows = [...table.querySelectorAll("tr")].map((row) => [...row.querySelectorAll("th, td")]
      .map((cell) => clean(inlineMarkdownInPage(cell)).replace(/\|/g, "\\|").replace(/\n/g, "<br>")));
    if (!rows.length || !rows[0].length) return "";
    const width = Math.max(...rows.map((row) => row.length));
    const normalize = (row) => Array.from({ length: width }, (_, index) => row[index] || "");
    const hasHeader = Boolean(table.querySelector("tr")?.querySelector("th"));
    // 无表头时添加空表头，保留首条企业数据为普通数据行。
    const header = hasHeader ? normalize(rows[0]) : normalize([]);
    const body = (hasHeader ? rows.slice(1) : rows).map(normalize);
    return [`| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`, ...body.map((row) => `| ${row.join(" | ")} |`)].join("\n");
    }

    function notHeading(text) {
      const t = text.replace(/[*_]/g,"").trim();
      return /^(?:\d{1,4}\s*(?:年|月|日|%|％|美元|亿元|万元|元|万人)|\d+[.．]\d+\s*(?:%|％|亿|万|元|倍|美)|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|[QA]$)/i.test(t) ||
        /[。；！;!]|[.!]$/.test(t) || t.length>72 || t.includes("![");
    }
    // 同一块包含多项编号时保留目录，避免把整块合并为一个标题。
    function numberedOutline(text) {
      const p=text.replace(/\*\*/g,"").trim();
      if (!/^\d{1,2}\s+\S/.test(p) || p.includes("![") || p.includes("](") || p.includes("|")) return "";
      const items=[...p.matchAll(/(?<!\d)(\d{1,2})[ \t]+(?=[^\s\d])/g)];
      if (items.length<3 || !items.every((m,k)=>!k || Number(m[1])===Number(items[k-1][1])+1)) return "";
      const parts=items.map((m,k)=>p.slice(m.index,items[k+1]?.index).trim());
      if (parts.some(s=>s.length>72 || /[。！；\n]/.test(s))) return "";
      return parts.map(s=>"- "+s).join("\n");
    }
    function blockToMarkdown(node) {
    if (node.nodeType === Node.TEXT_NODE) return clean(node.nodeValue);
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const tag = node.tagName.toLowerCase();
    if (tag === "img") {
      const src = node.dataset.markdownSrc || node.getAttribute("data-src") || node.src;
      const alt = clean(node.alt) || "图片";
      return src ? `![${escapeMarkdownInPage(alt)}](${src})` : "";
    }
    if (tag === "table") return tableToMarkdown(node);
    if (/^h[1-6]$/.test(tag)) {
      const text = clean(inlineMarkdownInPage(node));
      if (!options.recognizeHeadings || notHeading(text)) return text;
      return `${"#".repeat(Math.min(6, Number(tag[1]) + 1))} ${clean(inlineMarkdownInPage(node))}`;
    }
    if (tag === "hr") return "---";
    if (tag === "blockquote") return clean(inlineMarkdownInPage(node)).split("\n").map((line) => `> ${line}`).join("\n");
    if (tag === "ul" || tag === "ol") {
      return [...node.children].filter((child) => child.tagName?.toLowerCase() === "li")
        .map((child, index) => `${tag === "ol" ? `${index + 1}.` : "-"} ${clean(inlineMarkdownInPage(child))}`).join("\n");
    }
    const blockTags = new Set(["p", "div", "section", "article", "li", "figure", "figcaption"]);
    if (blockTags.has(tag)) {
      const nestedBlocks = [...node.children].some((child) => ["p", "div", "section", "table", "ul", "ol", "figure"].includes(child.tagName?.toLowerCase()));
      if (nestedBlocks) return [...node.childNodes].map(blockToMarkdown).filter(Boolean).join("\n\n");
      const text = clean(inlineMarkdownInPage(node));
      if (options.recognizeHeadings) {
        const plain = text.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
        const outline=numberedOutline(text);
        if (outline) return outline;
        if (notHeading(plain) || /^\d+(?:\.\d+)?\s*(?:\/\s*\d+|%|％|万|亿|倍|个|千|天|年|元|美分|美元|毫秒|GB|TB|nm|万元|亿元)/i.test(plain)) return text;
        const decimal=plain.match(/^(\d{1,2}(?:[.．]\d{1,2}){1,3})(?![.．\d])\s*(.+)$/);
        if (decimal) {
          if (/^[%％千万元亿美倍个颗只片座条吨架页项台期笔家人亿元]+/.test(decimal[2]) || /^[a-zA-Z]{1,5}($|[\s/])/.test(decimal[2])) return text;
          const level=decimal[1].split(/[.．]/).length+1;
          return "#".repeat(level)+" "+decimal[1].replace(/．/g,".")+" "+decimal[2];
        }
        if (!node.querySelector("img")) {
          if (/^\d{1,2}$/.test(plain)) return `## ${plain}`;
          if (/^▍/.test(plain)) return `### ${plain.replace(/^▍\s*/, "")}`;
          if (/^环节\s*\d{1,2}/.test(plain) && plain.length < 72) return `#### ${plain.replace(/^(环节\s*\d+)\s*/, "$1 ")}`;
          if (node.dataset.markdownHeading && !/^[一二三四五六七八九十]+$/.test(plain)) return `## ${plain}`;
        }
        const chineseWithSeparator = plain.match(/^([一二三四五六七八九十]+)(?:[、.．]\s*|\s+)(.{2,72})$/);
        const chineseBoldTitle = /^\*\*[^*]+\*\*$/.test(text) && !/^[一二三四五六七八九十]+(?:个|条|年|组|类|种|大|家公司|家|位|片|块|笔|批|站|次|项|部|步|手|段|套|款|张|台|架|点|件|只|座|层|场|路|档|半|方面|季度|月|季|周|天|倍|图|份|边|家|方|起|直|切|度|般|旦|致|定|些|体|样|时|维|角|分之|元|万|亿)/.test(plain) ? plain.match(/^([一二三四五六七八九十]+)(.{2,72})$/) : null;
        const topLevel = chineseWithSeparator || chineseBoldTitle || plain.match(/^(\d{1,2})\s+(.{2,72})$/);
        const secondLevel = plain.match(/^(\d{1,2}[、.．])\s*(.{2,72})$/) || plain.match(/^([（(][一二三四五六七八九十]+[）)])\s*(.{2,72})$/);
        if (topLevel && !/^图|^表/.test(plain)) {
          const headingNumber = /^[一二三四五六七八九十]+$/.test(topLevel[1]) ? `${topLevel[1]}、` : topLevel[1];
          return `## ${headingNumber} ${topLevel[2]}`.replace(/\s+/g, " ");
        }
        if (secondLevel && !/^图|^表/.test(plain)) return `### ${secondLevel[1]} ${secondLevel[2]}`.replace(/\s+/g, " ");
      }
      return text;
    }
    return clean(inlineMarkdownInPage(node));
    }

    const rawBlocks = [...clone.childNodes].map(blockToMarkdown).filter(Boolean);
    // 有些文章把“二”单独放一行、标题放在下一行；两者合并成一个一级标题。
    const blocks = [];
    const numbered = rawBlocks.filter(x=>/^(?:##\s*)?\d{1,2}$/.test(x)).length;
    for (let index = 0; index < rawBlocks.length; index += 1) {
      const standaloneNumber = rawBlocks[index].replace(/^#+\s*/, "").replace(/\*\*/g, "").trim().match(/^([一二三四五六七八九十]+)$/);
      const next = rawBlocks[index + 1] || "";
      const nextPlain = clean(next.replace(/^#+\s*/, "").replace(/\*\*/g, ""));
      const looksLikeTitle = !notHeading(nextPlain) && nextPlain.length >= 2 && nextPlain.length <= 48 && !/[。！？；;：:]$/.test(nextPlain);
      const arabic=rawBlocks[index].match(/^##\s+(\d{1,2})$/);
      if (options.recognizeHeadings && arabic && looksLikeTitle && (numbered>=2 || /^## |^\*\*/.test(next)) &&
          !/^(?:\d|[-*|>#\[]|图\s*\d|表\s*\d)/.test(nextPlain) && !next.includes("\n")) {
        blocks.push("## "+arabic[1]+" "+nextPlain);
        index++;
      } else if (options.recognizeHeadings && standaloneNumber && looksLikeTitle) {
        blocks.push(`## ${standaloneNumber[1]}、 ${nextPlain}`);
        index += 1;
      } else {
        blocks.push(rawBlocks[index]);
      }
    }
    const body = clean(normalizeEmphasis(blocks.join("\n\n")));
    if (!body || (!images.length && !body.replace(/[#*\s-]/g,""))) return {ok:false,error:"正文尚未加载，请在微信文章页展开后重试"};
    const outputImageCount = (body.match(/!\[/g) || []).length;
    if (outputImageCount < images.length) return { ok: false, error: `图片完整性检查失败：应保留${images.length}张，实际导出${outputImageCount}张。请反馈此页面以修复。` };
    return { ok: true, title, author, publishedAt, description: clean(description), cover, body, images, imageCount: images.length, url: location.href };
  } catch (error) {
    return { ok: false, error: `正文转换时出错：${error.message || String(error)}`, pageTitle: document.title, href: location.href };
  }
}
