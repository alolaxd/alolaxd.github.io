(() => {
  const view = document.getElementById("blog-view");
  const params = new URLSearchParams(window.location.search);
  const INDEX_URL = "posts/index.json";
  const POSTS_DIR = "posts/";
  const COUNT_API = "https://countapi.mileshilliard.com/api/v1";

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function safeUrl(value) {
    const url = String(value ?? "").trim();
    if (!url) return "#";
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^(https?:|mailto:)/i.test(url)) return "#";
    return url;
  }

  function slugify(value) {
    return String(value ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function parseValue(raw) {
    const value = raw.trim();
    if (value.startsWith("[") && value.endsWith("]")) {
      return value
        .slice(1, -1)
        .split(",")
        .map((item) => item.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    }
    if (/^(true|false)$/i.test(value)) return value.toLowerCase() === "true";
    if (/^(["']).*\1$/.test(value)) return value.slice(1, -1);
    return value;
  }

  function parseFrontMatter(markdown) {
    const text = String(markdown ?? "").replace(/\r\n/g, "\n");
    if (!text.startsWith("---\n")) return { data: {}, body: text };

    const end = text.indexOf("\n---\n", 4);
    if (end === -1) return { data: {}, body: text };

    const data = {};
    for (const line of text.slice(4, end).split("\n")) {
      const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
      if (match) data[match[1].toLowerCase()] = parseValue(match[2]);
    }

    return { data, body: text.slice(end + 5).trim() };
  }

  function inlineMarkdown(text) {
    const codes = [];
    const withBreaks = String(text ?? "").split("\n").join("\u0000BR\u0000");
    let html = escapeHtml(withBreaks);

    html = html.replace(/`([^`]+)`/g, (_, code) => {
      codes.push(`<code>${code}</code>`);
      return `\u0000CODE${codes.length - 1}\u0000`;
    });

    html = html.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) =>
      `<img src="${safeUrl(url)}" alt="${alt}" loading="lazy" />`
    );
    html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) =>
      `<a href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
    );
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    html = html.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    return html
      .replace(/\u0000CODE(\d+)\u0000/g, (_, index) => codes[Number(index)] ?? "")
      .replace(/\u0000BR\u0000/g, "<br>");
  }

  function renderProse(text) {
    const lines = String(text ?? "").split("\n");
    const output = [];
    let paragraph = [];
    let list = null;
    let quote = [];

    const flushParagraph = () => {
      if (!paragraph.length) return;
      output.push(`<p>${inlineMarkdown(paragraph.join("\n"))}</p>`);
      paragraph = [];
    };
    const flushList = () => {
      if (!list) return;
      const items = list.items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join("");
      output.push(`<${list.type}>${items}</${list.type}>`);
      list = null;
    };
    const flushQuote = () => {
      if (!quote.length) return;
      output.push(`<blockquote>${renderProse(quote.join("\n"))}</blockquote>`);
      quote = [];
    };
    const flushAll = () => {
      flushParagraph();
      flushList();
      flushQuote();
    };

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();

      if (!line.trim()) {
        flushAll();
        continue;
      }

      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        flushAll();
        const level = heading[1].length;
        const id = slugify(heading[2]);
        output.push(`<h${level}${id ? ` id="${id}"` : ""}>${inlineMarkdown(heading[2])}</h${level}>`);
        continue;
      }

      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
        flushAll();
        output.push("<hr />");
        continue;
      }

      const quoted = line.match(/^>\s?(.*)$/);
      if (quoted) {
        flushParagraph();
        flushList();
        quote.push(quoted[1]);
        continue;
      }

      const unordered = line.match(/^\s*[-*+]\s+(.*)$/);
      if (unordered) {
        flushParagraph();
        flushQuote();
        if (!list || list.type !== "ul") {
          flushList();
          list = { type: "ul", items: [] };
        }
        list.items.push(unordered[1]);
        continue;
      }

      const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ordered) {
        flushParagraph();
        flushQuote();
        if (!list || list.type !== "ol") {
          flushList();
          list = { type: "ol", items: [] };
        }
        list.items.push(ordered[1]);
        continue;
      }

      flushList();
      flushQuote();
      paragraph.push(line.trim());
    }

    flushAll();
    return output.join("\n");
  }

  const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wordList = (words) => `\\b(?:${words.map(escapeRegExp).sort((a, b) => b.length - a.length).join("|")})\\b`;

  const stringDouble = '"(?:\\\\.|[^"\\\\])*"';
  const stringSingle = "'(?:\\\\.|[^'\\\\])*'";
  const stringBacktick = '`(?:\\\\.|[^`\\\\])*`';
  const stringTripleDouble = '"""[\\s\\S]*?"""';
  const stringTripleSingle = "'''[\\s\\S]*?'''";
  const stringCurlyDouble = '“(?:\\\\.|[^”\\\\])*”';
  const stringCurlySingle = '‘(?:\\\\.|[^’\\\\])*’';
  const commentSlash = '//.*|/\\*[\\s\\S]*?\\*/';
  const commentHash = '#.*';
  const numberPattern = '\\b(?:0x[0-9a-fA-F]+|\\d+(?:\\.\\d+)?)\\b';
  const functionPattern = '\\b[A-Za-z_$][A-Za-z0-9_$]*(?=\\s*\\()';

  const LANGUAGE_HIGHLIGHTS = {
    python: {
      comment: commentHash,
      string: `${stringTripleDouble}|${stringTripleSingle}|${stringDouble}|${stringSingle}|${stringCurlyDouble}|${stringCurlySingle}`,
      number: numberPattern,
      keyword: wordList([
        "False", "None", "True", "and", "as", "assert", "async", "await", "break",
        "case", "class", "continue", "def", "del", "elif", "else", "except", "finally",
        "for", "from", "global", "if", "import", "in", "is", "lambda", "match",
        "nonlocal", "not", "or", "pass", "raise", "return", "try", "while", "with", "yield"
      ]),
      builtin: wordList([
        "print", "len", "range", "str", "int", "float", "bool", "list", "dict", "set",
        "tuple", "open", "input", "super", "self", "enumerate", "zip", "sum", "min", "max"
      ]),
      function: functionPattern
    },
    swift: {
      comment: commentSlash,
      string: `${stringDouble}|${stringCurlyDouble}`,
      number: numberPattern,
      keyword: wordList([
        "actor", "any", "as", "async", "await", "break", "case", "catch", "class",
        "continue", "default", "defer", "deinit", "didSet", "do", "else", "enum",
        "extension", "fallthrough", "false", "final", "for", "func", "guard", "if",
        "import", "in", "init", "inout", "let", "nil", "private", "protected", "public",
        "repeat", "return", "self", "some", "static", "struct", "subscript", "super",
        "switch", "throw", "throws", "true", "try", "typealias", "var", "where",
        "while", "willSet"
      ]),
      builtin: wordList([
        "print", "debugPrint", "dump", "min", "max", "Int", "String", "Bool", "Double",
        "Array", "Dictionary", "Set", "URL", "Data", "Date"
      ]),
      function: functionPattern
    },
    javascript: {
      comment: commentSlash,
      string: `${stringBacktick}|${stringDouble}|${stringSingle}|${stringCurlyDouble}|${stringCurlySingle}`,
      number: numberPattern,
      keyword: wordList([
        "async", "await", "break", "case", "catch", "class", "const", "continue",
        "debugger", "default", "delete", "do", "else", "export", "extends", "false",
        "finally", "for", "from", "function", "if", "import", "in", "instanceof", "let",
        "new", "null", "of", "return", "static", "super", "switch", "this", "throw",
        "true", "try", "typeof", "undefined", "var", "void", "while", "with", "yield"
      ]),
      builtin: wordList([
        "console", "document", "window", "Math", "JSON", "Array", "Object", "String",
        "Number", "Boolean", "Promise", "setTimeout", "setInterval", "fetch", "alert"
      ]),
      function: functionPattern
    },
    c: {
      comment: commentSlash,
      string: `${stringDouble}|${stringSingle}|${stringCurlyDouble}|${stringCurlySingle}`,
      number: numberPattern,
      keyword: wordList([
        "auto", "break", "case", "char", "const", "continue", "default", "do", "double",
        "else", "enum", "extern", "float", "for", "goto", "if", "inline", "int", "long",
        "register", "restrict", "return", "short", "signed", "sizeof", "static", "struct",
        "switch", "typedef", "union", "unsigned", "void", "volatile", "while"
      ]),
      builtin: wordList(["printf", "fprintf", "malloc", "calloc", "realloc", "free", "memcpy", "strlen"]),
      function: functionPattern
    },
    bash: {
      comment: commentHash,
      string: `${stringDouble}|${stringSingle}|${stringCurlyDouble}|${stringCurlySingle}`,
      number: numberPattern,
      keyword: wordList([
        "case", "cd", "do", "done", "echo", "elif", "else", "esac", "export", "fi",
        "for", "function", "if", "in", "local", "return", "set", "then", "while"
      ]),
      builtin: wordList(["grep", "sed", "awk", "cat", "curl", "git", "make", "sudo"]),
      function: functionPattern
    },
    json: {
      string: `${stringDouble}|${stringCurlyDouble}`,
      number: numberPattern,
      keyword: wordList(["true", "false", "null"])
    },
    css: {
      comment: '/\\*[\\s\\S]*?\\*/',
      string: `${stringDouble}|${stringSingle}|${stringCurlyDouble}|${stringCurlySingle}`,
      number: numberPattern,
      property: '[A-Za-z-]+(?=\\s*:)',
      keyword: wordList(["important", "inherit", "initial", "none", "auto"]),
      function: functionPattern
    },
    html: {
      comment: '<!--[\\s\\S]*?-->',
      tag: '</?[A-Za-z][A-Za-z0-9-]*',
      attribute: '[A-Za-z-]+(?==)',
      string: `${stringDouble}|${stringSingle}|${stringCurlyDouble}|${stringCurlySingle}`,
      number: numberPattern
    },
    sql: {
      comment: `${commentSlash}|--.*`,
      string: `${stringSingle}|${stringDouble}|${stringCurlySingle}|${stringCurlyDouble}`,
      number: numberPattern,
      keyword: wordList([
        "SELECT", "FROM", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE",
        "CREATE", "TABLE", "DROP", "ALTER", "JOIN", "ON", "GROUP", "ORDER", "BY", "LIMIT",
        "AND", "OR", "NOT", "NULL", "AS", "DISTINCT", "HAVING", "ASC", "DESC"
      ]),
      function: functionPattern
    }
  };

  LANGUAGE_HIGHLIGHTS.py = LANGUAGE_HIGHLIGHTS.python;
  LANGUAGE_HIGHLIGHTS.js = LANGUAGE_HIGHLIGHTS.javascript;
  LANGUAGE_HIGHLIGHTS.node = LANGUAGE_HIGHLIGHTS.javascript;
  LANGUAGE_HIGHLIGHTS.ts = LANGUAGE_HIGHLIGHTS.javascript;
  LANGUAGE_HIGHLIGHTS.typescript = LANGUAGE_HIGHLIGHTS.javascript;
  LANGUAGE_HIGHLIGHTS.cpp = LANGUAGE_HIGHLIGHTS.c;
  LANGUAGE_HIGHLIGHTS["c++"] = LANGUAGE_HIGHLIGHTS.c;
  LANGUAGE_HIGHLIGHTS.objc = LANGUAGE_HIGHLIGHTS.c;
  LANGUAGE_HIGHLIGHTS["objective-c"] = LANGUAGE_HIGHLIGHTS.c;
  LANGUAGE_HIGHLIGHTS.sh = LANGUAGE_HIGHLIGHTS.bash;
  LANGUAGE_HIGHLIGHTS.shell = LANGUAGE_HIGHLIGHTS.bash;
  LANGUAGE_HIGHLIGHTS.zsh = LANGUAGE_HIGHLIGHTS.bash;
  LANGUAGE_HIGHLIGHTS.xml = LANGUAGE_HIGHLIGHTS.html;

  const HIGHLIGHT_ORDER = ["comment", "tag", "attribute", "string", "number", "keyword", "builtin", "property", "function"];
  const GENERIC_HIGHLIGHT = {
    comment: `${commentSlash}|${commentHash}`,
    string: `${stringTripleDouble}|${stringTripleSingle}|${stringBacktick}|${stringDouble}|${stringSingle}|${stringCurlyDouble}|${stringCurlySingle}`,
    number: numberPattern,
    keyword: wordList(["true", "false", "null", "nil", "None"]),
    function: functionPattern
  };

  function highlightCode(code, rawLanguage) {
    const language = String(rawLanguage || "").toLowerCase();
    const config = LANGUAGE_HIGHLIGHTS[language] || GENERIC_HIGHLIGHT;
    const sources = HIGHLIGHT_ORDER
      .filter((name) => config[name])
      .map((name) => `(?<${name}>${config[name]})`);

    if (!sources.length) return escapeHtml(code);

    const pattern = new RegExp(sources.join("|"), "gm");
    let result = "";
    let lastIndex = 0;
    let match;

    while ((match = pattern.exec(code)) !== null) {
      if (match[0].length === 0) {
        pattern.lastIndex += 1;
        continue;
      }
      result += escapeHtml(code.slice(lastIndex, match.index));
      const type = Object.keys(match.groups).find((name) => match.groups[name] !== undefined);
      result += type
        ? `<span class="tok-${type}">${escapeHtml(match[0])}</span>`
        : escapeHtml(match[0]);
      lastIndex = match.index + match[0].length;
    }

    return result + escapeHtml(code.slice(lastIndex));
  }

  function renderMarkdown(markdown) {
    const normalized = String(markdown ?? "").replace(/\r\n/g, "\n");
    return normalized.split("```").map((chunk, index) => {
      if (index % 2 === 0) return renderProse(chunk);

      const firstNewline = chunk.indexOf("\n");
      let language = "";
      let code = chunk;
      if (firstNewline !== -1) {
        const possibleLanguage = chunk.slice(0, firstNewline).trim();
        if (/^[\w+-]+$/.test(possibleLanguage)) {
          language = possibleLanguage;
          code = chunk.slice(firstNewline + 1);
        }
      }

      const cleanedCode = code.replace(/^\n|\n$/g, "");
      return `<pre><code class="language-${escapeHtml(language)}">${highlightCode(cleanedCode, language)}</code></pre>`;
    }).join("\n");
  }

  function formatDate(value) {
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return value || "Unknown date";
    return new Intl.DateTimeFormat("en", {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC"
    }).format(date);
  }

  function readingTime(markdown) {
    const words = String(markdown ?? "").trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 200));
  }

  function excerpt(post) {
    if (post.description) return post.description;
    const plain = post.body
      .replace(/```[\s\S]*?```/g, "")
      .replace(/[#>*_`\[\]]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return plain.length > 180 ? `${plain.slice(0, 180)}...` : plain;
  }

  function normalizePost(entry, data = {}, body = "") {
    const slug = entry.slug;
    const tagSource = data.tags !== undefined ? data.tags : entry.tags;
    const tags = Array.isArray(tagSource)
      ? tagSource
      : typeof tagSource === "string"
        ? tagSource.split(",").map((tag) => tag.trim()).filter(Boolean)
        : [];

    return {
      slug,
      title: data.title || entry.title || slug,
      date: data.date || entry.date || "",
      description: data.description || entry.description || "",
      tags,
      file: /^[A-Za-z0-9._-]+$/.test(entry.file || "") ? entry.file : `${slug}.md`,
      draft: data.draft === true || entry.draft === true,
      body
    };
  }

  function sortPosts(posts) {
    return [...posts].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  }

  function loadVotes() {
    try {
      if (typeof localStorage === "undefined") return {};
      return JSON.parse(localStorage.getItem("alola-blog-votes") || "{}") || {};
    } catch {
      return {};
    }
  }

  function saveVotes(votes) {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("alola-blog-votes", JSON.stringify(votes));
      }
    } catch {
      // The shared count still works if local storage is unavailable.
    }
  }

  function myVote(slug) {
    return loadVotes()[slug]?.mine || null;
  }

  function saveMyVote(slug, mine) {
    const votes = loadVotes();
    votes[slug] = { mine };
    saveVotes(votes);
  }

  function voteKey(slug, choice) {
    return `alola-blog-${slug}-${choice === "like" ? "likes" : "dislikes"}`;
  }

  function countField(choice) {
    return choice === "like" ? "likes" : "dislikes";
  }

  async function getCount(key) {
    try {
      const response = await fetch(`${COUNT_API}/get/${encodeURIComponent(key)}`, { cache: "no-store" });
      if (!response.ok) return 0;
      const data = await response.json();
      return Math.max(0, Number(data.value) || 0);
    } catch {
      return 0;
    }
  }

  async function fetchCounts(slug) {
    const [likes, dislikes] = await Promise.all([
      getCount(voteKey(slug, "like")),
      getCount(voteKey(slug, "dislike"))
    ]);
    return { likes, dislikes };
  }

  async function hitCount(key) {
    try {
      await fetch(`${COUNT_API}/hit/${encodeURIComponent(key)}`, { cache: "no-store" });
    } catch {
      // Ignore network errors. The next load will retry.
    }
  }

  async function setCount(key, value) {
    try {
      const safeValue = Math.max(0, value);
      await fetch(`${COUNT_API}/set/${encodeURIComponent(key)}?value=${safeValue}`, { cache: "no-store" });
    } catch {
      // Ignore network errors. The next load will retry.
    }
  }

  function setEmpty() {
    document.title = "Dev Blog, alolaxd";
    document.body?.classList.remove("post-open");
    view.innerHTML = '<p class="blog-empty">Nothing here yet...</p>';
  }

  function attachFilters() {
    const buttons = view.querySelectorAll(".blog-filters button");
    buttons.forEach((button) => {
      button.addEventListener("click", () => {
        const tag = button.dataset.tag;
        buttons.forEach((other) => other.classList.toggle("active", other === button));
        view.querySelectorAll(".post-card").forEach((card) => {
          const tags = (card.dataset.tags || "").split(" ").filter(Boolean);
          card.hidden = tag !== "all" && !tags.includes(tag);
        });

        let yearHeading = null;
        let yearHasVisiblePost = false;
        view.querySelectorAll(".blog-year, .post-card").forEach((element) => {
          if (element.classList.contains("blog-year")) {
            if (yearHeading && !yearHasVisiblePost) yearHeading.hidden = true;
            yearHeading = element;
            yearHasVisiblePost = false;
            element.hidden = false;
          } else if (!element.hidden) {
            yearHasVisiblePost = true;
          }
        });
        if (yearHeading && !yearHasVisiblePost) yearHeading.hidden = true;
      });
    });
  }

  function attachCardLinks() {
    view.querySelectorAll(".post-card[data-slug]").forEach((card) => {
      const open = () => {
        window.location.href = `blog.html?post=${encodeURIComponent(card.dataset.slug)}`;
      };

      card.addEventListener("click", (event) => {
        if (event.target.closest("a, button")) return;
        open();
      });
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
    });
  }

  async function attachReactions() {
    const containers = Array.from(view.querySelectorAll(".post-reactions[data-slug]"));

    await Promise.all(containers.map(async (container) => {
      const slug = container.dataset.slug;
      const buttons = Array.from(container.querySelectorAll("button[data-vote]"));
      buttons.forEach((button) => { button.disabled = true; });
      let counts = await fetchCounts(slug);

      const paint = () => {
        const mine = myVote(slug);
        buttons.forEach((button) => {
          const choice = button.dataset.vote;
          button.querySelector(".count").textContent = String(counts[countField(choice)]);
          button.setAttribute("aria-pressed", String(mine === choice));
        });
      };

      paint();
      buttons.forEach((button) => { button.disabled = false; });

      buttons.forEach((button) => {
        button.addEventListener("click", async () => {
          const choice = button.dataset.vote;
          const previous = myVote(slug);

          buttons.forEach((other) => { other.disabled = true; });
          try {
            if (previous === choice) {
              await setCount(voteKey(slug, choice), counts[countField(choice)] - 1);
              saveMyVote(slug, null);
            } else {
              if (previous) {
                await setCount(voteKey(slug, previous), counts[countField(previous)] - 1);
              }
              await hitCount(voteKey(slug, choice));
              saveMyVote(slug, choice);
            }
            counts = await fetchCounts(slug);
          } finally {
            buttons.forEach((other) => { other.disabled = false; });
            paint();
          }
        });
      });
    }));
  }

  function renderList(posts) {
    const sorted = sortPosts(posts);
    if (!sorted.length) {
      setEmpty();
      return;
    }

    document.title = "Dev Blog, alolaxd";
    document.body?.classList.remove("post-open");
    const allTags = Array.from(new Set(sorted.flatMap((post) => post.tags))).sort();
    let html = `<div class="blog-header"><h2>Blog posts</h2><p>${sorted.length} post${sorted.length === 1 ? "" : "s"} so far.</p></div>`;

    if (allTags.length) {
      html += '<div class="blog-filters" role="group" aria-label="Filter posts by tag">';
      html += '<button type="button" class="active" data-tag="all">All</button>';
      html += allTags.map((tag) => `<button type="button" data-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`).join("");
      html += "</div>";
    }

    let currentYear = null;
    for (const post of sorted) {
      const year = (post.date || "").slice(0, 4) || "Undated";
      if (year !== currentYear) {
        html += `<h3 class="blog-year">${escapeHtml(year)}</h3>`;
        currentYear = year;
      }

      const tags = post.tags.map((tag) => `<li>${escapeHtml(tag)}</li>`).join("");
      html += `<article class="post-card" role="link" tabindex="0" data-slug="${escapeHtml(post.slug)}" data-tags="${escapeHtml(post.tags.join(" "))}">`;
      html += `<div class="post-meta"><time datetime="${escapeHtml(post.date)}">${escapeHtml(formatDate(post.date))}</time> · ${readingTime(post.body)} min read</div>`;
      html += `<h3><a href="blog.html?post=${encodeURIComponent(post.slug)}">${escapeHtml(post.title)}</a></h3>`;
      html += `<p>${escapeHtml(excerpt(post))}</p>`;
      if (tags) html += `<ul class="tags">${tags}</ul>`;
      html += "</article>";
    }

    view.innerHTML = html;
    attachFilters();
    attachCardLinks();
  }

  function renderPost(post, allPosts) {
    document.title = `${post.title}, alolaxd`;
    document.body?.classList.add("post-open");
    const sorted = sortPosts(allPosts);
    const index = sorted.findIndex((item) => item.slug === post.slug);
    const newer = index > 0 ? sorted[index - 1] : null;
    const older = index !== -1 && index < sorted.length - 1 ? sorted[index + 1] : null;

    const tags = post.tags.length
      ? `<ul class="tags">${post.tags.map((tag) => `<li>${escapeHtml(tag)}</li>`).join("")}</ul>`
      : "";

    const newerLink = newer
      ? `<a href="blog.html?post=${encodeURIComponent(newer.slug)}">← Newer: ${escapeHtml(newer.title)}</a>`
      : "";
    const olderLink = older
      ? `<a href="blog.html?post=${encodeURIComponent(older.slug)}">Older: ${escapeHtml(older.title)} →</a>`
      : "";

    view.innerHTML = `
      <div class="post-overlay" role="dialog" aria-modal="true" aria-label="${escapeHtml(post.title)}">
        <div class="post-overlay-bar">
          <a class="post-close" href="blog.html">× Close</a>
          <span>Dev Blog</span>
        </div>
        <article class="post post-fullscreen">
          <header class="post-header">
            <h1>${escapeHtml(post.title)}</h1>
            <div class="post-meta">
              by alolaxd · <time datetime="${escapeHtml(post.date)}">${escapeHtml(formatDate(post.date))}</time>
              · ${readingTime(post.body)} min read
            </div>
            ${tags}
          </header>
          <div class="post-content">${renderMarkdown(post.body)}</div>
          <div class="post-reactions" data-slug="${escapeHtml(post.slug)}" aria-label="Rate this post">
            <button type="button" class="reaction like" data-vote="like" aria-pressed="false">👍 Like <span class="count">0</span></button>
            <button type="button" class="reaction dislike" data-vote="dislike" aria-pressed="false">👎 Dislike <span class="count">0</span></button>
          </div>
          <footer class="post-footer">
            <a href="${safeUrl(`${POSTS_DIR}${post.file}`)}" target="_blank" rel="noopener noreferrer">View raw Markdown</a>
            <nav class="post-nav" aria-label="More posts">${newerLink}${olderLink}</nav>
          </footer>
        </article>
      </div>
    `;

    view.querySelector(".post-close")?.focus();
    attachReactions();
  }

  async function loadIndex() {
    const response = await fetch(`${INDEX_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (response.status === 404) return [];
    if (!response.ok) throw new Error(`index request failed (${response.status})`);
    const data = await response.json();
    return Array.isArray(data) ? data : [];
  }

  async function loadPost(file) {
    const response = await fetch(`${POSTS_DIR}${encodeURIComponent(file)}?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`post request failed (${response.status})`);
    return response.text();
  }

  async function init() {
    document.addEventListener?.("keydown", (event) => {
      if (event.key === "Escape" && view.querySelector(".post-overlay")) {
        window.location.href = "blog.html";
      }
    });

    try {
      const index = await loadIndex();
      const posts = index
        .filter((entry) => entry && entry.slug && !entry.draft)
        .map((entry) => normalizePost(entry));

      const requested = params.get("post");
      if (!requested) {
        renderList(posts);
        return;
      }

      if (!/^[a-z0-9-]+$/.test(requested)) {
        document.body?.classList.remove("post-open");
        view.innerHTML = '<p class="blog-error">That post was not found.</p>';
        return;
      }

      const entry = index.find((item) => item.slug === requested);
      if (!entry) {
        document.body?.classList.remove("post-open");
        view.innerHTML = '<p class="blog-error">That post was not found.</p>';
        return;
      }

      const raw = await loadPost(normalizePost(entry).file);
      const parsed = parseFrontMatter(raw);
      const post = normalizePost(entry, parsed.data, parsed.body);

      if (post.draft) {
        setEmpty();
        return;
      }

      renderPost(post, posts);
    } catch (error) {
      document.body?.classList.remove("post-open");
      view.innerHTML = `<p class="blog-error">Could not load posts right now. ${escapeHtml(error.message || "")}</p>`;
    }
  }

  init();
})();
