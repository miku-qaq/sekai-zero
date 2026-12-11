import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { createTestHarness } from "wrangler";

const server = createTestHarness({
  workers: [{ configPath: new URL("../dist/server/wrangler.json", import.meta.url) }],
});
before(async () => {
  await server.listen();
});
after(async () => {
  await server.close();
});

function render(pathname = "/") {
  return server.fetch("http://localhost" + pathname, {
    headers: { accept: "text/html" },
  });
}

test("serves each personal site and teaching center route in workerd", async () => {
  for (const pathname of [
    "/",
    "/about",
    "/anime",
    "/collections",
    "/collections/anime",
    "/collections/controllers",
    "/collections/devices",
    "/collections/figures",
    "/collections/fufu",
    "/collections/gallery",
    "/collections/games",
    "/collections/headphones",
    "/games",
    "/infra",
    "/infra/atlas",
    "/infra/course/pointers",
    "/infra/labs",
    "/infra/labs/cache-hierarchy",
    "/infra/research",
    "/links",
    "/logs",
    "/projects",
    "/study",
  ]) {
    const response = await render(pathname);
    assert.equal(response.status, 200, pathname);
    assert.match(
      response.headers.get("content-type") ?? "",
      /^text\/html\b/i,
      pathname,
    );
    await response.arrayBuffer();
  }
});

test("serves both current and bookmarked image URLs with the production bindings", async () => {
  for (const path of ["/_next/image", "/_vinext/image"]) {
    const image = await server.fetch(path + "?url=%2Fhero-anime-v3.webp&w=640&q=75");
    assert.equal(image.status, 200, path);
    assert.match(image.headers.get("content-type") ?? "", /^image\//, path);
    assert.ok((await image.arrayBuffer()).byteLength > 0, path);
  }
});

test("ships collection navigation and character interactions as client boundaries", async () => {
  const files = JSON.parse(
    await readFile(
      new URL(
        "../dist/client/.vite/vinext-client-reference-sources.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const manifest = JSON.parse(
    await readFile(
      new URL("../dist/client/.vite/manifest.json", import.meta.url),
      "utf8",
    ),
  );
  const lazyChunks = new Set(
    Object.values(manifest)
      .filter((entry) => entry.isDynamicEntry)
      .map((entry) => entry.file),
  );
  for (const path of [
    "app/collections/collection-link.tsx",
    "app/components/character-postcard.tsx",
    "app/components/about-characters.tsx",
  ]) {
    const file = files[path];
    assert.ok(
      file && lazyChunks.has(file),
      `${path} must ship as a dynamic client entry`,
    );
    await access(new URL(`../dist/client/${file}`, import.meta.url));
  }
});

test("serves a bounded gallery on static and deep-linked requests", async () => {
  for (const pathname of [
    "/collections/gallery",
    "/collections/gallery?room=controllers&item=controller-apex4-yae-miko",
  ]) {
    const response = await render(pathname);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<title>收藏画册 · 奇妙收藏馆 · SEKAI<\/title>/);
    assert.match(html, /aria-label="画册分类"/);
    assert.match(html, /搜索收藏画册/);
    assert.match(html, /初音的一角/);
    assert.match(html, /旅途与魔法/);
    assert.match(html, /从屏幕到身边/);
    assert.equal((html.match(/aria-label="查看[^"]+大图"/g) ?? []).length, 24);
    assert.match(html, /再翻 (?:<!-- -->)?24/);
    assert.doesNotMatch(html, /<dialog\b/);
    assert.doesNotMatch(
      html,
      /\b7656119\d{10}\b|"(?:playtime|lastPlayed|accountId|steamId|price|purchaseDate)"\s*:/i,
    );
  }
});

test("server-renders a visitor-first homepage with personal and playful content", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html[^>]*lang="zh-CN"/i);
  assert.match(html, /<html[^>]*data-theme="light"/i);
  assert.match(html, /<title>SEKAI \/ 00 · 个人次元站<\/title>/i);
  assert.match(html, /你好，我是[^]*?Mirena/);
  assert.match(html, /南京大学 · CS 在读/);
  assert.match(html, /大模型分布式训练系统/);
  assert.match(html, /Nintendo Switch · Steam/);
  assert.match(html, /哔哩哔哩/);
  assert.match(html, /href="\/study\/#distributed-training-transformer-tp"/);
  assert.match(html, /href="\/links\/#route-bilibili"/);
  assert.match(
    html,
    /https:\/\/miku-qaq\.github\.io\/sekai-zero\/artwork\/rooftop-share\.jpg/,
  );
  assert.doesNotMatch(html, /chatgpt\.site/);

  assert.match(html, /站内目录/);
  assert.match(html, /我的三位二次元老婆/);
  assert.match(html, /初音未来/);
  assert.match(html, /伊蕾娜/);
  assert.match(html, /波奇/);
  for (const character of ["miku", "elaina", "bocchi"]) {
    assert.match(
      html,
      new RegExp(`(?:/|%2F)characters(?:/|%2F)${character}-v1\\.webp`),
    );
  }
  assert.match(html, /id="gacha"/);
  assert.match(html, /抽一张今天的次元签/);
  assert.match(html, /抽取下一张/);
  assert.match(html, /我的签册/);
  assert.match(html, /aria-label="打开初音未来角色画册"/);
  assert.doesNotMatch(html, />翻开角色画册</);
  assert.match(html, /漫游手帐/);
  assert.match(html, /清除本机印记/);
  assert.match(html, /先让明天发出声音/);
  assert.match(html, /rooftop-session\.webp/);
  assert.match(html, /rel="icon"[^>]*href="\/favicon\.svg"/);
  assert.match(html, /rel="apple-touch-icon"[^>]*href="\/apple-touch-icon\.png"/);

  // 首页只给出最新日志入口，完整制作档案仍留在日志页。
  assert.match(html, /href="\/logs\/#ep-044"/);
  assert.deepEqual([...new Set(html.match(/EP\.\d{3}/g))], ["EP.044"]);
  assert.match(html, /动效已开启/);
  assert.match(html, /陪逛已开启/);
  assert.doesNotMatch(html, /aria-label="暂时收起陪逛角色"/);
  assert.doesNotMatch(html, /id="project-overview"/);
  assert.doesNotMatch(html, /id="works"|id="roadmap"/);
  assert.doesNotMatch(html, /\bPHASE\s*0\d\b/i);
  assert.doesNotMatch(html, /role="meter"|aria-valuenow=/i);

  const routeOrder = ["/about/", "/collections/", "/study/", "/links/", "/logs/"].map(
    (href) => html.indexOf(`href="${href}"`),
  );
  assert.ok(routeOrder.every((position) => position >= 0));
  assert.deepEqual(
    routeOrder,
    routeOrder.toSorted((left, right) => left - right),
  );
  assert.doesNotMatch(html, /href="\/(?:anime|games)\/"/);
  assert.doesNotMatch(html, /href="\/projects\/"/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/i);
});

test("server-renders the five canonical top-level routes with clear purposes", async () => {
  const routes = [
    {
      pathname: "/about",
      title: /<title>关于我 · SEKAI<\/title>/i,
      copy: /你好，我是 Mirena/,
      breadcrumb:
        /首页<\/a><span[^>]*>\/<\/span><span aria-current="page">关于我<\/span>/,
    },
    {
      pathname: "/collections",
      title: /<title>奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /看过的动画、玩过的游戏/,
      breadcrumb:
        /首页<\/a><span[^>]*>\/<\/span><span aria-current="page">奇妙收藏馆<\/span>/,
    },
    {
      pathname: "/study",
      title: /<title>计算机学习笔记 · SEKAI<\/title>/i,
      copy: /把所学，记成自己的理解/,
      breadcrumb:
        /首页<\/a><span[^>]*>\/<\/span><span aria-current="page">学习笔记<\/span>/,
    },
    {
      pathname: "/links",
      title: /<title>导航终端 · SEKAI<\/title>/i,
      copy: /通向外面的世界/,
      breadcrumb:
        /首页<\/a><span[^>]*>\/<\/span><span aria-current="page">导航终端<\/span>/,
    },
    {
      pathname: "/logs",
      title: /<title>世界线日志 · SEKAI<\/title>/i,
      copy: /记录小世界的成长/,
      breadcrumb:
        /首页<\/a><span[^>]*>\/<\/span><span aria-current="page">日志<\/span>/,
    },
  ];

  for (const route of routes) {
    const response = await render(route.pathname);
    assert.equal(response.status, 200, route.pathname);
    const html = await response.text();
    assert.match(html, route.title);
    assert.match(html, route.copy);
    assert.match(html, route.breadcrumb);
    assert.match(html, /class="journey-navigation section-shell"/);
    assert.match(html, /返回首页/);
    assert.match(html, /当前位置/);
    assert.doesNotMatch(html, /主人/);
    const defaultCharacter = {
      "/study": "miku",
      "/links": "elaina",
      "/logs": "bocchi",
    }[route.pathname];
    if (defaultCharacter) {
      assert.match(html, /role="group" aria-label="角色明信片"/);
      const portraits = html.match(/<button[^>]*data-character="[^"]+"[^>]*>/g) ?? [];
      assert.equal(portraits.length, 3);
      assert.equal(
        portraits.filter((button) => button.includes('aria-pressed="true"')).length,
        1,
      );
      assert.match(
        portraits.find((button) =>
          button.includes(`data-character="${defaultCharacter}"`),
        ),
        /aria-pressed="true"/,
      );
    }
  }
});

test("server-renders the seven canonical rooms inside the Wonder Collection", async () => {
  const rooms = [
    {
      pathname: "/collections/anime",
      title: /<title>动画收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /看过的故事，也组成了我的世界/,
      subpage: "动画展柜",
    },
    {
      pathname: "/collections/games",
      title: /<title>游戏收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /玩过的世界，也值得收藏/,
      subpage: "游戏展柜",
    },
    {
      pathname: "/collections/figures",
      title: /<title>手办收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /喜欢的角色，也在现实里留下坐标/,
      subpage: "手办收藏",
    },
    {
      pathname: "/collections/fufu",
      title: /<title>Fufu 收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /从寅 2022/,
      subpage: "Fufu 收藏",
    },
    {
      pathname: "/collections/controllers",
      title: /<title>手柄收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /把冒险，握在手里/,
      subpage: "手柄收藏",
    },
    {
      pathname: "/collections/devices",
      title: /<title>设备收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /日常与游戏，都有它们。/,
      subpage: "设备收藏",
    },
    {
      pathname: "/collections/headphones",
      title: /<title>耳机收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /喜欢的声音，留在耳边。/,
      subpage: "耳机收藏",
    },
  ];

  for (const room of rooms) {
    const response = await render(room.pathname);
    assert.equal(response.status, 200, room.pathname);
    const html = await response.text();
    assert.match(html, room.title);
    assert.match(html, room.copy);
    assert.doesNotMatch(html, /非本人实拍/);
    assert.match(
      html,
      new RegExp(
        `首页<\\/a><span[^>]*>\\/<\\/span><a href="\\/collections\\/">奇妙收藏馆<\\/a><span[^>]*>\\/<\\/span><span aria-current="page">${room.subpage}<\\/span>`,
      ),
    );
    assert.match(html, /aria-label="奇妙收藏馆分馆导航"/);
    assert.match(html, /href="\/collections\/anime\/"/);
    assert.match(html, /href="\/collections\/games\/"/);
    assert.match(html, /href="\/collections\/figures\/"/);
    assert.match(html, /href="\/collections\/fufu\/"/);
    assert.match(html, /href="\/collections\/controllers\/"/);
    assert.match(html, /href="\/collections\/devices\/"/);
    assert.match(html, /href="\/collections\/headphones\/"/);
    assert.match(html, /class="journey-navigation section-shell"/);
  }
});

test("keeps the former projects URL as a Logs compatibility page", async () => {
  const response = await render("/projects");
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.match(html, /<title>世界线日志 · SEKAI<\/title>/i);
  assert.match(html, /id="project-overview"/);
  assert.match(html, /EP\.017/);
  assert.match(html, /id="ep-017"/);
  assert.match(html, /EP\.016/);
  assert.match(html, /id="ep-016"/);
  assert.match(html, /EP\.015/);
  assert.match(html, /id="ep-015"/);
  assert.match(html, /EP\.014/);
  assert.match(html, /id="ep-014"/);
  assert.match(html, /EP\.013/);
  assert.match(html, /id="ep-013"/);
  assert.match(html, /EP\.012/);
  assert.match(html, /id="ep-012"/);
  assert.match(html, /id="ep-011"/);
  assert.match(html, /id="ep-010"/);
  assert.match(html, /记录小世界的成长/);
  assert.doesNotMatch(html, />制作档案</);
});

test("keeps the former anime and games URLs as noindex canonical compatibility pages", async () => {
  const compatibilityRoutes = [
    {
      pathname: "/anime",
      title: /<title>动画收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /看过的故事，也组成了我的世界/,
      canonicalPath: "/sekai-zero/collections/anime/",
    },
    {
      pathname: "/games",
      title: /<title>游戏收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
      copy: /玩过的世界，也值得收藏/,
      canonicalPath: "/sekai-zero/collections/games/",
    },
  ];

  for (const route of compatibilityRoutes) {
    const response = await render(route.pathname);
    assert.equal(response.status, 200, route.pathname);
    const html = await response.text();
    assert.match(html, route.title);
    assert.match(html, route.copy);
    assert.match(html, /<meta[^>]*name="robots"[^>]*content="[^"]*noindex[^"]*"/i);
    const canonicalMatch = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i);
    assert.ok(canonicalMatch, `${route.pathname} should expose a canonical URL`);
    assert.equal(new URL(canonicalMatch[1]).pathname, route.canonicalPath);
  }
});

test("publishes the project overview and complete release history only in Logs", async () => {
  const response = await render("/logs");
  assert.equal(response.status, 200);
  const logs = await response.text();

  assert.match(logs, /id="project-overview"/);
  assert.match(logs, /关于 SEKAI \/ 00 的制作记录/);
  assert.match(logs, /SEKAI \/ 00 的制作选择与更新/);
  assert.match(logs, /44 EPISODES/);
  assert.match(logs, /项目公开入口/);
  assert.match(logs, /打开公开网站/);
  assert.match(logs, /查看 GitHub 仓库/);
  assert.match(logs, /https:\/\/github\.com\/miku-qaq\/sekai-zero/);
  assert.match(logs, /EP\.018/);
  assert.match(logs, /id="ep-018"/);
  assert.match(logs, /把开发桌面搬到 Mac/);
  assert.match(logs, /EP\.017/);
  assert.match(logs, /id="ep-017"/);
  assert.match(logs, /手办/);
  assert.match(logs, /EP\.016/);
  assert.match(logs, /id="ep-016"/);
  assert.match(logs, /让收藏馆切换不再打断参观/);
  assert.match(logs, /EP\.015/);
  assert.match(logs, /id="ep-015"/);
  assert.match(logs, /Fufu/);
  assert.match(logs, /EP\.014/);
  assert.match(logs, /id="ep-014"/);
  assert.match(logs, /奇妙收藏馆/);
  assert.match(logs, /EP\.013/);
  assert.match(logs, /id="ep-013"/);
  assert.match(logs, /让导航终端找回自己的名字/);
  assert.match(logs, /EP\.012/);
  assert.match(logs, /id="ep-012"/);
  assert.match(logs, /把游戏足迹与视觉学习接进收藏系统/);
  assert.match(logs, /EP\.011/);
  assert.match(logs, /id="ep-011"/);
  assert.match(logs, /把看过的动画铺成一面收藏墙/);
  assert.match(logs, /EP\.010/);
  assert.match(logs, /id="ep-010"/);
  assert.match(logs, /把网站内容重新交还给访客/);
  assert.match(logs, /EP\.001/);
  assert.match(logs, /id="ep-001"/);

  const episodeIds = [...logs.matchAll(/id="ep-(\d{3})"/g)].map((match) => match[1]);
  assert.equal(episodeIds.length, 44);
  assert.deepEqual(episodeIds.slice(0, 3), ["044", "043", "042"]);
  assert.ok(logs.indexOf('id="ep-044"') < logs.indexOf('id="project-overview"'));
  assert.equal(new Set(episodeIds).size, episodeIds.length);
});

test("publishes the categorized directory with all confirmed destinations", async () => {
  const response = await render("/links");
  assert.equal(response.status, 200);
  const links = await response.text();

  assert.match(links, /id="route-bilibili"/);
  assert.match(links, /href="https:\/\/www\.bilibili\.com\/"/);
  assert.match(links, /哔哩哔哩 · Bilibili/);
  assert.match(links, /id="route-apple"/);
  assert.match(links, /href="https:\/\/www\.apple\.com\.cn\/"/);
  assert.match(links, /Apple 中国官网/);
  assert.match(links, /我喜欢 Apple 产品/);
  assert.match(links, /id="route-steam"/);
  assert.match(links, /href="https:\/\/store\.steampowered\.com\/"/);
  assert.match(links, /id="route-nintendo-switch"/);
  assert.match(
    links,
    /href="https:\/\/www\.nintendo\.com\/hk\/hardware\/switch\/index\.html"/,
  );
  assert.match(links, /Nintendo Switch 官方网站/);
  assert.match(links, /我最喜欢的游戏平台之一/);
  assert.match(links, /和 Steam 并列的最爱/);
  assert.match(links, /src="\/link-icons\/nintendo-switch\.svg"/);
  assert.equal(links.match(/<img[^>]*src="\/link-icons\//g)?.length, 14);
  assert.match(links, /id="route-cs231n-course"/);
  assert.match(links, /href="https:\/\/cs231n\.stanford\.edu\/"/);
  assert.match(links, /大模型系统学习笔记/);
  assert.match(links, /id="route-current-study-note"/);
  assert.match(links, /href="\/study\/#distributed-training-transformer-tp"/);
  assert.match(links, /https:\/\/github\.com\/miku-qaq\/sekai-zero/);
  assert.match(links, /https:\/\/web\.stanford\.edu\/class\/cs224n\//);
  assert.equal(links.match(/<a[^>]*id="route-/g)?.length, 16);
  for (const category of ["video", "games", "community", "shopping", "study", "site"]) {
    assert.match(links, new RegExp(`id="terminal-category-${category}"`));
  }
  for (const host of [
    "www.netflix.com",
    "www.xiaohongshu.com",
    "www.xiaoheihe.cn",
    "www.hpoi.net",
    "www.jd.com",
    "www.taobao.com",
    "www.pinduoduo.com",
  ]) {
    assert.ok(
      links.includes(`href="https://${host}/`),
      `${host} should be a real destination`,
    );
  }
  assert.doesNotMatch(links, /terminal-card-placeholder/);
  assert.doesNotMatch(links, /miku125194847@gmail\.com/);
});

test("keeps the Wonder Collection hub concise while linking all seven rooms", async () => {
  const response = await render("/collections");
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.match(html, /07 间/);
  assert.match(html, /284 条/);
  const entrance = html.match(
    /<a [^>]*href="\/collections\/games\/switch\/"[^>]*>[^]*?<\/a>/,
  )?.[0];
  assert.ok(entrance && html.indexOf(entrance) < html.indexOf('id="room-shelf"'));
  assert.match(entrance, /Switch 卡带展示柜/);
  assert.match(entrance, /data-generation="1"/);
  assert.match(entrance, /data-generation="2"/);
  assert.match(html, /收藏扭蛋机/);
  assert.match(html, /aria-label="转动旋钮，抽取一件收藏"/);
  const discovery = html.match(
    /<section[^>]*id="collection-discovery"[^]*?<\/section>/,
  )?.[0];
  assert.ok(discovery);
  assert.doesNotMatch(discovery, /选择随机收藏的展示方式|随机逛一件/);
  assert.match(html, /下一件喜欢，等你来发现。/);
  assert.match(html, /动画展柜/);
  assert.match(html, /游戏展柜/);
  assert.match(html, /手办收藏/);
  assert.match(html, /Fufu 收藏/);
  assert.match(html, /设备收藏/);
  assert.match(html, /耳机收藏/);
  assert.match(html, /href="\/collections\/anime\/"/);
  assert.match(html, /href="\/collections\/games\/"/);
  assert.match(html, /href="\/collections\/figures\/"/);
  assert.match(html, /href="\/collections\/fufu\/"/);
  assert.match(html, /href="\/collections\/controllers\/"/);
  assert.match(html, /href="\/collections\/devices\/"/);
  assert.match(html, /href="\/collections\/headphones\/"/);
  assert.match(html, /画册精选封面/);
  const visibleHtml = html.replaceAll("<!-- -->", "");
  assert.match(visibleHtml, /16 件/);
  assert.match(visibleHtml, /6 只毛绒/);
  assert.match(visibleHtml, /89 部已看/);
  assert.match(visibleHtml, /161 款记录/);

  // The hub is an overview, not a duplicate rendering of the full archives.
  assert.equal(html.match(/src="\/anime\/[^"]+\.webp"/g)?.length, 7);
  assert.equal(html.match(/src="\/games\/[^"]+\.webp"/g)?.length, 3);
  assert.doesNotMatch(html, /href="https:\/\/store\.steampowered\.com\/app\//);
});

test("publishes all 89 watched anime while initially rendering only 24 cards", async () => {
  const response = await render("/collections/anime");
  assert.equal(response.status, 200);
  const html = await response.text();
  const source = JSON.parse(
    await readFile(new URL("../content/anime-source.json", import.meta.url), "utf8"),
  );
  const catalog = JSON.parse(
    await readFile(new URL("../content/anime-catalog.json", import.meta.url), "utf8"),
  );

  assert.equal(source.length, 89);
  assert.equal(catalog.length, 89);
  assert.equal(new Set(source.map((entry) => entry.rawTitle)).size, 89);
  assert.equal(new Set(catalog.map((entry) => entry.id)).size, 89);
  assert.ok(catalog.every((entry) => !("aliases" in entry)));

  assert.match(html, /89 部/);
  assert.match(html, /aria-label="奇妙收藏馆分馆导航"/);
  assert.match(html, /动画展柜/);
  assert.match(html, /游戏展柜/);
  assert.match(html, /手办收藏/);
  assert.match(html, /Fufu 收藏/);
  assert.match(html, /href="\/collections\/games\/"/);
  assert.match(html, /href="\/collections\/figures\/"/);
  assert.match(html, /href="\/collections\/fufu\/"/);
  assert.match(html, /href="\/collections\/controllers\/"/);
  assert.match(html.replaceAll("<!-- -->", ""), /已显示 <strong>24<\/strong> \/ 89 部/);
  assert.match(html, /剩余 (?:<!-- -->)?65(?:<!-- -->)? 部/);
  assert.match(html, /灵笼 上半季/);
  assert.match(html, /魔女之旅/);
  assert.match(html, /樱花庄的宠物女孩/);
  assert.doesNotMatch(html, /孤独摇滚！|命运石之门/);
  assert.match(html, /动画资料与封面来源/);
  assert.match(html, /封面与作品资料索引来自 Bangumi/);
  assert.doesNotMatch(html, /heart beats|时速5cm|作品名、别名|aliases/i);

  const covers = [...html.matchAll(/src="(\/anime\/[^"]+\.webp)"/g)].map(
    (match) => match[1],
  );
  assert.equal(covers.length, 24);
  for (const cover of covers) {
    await access(new URL(`../public${cover}`, import.meta.url));
  }
});

test("publishes 146 played Steam games while keeping private activity data local", async () => {
  const response = await render("/collections/games");
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.match(html, /146 款/);
  assert.match(html, /146 张/);
  assert.match(html, /aria-label="奇妙收藏馆分馆导航"/);
  assert.match(html, /动画展柜/);
  assert.match(html, /游戏展柜/);
  assert.match(html, /手办收藏/);
  assert.match(html, /Fufu 收藏/);
  assert.match(html, /href="\/collections\/anime\/"/);
  assert.match(html, /href="\/collections\/figures\/"/);
  assert.match(html, /href="\/collections\/fufu\/"/);
  assert.match(html, /href="\/collections\/controllers\/"/);
  assert.match(html, /我的 Steam 游玩记录/);
  assert.match(html, /玩过 \/ 不排名/);
  assert.match(html, /游戏名称与封面版权归各自权利方所有/);
  assert.match(html, /Switch 卡带展示柜/);
  assert.match(html, /href="\/collections\/games\/switch\/"/);
  assert.match(html, /https:\/\/store\.steampowered\.com\/app\//);

  // Privacy disclosures may explain what is withheld, but no private field or
  // Steam account value may be serialized into the public document.
  assert.doesNotMatch(
    html,
    /"(?:playtime|lastPlayed|accountId|steamId|friends|token|auth|userdata)"\s*:/i,
  );
  assert.doesNotMatch(html, /\b(?:data-)?(?:playtime|lastplayed|accountid|steamid)=/i);
  assert.doesNotMatch(html, /\b7656119\d{10}\b/);
  assert.doesNotMatch(html, /STEAM \/ APP\s+\d+/i);
});

test("publishes 16 product-matched figures with stable archive numbers", async () => {
  const response = await render("/collections/figures");
  assert.equal(response.status, 200);
  const html = await response.text();
  const visibleHtml = html.replaceAll("<!-- -->", "");

  assert.match(html, /展柜收藏<\/dt><dd>16 件<\/dd>/);
  assert.match(html, /初音未来<\/dt><dd>06 件<\/dd>/);
  assert.match(html, /其他角色<\/dt><dd>10 件<\/dd>/);
  assert.match(html, /aria-label="16 件手办收藏"/);
  assert.equal(html.match(/id="figure-\d{3}-title"/g)?.length, 16);
  assert.doesNotMatch(html, /id="figure-003-title"/);
  assert.deepEqual(
    [...html.matchAll(/id="figure-(\d{3})-title"/g)].map((match) => match[1]),
    [
      "001",
      "002",
      "004",
      "005",
      "006",
      "007",
      "008",
      "009",
      "010",
      "011",
      "012",
      "013",
      "014",
      "015",
      "016",
      "017",
    ],
  );
  assert.deepEqual(
    [...visibleHtml.matchAll(/FIG \/ (\d{3})/g)].map((match) => match[1]),
    [
      "001",
      "002",
      "004",
      "005",
      "006",
      "007",
      "008",
      "009",
      "010",
      "011",
      "012",
      "013",
      "014",
      "015",
      "016",
      "017",
    ],
  );
  assert.match(html, /href="\/collections\/fufu\/"/);
  assert.match(html, /href="\/collections\/controllers\/"/);
  assert.match(html, /搜索角色、作品或款式/);
  assert.match(html, /aria-label="筛选手办角色"/);
  assert.match(visibleHtml, /当前展示 <strong>16<\/strong> \/\s*总计 16 件/);
  assert.match(html, /初音未来/);
  assert.match(html, /伊蕾娜/);
  assert.match(html, /芙莉莲/);
  assert.match(html, /Angel Beats!/);
  assert.doesNotMatch(html, /款式已核对<\/p>/);
  assert.equal(html.match(/src="\/figures\/figure-\d{3}\.webp"/g)?.length, 16);
  assert.equal(html.match(/aria-haspopup="dialog"/g)?.length, 16);
  assert.match(html, /超天酱/);
  assert.match(html, /图片与资料/);
  assert.match(html, /厂商与商品资料页/);
  assert.doesNotMatch(html, /角色待确认|NEEDS CONFIRMATION|PUBLIC \/ 01|PRIVATE \/ 02/);
  assert.doesNotMatch(html, /NEXT \/ 03[^]{0,160}本人拍摄的实物照片/);

  // Boundary copy may name withheld field categories. Actual financial,
  // order and date values must never be serialized into the public document.
  assert.doesNotMatch(html, /\b\d+(?:\.\d{1,2})?\s*(?:人民币|元|CNY|RMB)\b/i);
  assert.doesNotMatch(html, /[¥￥]\s*\d/);
  assert.doesNotMatch(html, /\b(?:19|20)\d{2}[/-]\d{1,2}(?:[/-]\d{1,2})?\b/);
  assert.doesNotMatch(html, /(?:order|订单)[-_:#：\s]*[A-Z0-9]{6,}/i);
  assert.doesNotMatch(html, /<time\b|data-(?:price|order|date|purchased-at)=/i);
});

test("publishes the six owner-confirmed Fufu with formal names and no transaction values", async () => {
  const response = await render("/collections/fufu");
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.match(html, /<title>Fufu 收藏 · 奇妙收藏馆 · SEKAI<\/title>/i);
  assert.match(html, /从寅 2022/);
  assert.match(html, /本人收藏<\/dt><dd>06 只<\/dd>/);
  assert.match(html, /aria-label="5 只生肖 Fufu 收藏"/);
  assert.equal(html.match(/id="(?:figure-003|fufu-zodiac-[^"]+)-title"/g)?.length, 6);
  assert.match(html, /id="figure-003-title"/);
  assert.match(
    html,
    /初音ミクシリーズ\u3000初音ミク\u3000ふわぷち\u3000どでかジャンボぬいぐるみ/,
  );
  assert.match(html, /初音ミク\u3000寅2022\u3000ふわふわぬいぐるみ\(LL\)/);
  assert.match(html, /初音ミク\u3000卯2023\u3000ふわぷち\u3000ぬいぐるみ（LL）/);
  assert.match(html, /初音ミク\u3000辰2024\u3000ふわぷち\u3000ぬいぐるみ（LL）/);
  assert.match(html, /初音ミク\u3000巳2025\u3000ふわぷち\u3000ぬいぐるみ（ＬＬ）/);
  assert.match(html, /初音ミク\u3000午2026\u3000ふわぷち\u3000ぬいぐるみ（LL）/);
  assert.match(html, /商品卡保留 SEGA 公布的正式名称/);
  assert.equal(html.match(/<img[^>]+src="\/fufu\/[^"]+\.webp"/g)?.length, 6);
  assert.match(html, /图片与资料/);
  assert.match(html, /SEGA 官方资料/);
  assert.match(html, /href="https:\/\/segaplaza\.jp\/goods\/120696\/"/);
  assert.match(html, /href="https:\/\/info\.miku\.sega\.jp\/16431"/);
  assert.match(html, /href="https:\/\/info\.miku\.sega\.jp\/17297"/);
  assert.match(html, /href="https:\/\/segaplaza\.jp\/goods\/120142\/"/);
  assert.match(html, /href="https:\/\/segaplaza\.jp\/goods\/120683\/"/);
  assert.match(html, /href="https:\/\/segaplaza\.jp\/goods\/120684\/"/);
  assert.match(html, /href="\/collections\/figures\/"/);

  const canonicalMatch = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i);
  assert.ok(canonicalMatch, "the Fufu room should expose a canonical URL");
  assert.equal(new URL(canonicalMatch[1]).pathname, "/sekai-zero/collections/fufu/");

  // Years identify the zodiac editions. Prices, order identifiers and full
  // transaction dates remain private and must not appear as public values.
  assert.doesNotMatch(html, /\b\d+(?:\.\d{1,2})?\s*(?:人民币|元|CNY|RMB)\b/i);
  assert.doesNotMatch(html, /[¥￥]\s*\d/);
  assert.doesNotMatch(html, /\b(?:19|20)\d{2}[/-]\d{1,2}(?:[/-]\d{1,2})?\b/);
  assert.doesNotMatch(html, /(?:order|订单)[-_:#：\s]*[A-Z0-9]{6,}/i);
  assert.doesNotMatch(html, /<time\b|data-(?:price|order|date|purchased-at)=/i);
});

test("renders the distributed-training outline while preserving earlier course notes", async () => {
  const response = await render("/study");
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.match(html, /大模型分布式训练系统/);
  assert.match(html, /大模型系统/);
  for (const chapter of [
    "transformer-tp",
    "collectives",
    "parallelism",
    "moe",
    "parallel-folding",
    "auto-parallel",
    "engineering",
    "questions",
  ]) {
    const id = `distributed-training-${chapter}`;
    const note = html.match(
      new RegExp(`<details\\b[^>]*id="${id}"[^>]*>([^]*?)</details>`),
    );
    assert.ok(note, `${id} should be present in server-rendered notes`);
    assert.match(html, new RegExp(`href="(?:/study/)?#${id}"`));
    assert.doesNotMatch(note[1], /RECALL CHECK|SOURCE CHECK/);
  }
  assert.match(
    html,
    /<details[^>]*id="distributed-training-transformer-tp"[^>]*data-current="true"/,
  );
  assert.doesNotMatch(
    html,
    /<details[^>]*id="cs224n-nlp-word-vectors"[^>]*data-current="true"/,
  );
  assert.match(html, /id="research-prompt-title"/);
  assert.match(html, /抽一道研究问题/);
  assert.match(html, /收起本篇/);
  assert.match(html, /本篇目录/);
  assert.match(html, /id="distributed-training-parallelism-section-6"/);
  assert.doesNotMatch(html, />点击标题展开完整笔记</);
  assert.match(html, /Column Parallel Linear/);
  assert.match(html, /Ring All-Reduce/);
  assert.match(html, /Sequence Parallelism/);
  assert.match(html, /Expert Replication/);
  assert.match(html, /MoE Parallel Folding: Heterogeneous Parallelism Mappings/);
  assert.match(html, /MIQP/);
  assert.match(html, /torch_npu/);
  assert.match(html, /为什么传统 Megatron 混合并行中的不同并行组存在设备映射约束？/);
  assert.match(
    html,
    /如何在 NVIDIA GPU 与 Ascend NPU 平台上开展可重复的分布式训练性能实验？/,
  );
  assert.match(html, /AI · 视觉与语言/);
  assert.match(html, /正在学/);
  assert.match(html, /NOTE \/ NLP-001/);
  assert.match(html, /id="cs224n-nlp-word-vectors"/);
  assert.match(html, /data-current="true"/);
  assert.equal(html.match(/data-current="true"/g)?.length, 1);
  assert.match(html, /CS224N 学习笔记 01：词语如何进入向量空间/);
  assert.match(html, /Skip-gram 究竟在预测什么/);
  assert.match(html, /不代表 Stanford 的正式选课、学籍或结课证明/);
  assert.match(html, /https:\/\/web\.stanford\.edu\/class\/cs224n\//);
  assert.match(
    html,
    /https:\/\/web\.stanford\.edu\/class\/cs224n\/slides_w26\/cs224n-2026-lecture02-wordvecs\.pdf/,
  );
  assert.match(html, /id="cs231n-image-classification-data-driven"/);
  assert.match(html, /NOTE \/ CV-001/);
  assert.match(html, /CS231n 学习回顾 01：图像分类为什么要从数据出发/);
  assert.match(html, /曾学习 · 回顾/);
  assert.match(html, /我之前学习过 Stanford CS231n 的公开课程资料/);
  assert.match(html, /不是结课证明或进度汇报/);
  assert.match(html, /https:\/\/cs231n\.stanford\.edu\//);
  assert.match(html, /https:\/\/cs231n\.stanford\.edu\/slides\/2026\/lecture_2\.pdf/);
  assert.match(html, /https:\/\/cs231n\.github\.io\/convolutional-networks\//);
  assert.doesNotMatch(html, /learning-queue/);
});

test("publishes only the owner-confirmed profile and one direct contact entry", async () => {
  const aboutResponse = await render("/about");
  assert.equal(aboutResponse.status, 200);
  const about = await aboutResponse.text();

  assert.match(about, /Mirena/);
  assert.match(about, /南京大学 · CS 在读/);
  assert.match(about, /动漫/);
  assert.match(about, /游戏/);
  assert.match(about, /Nintendo Switch/);
  assert.match(about, /Steam/);
  assert.match(about, /miku125194847@gmail\.com/);
  assert.match(about, /href="mailto:miku125194847@gmail\.com"/);
  for (const character of ["miku", "elaina", "bocchi"]) {
    assert.match(about, new RegExp(`href="/characters/${character}-v1\\.webp"`));
  }
  for (const name of ["初音未来", "伊蕾娜", "波奇"]) {
    assert.match(
      about,
      new RegExp(`aria-label="打开${name}角色画册" aria-haspopup="dialog"`),
    );
  }
  const portraitText = [
    ...about.matchAll(/<a\b[^>]*aria-haspopup="dialog"[^>]*>([\s\S]*?)<\/a>/g),
  ].map(([, card]) => card.replace(/<[^>]*>/g, "").trim());
  assert.deepEqual(portraitText, ["初音未来", "伊蕾娜", "波奇"]);
  assert.doesNotMatch(about, /<dialog\b/);
  assert.match(about, /sekai-friends-wide\.webp/);
  assert.doesNotMatch(about, /称呼、职业、所在地等现实信息尚未由主人公开/);

  const [homepageResponse, linksResponse] = await Promise.all([
    render("/"),
    render("/links"),
  ]);
  const [homepage, links] = await Promise.all([
    homepageResponse.text(),
    linksResponse.text(),
  ]);
  assert.doesNotMatch(homepage, /miku125194847@gmail\.com/);
  assert.doesNotMatch(links, /miku125194847@gmail\.com/);
  assert.match(links, /联系 Mirena/);
  assert.match(links, /href="\/about\/#contact"/);
});

test("keeps navigation, deep links and playful interactions within safe boundaries", async () => {
  const [
    page,
    siteContent,
    packageJson,
    header,
    layout,
    share,
    gacha,
    studyNotebook,
    studyContent,
    projectsPage,
    projectsContent,
    animeCompatibilityPage,
    gamesCompatibilityPage,
    collectionsContent,
    figuresContent,
    figuresPage,
    figureCatalog,
    fufuContent,
    fufuPage,
    animeCatalogComponent,
    gameCatalogComponent,
    sitePaths,
    profileContent,
    releasesContent,
    nowContent,
    journeyNavigation,
    pageMasthead,
    worldMap,
    linkTerminal,
    linksContent,
    favoriteChannelsComponent,
    collectionNavigation,
    collectionLink,
    collectionsPage,
  ] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../content/site.ts", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
    readFile(new URL("../app/components/site-header.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/share-button.tsx", import.meta.url), "utf8"),
    readFile(
      new URL("../app/components/dimensional-gacha.tsx", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../app/components/study-notebook.tsx", import.meta.url), "utf8"),
    readFile(new URL("../content/study.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/projects/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../content/projects.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/anime/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/games/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../content/collections.ts", import.meta.url), "utf8"),
    readFile(new URL("../content/figures.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/collections/figures/page.tsx", import.meta.url), "utf8"),
    readFile(
      new URL("../app/collections/figures/figure-catalog.tsx", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../content/fufu.ts", import.meta.url), "utf8"),
    readFile(new URL("../app/collections/fufu/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/collections/anime-catalog.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/collections/game-catalog.tsx", import.meta.url), "utf8"),
    readFile(new URL("../lib/site-path.ts", import.meta.url), "utf8"),
    readFile(new URL("../content/profile.ts", import.meta.url), "utf8"),
    readFile(new URL("../content/releases.ts", import.meta.url), "utf8"),
    readFile(new URL("../content/now.ts", import.meta.url), "utf8"),
    readFile(
      new URL("../app/components/journey-navigation.tsx", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../app/components/page-masthead.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/world-map.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/components/link-terminal.tsx", import.meta.url), "utf8"),
    readFile(new URL("../content/links.ts", import.meta.url), "utf8"),
    readFile(
      new URL("../app/components/favorite-channels.tsx", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../app/collections/collection-navigation.tsx", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../app/collections/collection-link.tsx", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../app/collections/page.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(siteContent, /export const worldRoutes/);
  assert.match(siteContent, /href: "\/about\/"/);
  assert.match(siteContent, /href: "\/collections\/"/);
  assert.match(siteContent, /href: "\/study\/"/);
  assert.match(siteContent, /href: "\/links\/"/);
  assert.match(siteContent, /href: "\/logs\/"/);
  assert.doesNotMatch(siteContent, /href: "\/(?:anime|games|projects)\/"/);
  assert.match(siteContent, /favoriteChannels/);
  assert.match(siteContent, /dimensionalFortunes/);
  assert.match(siteContent, /href: "\/logs\/#project-overview"/);
  assert.match(packageJson, /"name": "sekai-zero-personal-site"/);
  assert.doesNotMatch(page, /Roadmap|featuredContent|fieldNotes/);
  assert.doesNotMatch(page, /SkeletonPreview|codex-preview/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton|drizzle-kit/);

  assert.match(header, /siteConfig\.navigation\.map/);
  assert.match(header, /sitePath\(item\.href\)/);
  assert.match(header, /<details className="mobile-menu"/);
  assert.match(header, /<summary[\s\S]*?aria-controls="mobile-navigation"/);
  assert.match(header, /event\.key === "Escape"/);
  assert.match(header, /aria-current/);
  assert.match(header, /function isCurrentNavigationPath/);
  assert.match(header, /currentPath\.startsWith\(`\$\{targetPath\}\/`\)/);
  assert.match(header, /href === "\/collections\/"/);
  assert.match(header, /\/\(\?:anime\|games\)\$/);
  assert.match(header, /return "light"/);
  assert.match(layout, /themeInitializationScript/);
  assert.match(layout, /data-theme="light"/);
  assert.match(layout, /sekai-channel/);
  assert.match(layout, /subpages\.css/);
  assert.match(share, /manualUrl/);
  assert.match(share, /aria-live="polite"/);
  assert.match(gacha, /aria-busy=/);
  assert.match(gacha, /aria-atomic="true"/);

  // Initial Study deep links reveal content without an unexpected smooth jump;
  // later user-driven hash changes may animate unless reduced motion is enabled.
  assert.match(studyNotebook, /syncHashTarget\("auto"\)/);
  assert.match(studyNotebook, /handleHashChange = \(\) => syncHashTarget\("smooth"\)/);
  assert.match(studyNotebook, /setFilter\("all"\)/);
  assert.match(studyNotebook, /setQuery\(""\)/);
  assert.match(studyNotebook, /target\.open = true/);
  assert.match(studyNotebook, /target\.scrollIntoView/);
  assert.match(studyNotebook, /HTMLDetailsElement/);
  assert.match(studyNotebook, /navigator\.clipboard\.writeText/);
  assert.match(studyNotebook, /sitePath\("\/study\/#archive-title"\)/);
  assert.match(studyContent, /not course completion or formal/);
  assert.match(studyContent, /category: "ai"/);
  assert.match(studyContent, /publisher: "Stanford University"/);

  // Compatibility URLs remain readable without becoming public navigation
  // destinations or competing with their canonical pages in search.
  assert.match(projectsPage, /import LogsPage from "\.\.\/logs\/page"/);
  assert.match(
    projectsPage,
    /alternates: \{ canonical: absoluteSiteUrl\("logs\/"\) \}/,
  );
  assert.match(projectsPage, /robots: \{ index: false, follow: true \}/);
  assert.match(
    animeCompatibilityPage,
    /import CollectionsAnimePage from "\.\.\/collections\/anime\/page"/,
  );
  assert.match(
    animeCompatibilityPage,
    /alternates: \{ canonical: absoluteSiteUrl\("collections\/anime\/"\) \}/,
  );
  assert.match(
    gamesCompatibilityPage,
    /import CollectionsGamesPage from "\.\.\/collections\/games\/page"/,
  );
  assert.match(
    gamesCompatibilityPage,
    /alternates: \{ canonical: absoluteSiteUrl\("collections\/games\/"\) \}/,
  );
  assert.match(animeCompatibilityPage, /robots: \{ index: false, follow: true \}/);
  assert.match(gamesCompatibilityPage, /robots: \{ index: false, follow: true \}/);
  assert.match(projectsContent, /not a claim about traffic, clients, revenue/);
  assert.doesNotMatch(projectsContent, /WAITING FOR VERIFIED WORK/);
  assert.doesNotMatch(projectsContent, /访问量|收入|客户评价|转化率/);

  // Every internal URL passes through the base-path helper so GitHub Pages and
  // root-domain builds share one content model.
  assert.match(sitePaths, /NEXT_PUBLIC_BASE_PATH/);
  assert.match(sitePaths, /const basePath = segment \? `\/\$\{segment\}` : ""/);
  assert.match(sitePaths, /pathname\.startsWith\("#"\)/);
  assert.match(profileContent, /Owner-confirmed public profile data/);
  assert.match(profileContent, /handle: "Mirena"/);
  assert.match(profileContent, /academicStatus: "南京大学 · CS 在读"/);
  assert.match(profileContent, /email: "miku125194847@gmail\.com"/);
  assert.match(releasesContent, /episode: "EP\.018"/);
  assert.match(releasesContent, /MACOS HANDOFF \/ READY/);
  assert.match(releasesContent, /episode: "EP\.017"/);
  assert.match(releasesContent, /手办/);
  assert.match(releasesContent, /episode: "EP\.016"/);
  assert.match(releasesContent, /COLLECTION SPA NAVIGATION/);
  assert.match(releasesContent, /episode: "EP\.015"/);
  assert.match(releasesContent, /Fufu/);
  assert.match(releasesContent, /episode: "EP\.014"/);
  assert.match(releasesContent, /奇妙收藏馆/);
  assert.match(releasesContent, /episode: "EP\.012"/);
  assert.match(releasesContent, /GAMES \/ 146 · CV-001/);
  assert.match(releasesContent, /episode: "EP\.011"/);
  assert.match(releasesContent, /ANIME COLLECTION \/ 89/);
  assert.match(releasesContent, /episode: "EP\.010"/);
  assert.match(releasesContent, /VISITOR-FIRST CONTENT/);
  assert.match(nowContent, /status: "学习笔记"/);
  assert.match(nowContent, /status: "游戏平台"/);
  assert.match(nowContent, /status: "常用网站"/);
  assert.match(nowContent, /updatedAt: "2026\.10\.31"/);
  assert.doesNotMatch(nowContent, /EP\.010|最近更新/);

  assert.match(collectionsContent, /href: "\/collections\/anime\/"/);
  assert.match(collectionsContent, /href: "\/collections\/games\/"/);
  assert.match(collectionsContent, /href: "\/collections\/figures\/"/);
  assert.match(collectionsContent, /href: "\/collections\/fufu\/"/);
  assert.match(collectionsContent, /count: animeCatalog\.length/);
  assert.match(collectionsContent, /count: gameCatalog\.length/);
  assert.match(collectionsContent, /count: figureCollection\.length/);
  assert.match(collectionsContent, /count: fufuCollection\.length/);
  assert.match(collectionLink, /^"use client";/);
  assert.match(collectionLink, /import Link from "next\/link"/);
  assert.match(collectionLink, /legacyBehavior/);
  assert.match(collectionLink, /href=\{sitePath\(href\)\}/);
  assert.doesNotMatch(collectionLink, /window\.location|location\.assign/);
  assert.match(collectionNavigation, /import \{ CollectionLink \}/);
  assert.match(collectionNavigation, /href=\{room\.href\}/);
  assert.match(collectionNavigation, /scroll=\{false\}/);
  assert.doesNotMatch(collectionNavigation, /<a\b/);
  assert.match(collectionsPage, /import \{ CollectionLink \}/);
  assert.doesNotMatch(collectionsPage, /<a[^>]+href=\{sitePath\([^)]*collections/);
  const figureCollectionSource = figuresContent.match(
    /export const figureCollection:[^=]+ = \[([^]*?)\] as const;/,
  );
  assert.ok(figureCollectionSource, "figures.ts should expose the typed collection");
  assert.equal(figuresContent.match(/id: "figure-\d{3}"/g)?.length, 16);
  assert.doesNotMatch(figuresContent, /id: "figure-003"/);
  assert.equal(figureCollectionSource[1].match(/character: "初音未来"/g)?.length, 6);
  assert.equal(
    figureCollectionSource[1].match(/verification: "product-confirmed"/g)?.length,
    16,
  );
  assert.equal(
    figureCollectionSource[1].match(/image: "\/figures\/figure-\d{3}\.webp"/g)?.length,
    16,
  );
  assert.match(figuresContent, /work: string;/);
  assert.match(figuresContent, /product: FigureProductDetails;/);
  assert.match(
    figuresContent,
    /id: "figure-017"[^]*?character: "初音未来"[^]*?work: "初音未来"/,
  );
  assert.doesNotMatch(
    figuresContent,
    /verification: "pending"|character: "角色待确认"|format: "待确认"/,
  );
  assert.match(figuresPage, /<FigureCatalog \/>/);
  assert.doesNotMatch(figuresPage, /PUBLIC \/ 01|PRIVATE \/ 02|NEXT \/ 03/);
  assert.match(figureCatalog, /^"use client";/);
  assert.match(figureCatalog, /id\.replace\("figure-", ""\)/);
  assert.match(figureCatalog, /data-record=\{`FIG \/ \$\{number\}/);
  assert.doesNotMatch(figureCatalog, /index \+ 1|角色待确认|NEEDS CONFIRMATION/);
  assert.equal(fufuContent.match(/id: "(?:figure-003|fufu-zodiac-[^"]+)"/g)?.length, 6);
  assert.equal(fufuContent.match(/id: "figure-003"/g)?.length, 1);
  assert.match(fufuContent, /初音ミク\u3000寅2022\u3000ふわふわぬいぐるみ\(LL\)/);
  assert.match(
    fufuContent,
    /初音ミク\u3000巳2025\u3000ふわぷち\u3000ぬいぐるみ（ＬＬ）/,
  );
  assert.match(fufuContent, /初音ミク\u3000午2026\u3000ふわぷち\u3000ぬいぐるみ（LL）/);
  assert.doesNotMatch(
    fufuContent,
    /^\s*(?:price|cost|amount|currency|order|orderId|purchaseDate|purchasedAt|shop|batch):/im,
  );
  assert.match(fufuPage, /export const dynamic = "force-static"/);
  assert.match(
    fufuPage,
    /alternates: \{ canonical: absoluteSiteUrl\("collections\/fufu\/"\) \}/,
  );
  assert.match(fufuPage, /<CollectionNavigation\s+current="fufu"\s/);
  assert.match(animeCatalogComponent, /const PAGE_SIZE = 24/);
  assert.match(animeCatalogComponent, /visibleEntries\.slice\(0, visibleLimit\)/);
  assert.match(gameCatalogComponent, /const PAGE_SIZE = 24/);
  assert.match(gameCatalogComponent, /filteredGames\.slice\(0, visibleLimit\)/);

  // Mastheads, page hand-offs and homepage cards all derive from one registry.
  assert.match(pageMasthead, /worldRoutes\.find/);
  assert.match(pageMasthead, /currentHref: WorldRouteHref/);
  assert.match(pageMasthead, /sitePath\(route\.href\)/);
  assert.match(pageMasthead, /route\.navLabel/);
  assert.match(pageMasthead, /subpageLabel/);
  assert.match(journeyNavigation, /worldRoutes\.findIndex/);
  assert.match(journeyNavigation, /currentHref: WorldRouteHref/);
  assert.match(journeyNavigation, /next\.navLabel/);
  assert.match(worldMap, /worldRoutes\.map/);
  assert.match(worldMap, /sitePath\(route\.href\)/);

  // Random recommendation only highlights and scrolls to a card. Opening the
  // destination remains an explicit visitor action on the rendered anchor.
  assert.match(linkTerminal, /function recommendRandomEntry\(/);
  assert.match(linkTerminal, /setRecommendedId\(entry\.id\)/);
  assert.match(linkTerminal, /card\.scrollIntoView/);
  assert.match(linkTerminal, /data-recommended=/);
  assert.doesNotMatch(
    linkTerminal,
    /window\.open|window\.location|location\.assign|location\.href/,
  );
  assert.match(linksContent, /id: "bilibili"/);
  assert.match(linksContent, /id: "apple"/);
  assert.match(linksContent, /export const linkCategories/);

  // Character portraits keep theme selection and useful destination links,
  // without simulated connection or synchronization status.
  assert.match(favoriteChannelsComponent, /@\/lib\/character-channel/);
  assert.match(favoriteChannelsComponent, /active\.image/);
  assert.match(favoriteChannelsComponent, /active\.program\.href/);
  assert.match(favoriteChannelsComponent, /aria-pressed=\{selected\}/);
  assert.doesNotMatch(favoriteChannelsComponent, /active\.sync|role="meter"/);
});

test("publishes exactly the four owner-confirmed controllers with local product images", async () => {
  const response = await render("/collections/controllers");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /收藏手柄<\/dt><dd>04 只<\/dd>/);
  assert.match(html, /品牌<\/dt><dd>03 个<\/dd>/);
  assert.match(html, /角色联名<\/dt><dd>01 款<\/dd>/);
  assert.match(html, /aria-label="4 只手柄收藏"/);
  assert.equal(html.match(/<h3[^>]*id="controller-[^"]+-title"/g)?.length, 4);
  assert.equal(html.match(/src="\/controllers\/[^"\s]+\.webp"/g)?.length, 4);
  assert.equal(html.match(/aria-haspopup="dialog"/g)?.length, 4);
  for (const name of [
    "Xbox 无线手柄",
    "Series X|S 标准款 · 碳黑",
    "Nintendo Switch Pro 手柄",
    "Nintendo Switch 2 Pro 手柄",
    "飞智八爪鱼 4",
    "《原神》八重神子联名版",
  ])
    assert.ok(html.includes(name));
  assert.match(html, /图片与资料/);
  assert.match(html, /Xbox · Nintendo · WHOTAO/);
  assert.doesNotMatch(html, /[¥￥]\s*\d|data-(?:price|order|date|purchased-at)=/i);
});

test("publishes the four confirmed Apple and Nintendo devices without invented ownership details", async () => {
  const response = await render("/collections/devices");
  assert.equal(response.status, 200);
  const html = await response.text();

  assert.match(html, /<title>设备收藏 · 奇妙收藏馆 · SEKAI<\/title>/);
  assert.match(html, /日常与游戏，都有它们。/);
  assert.match(html, /aria-label="4 件设备收藏"/);
  assert.match(html, /aria-label="设备品牌"/);
  assert.match(html, /<button\b[^>]*aria-pressed="true"[^>]*>全部<\/button>/);
  for (const brand of ["Apple", "Nintendo"]) {
    assert.match(html, new RegExp(`<button\\b[^>]*>${brand}<\\/button>`));
    assert.match(html.replaceAll("<!-- -->", ""), new RegExp(`${brand} 官方`));
  }
  assert.deepEqual(
    [...html.matchAll(/<h3[^>]*id="(device-[^"]+)-title"/g)].map((match) => match[1]),
    [
      "device-nintendo-switch",
      "device-nintendo-switch-2",
      "device-iphone-17-pro",
      "device-ipad-pro-m5",
    ],
  );
  for (const [id, title] of [
    ["device-nintendo-switch", "Nintendo Switch"],
    ["device-nintendo-switch-2", "Nintendo Switch 2"],
    ["device-iphone-17-pro", "iPhone 17 Pro"],
    ["device-ipad-pro-m5", "iPad Pro"],
  ]) {
    assert.match(html, new RegExp(`<h3[^>]*id="${id}-title">${title}<\\/h3>`));
  }
  assert.match(html, /href="\/collections\/controllers\/"/);
  assert.match(html, /href="\/collections\/gallery\/\?room=devices"/);
  assert.match(html, /OLED 款式/);
  assert.match(html, /普通版/);
  assert.match(html, /星宇橙色/);
  assert.match(html, /13 英寸 · M5 · 深空黑色/);
  assert.doesNotMatch(html, /版本待补充/);
  for (const officialUrl of [
    "https://www.nintendo.com/hk/hardware/detail/switch-oled/index.html",
    "https://www.nintendo.com/hk/hardware/switch2/index.html",
    "https://www.apple.com.cn/newsroom/2025/09/apple-unveils-iphone-17-pro-and-iphone-17-pro-max-cn/",
    "https://www.apple.com.cn/ipad-pro/",
  ]) {
    assert.ok(
      html.includes(`href="${officialUrl}"`),
      `${officialUrl} should link to the confirmed model's official information`,
    );
  }

  const canonicalMatch = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i);
  assert.ok(canonicalMatch, "the devices room should expose a canonical URL");
  assert.equal(new URL(canonicalMatch[1]).pathname, "/sekai-zero/collections/devices/");
  assert.doesNotMatch(
    html,
    /[¥￥]\s*\d|\b\d+(?:\.\d{1,2})?\s*(?:人民币|元|CNY|RMB)\b/i,
  );
  assert.doesNotMatch(html, /(?:序列号|购买日期|购入日期|订单号)/);
  assert.doesNotMatch(
    html,
    /data-(?:price|serial(?:-number)?|order|date|purchased-at|purchase-date)=|"(?:price|serialNumber|serial|orderId|purchaseDate|purchasedAt)"\s*:/i,
  );
});

test("publishes four headphones separately while preserving migrated Apple IDs", async () => {
  const response = await render("/collections/headphones");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>耳机收藏 · 奇妙收藏馆 · SEKAI<\/title>/);
  assert.match(html, /喜欢的声音，留在耳边。/);
  assert.match(html, /aria-label="4 副耳机收藏"/);
  assert.match(html, /aria-label="耳机品牌"/);
  assert.match(html, /<button\b[^>]*aria-pressed="true"[^>]*>全部<\/button>/);
  for (const brand of ["Sony", "Apple"]) {
    assert.match(html, new RegExp(`<button\\b[^>]*>${brand}<\\/button>`));
    assert.match(html.replaceAll("<!-- -->", ""), new RegExp(`${brand} 官方`));
  }
  const headphoneIds = [...html.matchAll(/<h3[^>]*id="([^"]+)-title"/g)].map(
    (match) => match[1],
  );
  assert.equal(headphoneIds.length, 4);
  assert.equal(new Set(headphoneIds).size, 4);
  assert.deepEqual(headphoneIds, [
    "device-airpods-pro-3",
    "device-airpods-max-2",
    "headphone-sony-wh-1000xm5",
    "headphone-sony-wh-1000xm6",
  ]);
  for (const [id, title] of [
    ["device-airpods-pro-3", "AirPods Pro 3"],
    ["device-airpods-max-2", "AirPods Max 2"],
    ["headphone-sony-wh-1000xm5", "Sony WH-1000XM5"],
    ["headphone-sony-wh-1000xm6", "Sony WH-1000XM6"],
  ]) {
    assert.ok(headphoneIds.includes(id), `${id} must retain its existing deep link`);
    assert.match(html, new RegExp(`<h3[^>]*id="${id}-title">${title}<\\/h3>`));
  }
  assert.match(html, /午夜色/);
  assert.match(html, /铂金银/);
  assert.match(html, /黑色/);
  for (const officialUrl of [
    "https://www.apple.com.cn/airpods-pro/",
    "https://www.apple.com.cn/airpods-max/",
    "https://www.sonystyle.com.cn/products/headphone/wh_1000xm5/wh_1000xm5_s.html",
    "https://www.sonystyle.com.cn/products/headphone/wh_1000xm6/wh_1000xm6_b.html",
  ]) {
    assert.ok(html.includes(`href="${officialUrl}"`));
  }
  assert.doesNotMatch(
    html,
    /[¥￥]\s*\d|\b\d+(?:\.\d{1,2})?\s*(?:人民币|元|CNY|RMB)\b/i,
  );
  assert.doesNotMatch(html, /(?:序列号|购买日期|购入日期|订单号)/);
  assert.doesNotMatch(
    html,
    /data-(?:price|serial(?:-number)?|order|date|purchased-at|purchase-date)=|"(?:price|serialNumber|serial|orderId|purchaseDate|purchasedAt)"\s*:/i,
  );
  assert.match(html, /href="\/collections\/devices\/"/);
  assert.match(html, /href="\/collections\/gallery\/\?room=headphones"/);
  const canonicalMatch = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i);
  assert.ok(canonicalMatch, "the headphones room should expose a canonical URL");
  assert.equal(
    new URL(canonicalMatch[1]).pathname,
    "/sekai-zero/collections/headphones/",
  );
});

test("serves a textbook chapter from the Worker and gives an unknown lesson a 404", async () => {
  const page = await render("/infra/course/pointers");
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /指针、地址与对象的寿命/);
  assert.match(html, /id="simulator"/);
  assert.match(html, /href="\/infra-labs\/pointers\.cpp"/);
  const unknown = await render("/infra/course/not-a-lesson");
  assert.equal(unknown.status, 404);
});
