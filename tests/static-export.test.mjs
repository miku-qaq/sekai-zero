import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, readFile, readdir } from "node:fs/promises";
import { sep } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { activities } from "../content/infra/interactives.ts";
import { books, chapters, projects } from "../content/infra/books/library.ts";
import { catalog } from "../content/infra/catalog.ts";

function normalizedBasePath() {
  const value = process.env.PAGES_BASE_PATH?.trim().replace(/^\/+|\/+$/g, "");
  return value ? `/${value}` : "";
}

async function readExportedPage(path) {
  const output = new URL(`../dist/pages/${path}`, import.meta.url);
  await access(output);
  return readFile(output, "utf8");
}

async function assertImageRenditions(id, variants, ...pages) {
  const base = normalizedBasePath();
  const model = await readFile(
    new URL(`../dist/pages/models/${id}.glb`, import.meta.url),
  );
  const revision = createHash("sha256").update(model).digest("hex").slice(0, 12);
  for (const [suffix, width] of variants) {
    const url = `/models/${id}${suffix}.webp`;
    const data = await readFile(new URL("../dist/pages" + url, import.meta.url));
    const meta = await sharp(data).metadata();
    assert.deepEqual(
      [meta.format, meta.width, meta.height],
      ["webp", width, (width * 9) / 16],
      url,
    );
    for (const html of pages)
      assert.ok(html.includes(`${base}${url}?v=${revision} ${width}w`), url);
  }
}

async function assertRouteArtifacts(htmlPath, html) {
  const route = "/" + htmlPath.slice(0, -"index.html".length);
  const payload = await readExportedPage(htmlPath.replace(/index\.html$/, "index.txt"));
  assert.ok(
    payload.includes(JSON.stringify("route:" + route)),
    "missing Flight route " + route,
  );
  if (route !== "/") {
    const legacyPath = route.slice(1, -1) + ".html";
    assert.equal(await readExportedPage(legacyPath), html, legacyPath);
  }
}

function assertBasePathSafeReferences(html, pagePath, basePath) {
  const localReferences = [...html.matchAll(/\b(?:src|href)="(\/[^"#?]+)[^"]*"/g)].map(
    (match) => match[1],
  );

  assert.ok(localReferences.length > 0, `expected local resources in ${pagePath}`);

  return Promise.all(
    [...new Set(localReferences)].map(async (reference) => {
      assert.ok(
        !basePath || reference.startsWith(`${basePath}/`),
        `resource is missing the Pages prefix in ${pagePath}: ${reference}`,
      );

      const artifactPath = decodeURIComponent(
        (basePath ? reference.slice(basePath.length) : reference).replace(/^\/+/, ""),
      );
      if (artifactPath) {
        await access(new URL(`../dist/pages/${artifactPath}`, import.meta.url));
      }
    }),
  );
}

test("exports the visitor-first multi-page site for GitHub Pages", async () => {
  const basePath = normalizedBasePath();
  const clientManifest = JSON.parse(
    await readFile(
      new URL("../dist/client/.vite/manifest.json", import.meta.url),
      "utf8",
    ),
  );
  assert.ok(
    Object.values(clientManifest).some(
      (entry) => entry.name === "collection-link" && entry.isDynamicEntry,
    ),
    "collection navigation must be available as a hydrated client boundary",
  );
  assert.ok(
    clientManifest["virtual:vinext-app-browser-entry"]?.isEntry,
    "the navigation runtime must be included in the export",
  );

  const pages = [
    { path: "index.html", title: /<title>SEKAI \/ 00 · 个人次元站<\/title>/i },
    { path: "about/index.html", title: /<title>关于我 · SEKAI<\/title>/i },
    {
      path: "collections/index.html",
      title: /<title>奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "collections/anime/index.html",
      title: /<title>动画收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "collections/games/index.html",
      title: /<title>游戏收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "collections/figures/index.html",
      title: /<title>手办收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "collections/fufu/index.html",
      title: /<title>Fufu 收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "collections/gallery/index.html",
      title: /<title>收藏画册 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "collections/controllers/index.html",
      title: /<title>手柄收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "collections/devices/index.html",
      title: /<title>设备收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "collections/headphones/index.html",
      title: /<title>耳机收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "study/index.html",
      title: /<title>计算机学习笔记 · SEKAI<\/title>/i,
    },
    { path: "links/index.html", title: /<title>导航终端 · SEKAI<\/title>/i },
    { path: "logs/index.html", title: /<title>世界线日志 · SEKAI<\/title>/i },
    // Keep former routes readable for old bookmarks, but not as canonical
    // navigation destinations. Metadata and bodies are checked below.
    {
      path: "anime/index.html",
      title: /<title>动画收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "games/index.html",
      title: /<title>游戏收藏 · 奇妙收藏馆 · SEKAI<\/title>/i,
    },
    {
      path: "projects/index.html",
      title: /<title>世界线日志 · SEKAI<\/title>/i,
    },
  ];
  assert.equal(pages.length, 17, "original personal-site routes remain present");

  const stationSources = [];
  for (const [attr, file] of [
    ["src", "lakeside-station.webp"],
    ["srcset", "lakeside-station-small.webp"],
  ]) {
    const bytes = await readFile(
      new URL(`../dist/pages/artwork/${file}`, import.meta.url),
    );
    const rev = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    stationSources.push(`${attr}="${basePath}/artwork/${file}?v=${rev}"`);
  }

  const exported = new Map();
  for (const page of pages) {
    const html = await readExportedPage(page.path);
    exported.set(page.path, html);
    await assertRouteArtifacts(page.path, html);

    assert.match(html, /<html[^>]*lang="zh-CN"/i);
    assert.match(html, /<html[^>]*data-theme="light"/i);
    assert.match(html, page.title);
    assert.match(html, /class="site-sky"/);
    for (const source of stationSources)
      assert.ok(html.toLowerCase().includes(source), source);
    assert.doesNotMatch(html, /localhost(?::\d+)?/i);
    if (page.path !== "index.html") {
      assert.match(html, /class="journey-navigation section-shell"/);
      assert.match(html, /class="journey-link journey-previous"/);
      assert.match(html, /返回首页/);
    }

    await assertBasePathSafeReferences(html, page.path, basePath);
  }

  const homepage = exported.get("index.html");
  assert.match(
    homepage,
    new RegExp(`src="${basePath}/artwork/rooftop-session\\.webp"`),
  );
  for (const frame of ["study", "play", "screen"]) {
    const asset = `artwork/clubroom/${frame}.webp`;
    assert.ok(homepage.includes(`src="${basePath}/${asset}"`), asset);
    await access(new URL(`../dist/pages/${asset}`, import.meta.url));
  }
  assert.match(homepage, /Mirena/);
  assert.match(homepage, /南京大学 CS 在读/);
  assert.match(homepage, /大模型分布式训练系统/);
  assert.match(homepage, /我的三位二次元老婆/);
  assert.match(homepage, /初音未来/);
  assert.match(homepage, /伊蕾娜/);
  assert.match(homepage, /波奇/);
  assert.match(homepage, /切换封面插画/);
  assert.match(homepage, /name="home-cover"/);
  assert.match(homepage, /抽一张今天的次元签/);
  assert.match(
    homepage,
    new RegExp(`href="${basePath}/study/#distributed-training-transformer-tp"`),
  );

  for (const route of ["about", "collections", "study", "links", "logs"]) {
    assert.match(homepage, new RegExp(`href="${basePath}/${route}/"`));
  }
  const routeOrder = ["about", "collections", "study", "links", "logs"].map((route) =>
    homepage.indexOf(`href="${basePath}/${route}/"`),
  );
  assert.ok(routeOrder.every((position) => position >= 0));
  assert.deepEqual(
    routeOrder,
    routeOrder.toSorted((left, right) => left - right),
  );
  assert.doesNotMatch(homepage, new RegExp(`href="${basePath}/(?:anime|games)/"`));
  assert.doesNotMatch(homepage, new RegExp(`href="${basePath}/projects/"`));
  assert.doesNotMatch(
    homepage,
    /EP\.010|PROJECT OVERVIEW|ROADMAP|PHASE\s*0\d|制作档案/i,
  );
  assert.doesNotMatch(homepage, /miku125194847@gmail\.com/);

  const about = exported.get("about/index.html");
  assert.match(about, /Mirena/);
  assert.match(about, /南京大学 · CS 在读/);
  assert.match(about, /href="mailto:miku125194847@gmail\.com"/);
  assert.doesNotMatch(about, /href="[^"]*\/mailto:/);
  assert.match(about, /学习与收藏/);
  assert.match(about, new RegExp(`href="${basePath}/collections/"`));

  const study = exported.get("study/index.html");
  assert.match(study, /大模型分布式训练系统/);
  assert.match(study, /大模型系统/);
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
    assert.match(study, new RegExp(`<details\\b[^>]*id="${id}"`));
    assert.match(study, new RegExp(`href="(?:${basePath}/study/)?#${id}"`));
  }
  assert.match(
    study,
    /<details[^>]*id="distributed-training-transformer-tp"[^>]*data-current="true"/,
  );
  assert.equal(study.match(/data-current="true"/g)?.length, 1);
  assert.match(study, /MoE Parallel Folding: Heterogeneous Parallelism Mappings/);
  assert.match(
    study,
    /如何在 NVIDIA GPU 与 Ascend NPU 平台上开展可重复的分布式训练性能实验？/,
  );
  assert.match(study, /NOTE \/ NLP-001/);
  assert.match(study, /AI · 视觉与语言/);
  assert.match(study, /CS224N 学习笔记 01：词语如何进入向量空间/);
  assert.match(study, /https:\/\/web\.stanford\.edu\/class\/cs224n\//);
  assert.match(
    study,
    /https:\/\/web\.stanford\.edu\/class\/cs224n\/slides_w26\/cs224n-2026-lecture02-wordvecs\.pdf/,
  );
  assert.match(study, /id="cs231n-image-classification-data-driven"/);
  assert.match(study, /NOTE \/ CV-001/);
  assert.match(study, /CS231n 学习回顾 01：图像分类为什么要从数据出发/);
  assert.match(study, /曾学习 · 回顾/);
  assert.match(study, /我之前学习过 Stanford CS231n 的公开课程资料/);
  assert.match(study, /https:\/\/cs231n\.stanford\.edu\//);
  assert.match(study, /https:\/\/cs231n\.stanford\.edu\/slides\/2026\/lecture_2\.pdf/);
  assert.match(study, /https:\/\/cs231n\.github\.io\/convolutional-networks\//);
  assert.doesNotMatch(study, /LEARNING QUEUE|learning-queue/i);

  const collections = exported.get("collections/index.html");
  assert.match(collections, /07 间/);
  assert.match(collections, /284 条/);
  assert.match(collections, /Switch 卡带展示柜/);
  assert.match(collections, new RegExp(`href="${basePath}/collections/games/switch/"`));
  assert.match(collections, /动画展柜/);
  assert.match(collections, /游戏展柜/);
  assert.match(collections, /手办收藏/);
  assert.match(collections, /Fufu 收藏/);
  assert.match(collections, /手柄收藏/);
  assert.match(collections, /设备收藏/);
  assert.match(collections, /耳机收藏/);
  assert.match(collections, new RegExp(`href="${basePath}/collections/headphones/"`));
  assert.match(collections, new RegExp(`href="${basePath}/collections/devices/"`));
  assert.match(collections, new RegExp(`href="${basePath}/collections/controllers/"`));
  assert.match(collections, new RegExp(`href="${basePath}/collections/anime/"`));
  assert.match(collections, new RegExp(`href="${basePath}/collections/games/"`));
  assert.match(collections, new RegExp(`href="${basePath}/collections/figures/"`));
  assert.match(collections, new RegExp(`href="${basePath}/collections/fufu/"`));
  assert.match(collections, /画册精选封面/);
  const visibleCollections = collections.replaceAll("<!-- -->", "");
  assert.match(visibleCollections, /16 件/);
  assert.match(visibleCollections, /6 只毛绒/);
  assert.equal(
    collections.match(new RegExp(`src="${basePath}/anime/[^"]+\\.webp"`, "g"))?.length,
    7,
  );
  assert.equal(
    collections.match(new RegExp(`src="${basePath}/games/[^"]+\\.webp"`, "g"))?.length,
    3,
  );
  assert.doesNotMatch(collections, /https:\/\/store\.steampowered\.com\/app\//);

  for (const theme of ["miku", "journeys", "from-screen"]) {
    assert.match(
      collections,
      new RegExp(`href="${basePath}/collections/gallery/\\?exhibit=${theme}"`),
    );
  }
  const gallery = exported.get("collections/gallery/index.html");
  assert.match(gallery, /aria-label="画册分类"/);
  assert.match(gallery, /搜索收藏画册/);
  assert.equal((gallery.match(/aria-label="查看[^"]+大图"/g) ?? []).length, 24);
  assert.match(gallery, new RegExp(`href="${basePath}/collections/"`));

  const anime = exported.get("collections/anime/index.html");
  assert.match(anime, /89 部/);
  assert.match(anime, /aria-label="奇妙收藏馆分馆导航"/);
  assert.match(anime, new RegExp(`href="${basePath}/collections/games/"`));
  assert.match(anime, new RegExp(`href="${basePath}/collections/figures/"`));
  assert.match(anime, new RegExp(`href="${basePath}/collections/fufu/"`));
  assert.match(
    anime.replaceAll("<!-- -->", ""),
    /已显示 <strong>24<\/strong> \/ 89 部/,
  );
  assert.match(anime, /剩余 (?:<!-- -->)?65(?:<!-- -->)? 部/);
  assert.match(anime, /灵笼 上半季/);
  assert.match(anime, /魔女之旅/);
  assert.match(anime, /樱花庄的宠物女孩/);
  assert.doesNotMatch(anime, /孤独摇滚！|命运石之门/);
  assert.match(anime, /封面与作品资料索引来自 Bangumi/);
  assert.doesNotMatch(anime, /heart beats|时速5cm|作品名、别名|aliases/i);
  const animeCovers = [
    ...anime.matchAll(new RegExp(`src="${basePath}/anime/[^"]+\\.webp"`, "g")),
  ];
  assert.equal(animeCovers.length, 24);

  const games = exported.get("collections/games/index.html");
  assert.match(games, /146 款/);
  assert.match(games, /146 张/);
  assert.match(games, /aria-label="奇妙收藏馆分馆导航"/);
  assert.match(games, new RegExp(`href="${basePath}/collections/anime/"`));
  assert.match(games, new RegExp(`href="${basePath}/collections/figures/"`));
  assert.match(games, new RegExp(`href="${basePath}/collections/fufu/"`));
  assert.match(games, /我的 Steam 游玩记录/);
  assert.match(games, /玩过 \/ 不排名/);
  assert.match(games, /Switch 卡带展示柜/);
  assert.match(games, new RegExp(`href="${basePath}/collections/games/switch/"`));
  const vaultPath = "collections/games/switch/index.html";
  const vault = await readExportedPage(vaultPath);
  await assertRouteArtifacts(vaultPath, vault);
  await assertBasePathSafeReferences(vault, vaultPath, basePath);
  assert.equal(vault.match(/data-generation="1"/g)?.length, 11);
  assert.equal(vault.match(/data-generation="2"/g)?.length, 4);
  assert.match(vault, /LA-H-BGW5A-USA-0/);
  assert.match(vault, /360° 检视/);
  const covers = new Set(
    [...vault.matchAll(/src="[^"]*\/cartridges\/([\w-]+\.webp)"/g)].map(
      (match) => match[1],
    ),
  );
  assert.equal(covers.size, 15);
  for (const cover of covers) {
    const data = await readFile(
      new URL(`../dist/pages/cartridges/${cover}`, import.meta.url),
    );
    assert.equal(data.toString("ascii", 8, 12), "WEBP");
  }
  assert.match(games, /https:\/\/store\.steampowered\.com\/app\//);
  assert.doesNotMatch(
    games,
    /"(?:playtime|lastPlayed|accountId|steamId|friends|token|auth|userdata)"\s*:/i,
  );
  assert.doesNotMatch(games, /\b(?:data-)?(?:playtime|lastplayed|accountid|steamid)=/i);
  assert.doesNotMatch(games, /\b7656119\d{10}\b/);
  assert.doesNotMatch(games, /STEAM \/ APP\s+\d+/i);

  const figures = exported.get("collections/figures/index.html");
  const visibleFigures = figures.replaceAll("<!-- -->", "");
  assert.match(figures, /展柜收藏<\/dt><dd>16 件<\/dd>/);
  assert.match(figures, /初音未来<\/dt><dd>06 件<\/dd>/);
  assert.match(figures, /其他角色<\/dt><dd>10 件<\/dd>/);
  assert.match(figures, /aria-label="16 件手办收藏"/);
  assert.equal(figures.match(/id="figure-\d{3}-title"/g)?.length, 16);
  assert.doesNotMatch(figures, /id="figure-003-title"/);
  assert.deepEqual(
    [...figures.matchAll(/id="figure-(\d{3})-title"/g)].map((match) => match[1]),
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
    [...visibleFigures.matchAll(/FIG \/ (\d{3})/g)].map((match) => match[1]),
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
  assert.match(figures, new RegExp(`href="${basePath}/collections/fufu/"`));
  assert.match(figures, /搜索角色、作品或款式/);
  assert.match(figures, /aria-label="筛选手办角色"/);
  assert.match(figures, /初音未来/);
  assert.match(figures, /伊蕾娜/);
  assert.match(figures, /芙莉莲/);
  assert.match(figures, /Angel Beats!/);
  assert.doesNotMatch(figures, /款式已核对<\/p>/);
  assert.equal(
    [
      ...figures.matchAll(
        new RegExp(`src="${basePath}/figures/figure-\\d{3}\\.webp"`, "g"),
      ),
    ].length,
    16,
  );
  assert.match(figures, /超天酱/);
  assert.match(figures, /图片与资料/);
  assert.match(figures, /厂商与商品资料页/);
  assert.doesNotMatch(figures, /非本人实拍/);
  assert.doesNotMatch(
    figures,
    /角色待确认|NEEDS CONFIRMATION|PUBLIC \/ 01|PRIVATE \/ 02/,
  );
  assert.doesNotMatch(figures, /NEXT \/ 03[^]{0,160}本人拍摄的实物照片/);
  assert.doesNotMatch(figures, /\b\d+(?:\.\d{1,2})?\s*(?:人民币|元|CNY|RMB)\b/i);
  assert.doesNotMatch(figures, /[¥￥]\s*\d/);
  assert.doesNotMatch(figures, /\b(?:19|20)\d{2}[/-]\d{1,2}(?:[/-]\d{1,2})?\b/);
  assert.doesNotMatch(figures, /(?:order|订单)[-_:#：\s]*[A-Z0-9]{6,}/i);
  assert.doesNotMatch(figures, /<time\b|data-(?:price|order|date|purchased-at)=/i);

  const fufu = exported.get("collections/fufu/index.html");
  assert.match(fufu, /从寅 2022/);
  assert.match(fufu, /本人收藏<\/dt><dd>06 只<\/dd>/);
  assert.match(fufu, /aria-label="5 只生肖 Fufu 收藏"/);
  assert.equal(fufu.match(/id="(?:figure-003|fufu-zodiac-[^"]+)-title"/g)?.length, 6);
  assert.match(fufu, /id="figure-003-title"/);
  assert.match(
    fufu,
    /初音ミクシリーズ\u3000初音ミク\u3000ふわぷち\u3000どでかジャンボぬいぐるみ/,
  );
  assert.match(fufu, /初音ミク\u3000寅2022\u3000ふわふわぬいぐるみ\(LL\)/);
  assert.match(fufu, /初音ミク\u3000卯2023\u3000ふわぷち\u3000ぬいぐるみ（LL）/);
  assert.match(fufu, /初音ミク\u3000辰2024\u3000ふわぷち\u3000ぬいぐるみ（LL）/);
  assert.match(fufu, /初音ミク\u3000巳2025\u3000ふわぷち\u3000ぬいぐるみ（ＬＬ）/);
  assert.match(fufu, /初音ミク\u3000午2026\u3000ふわぷち\u3000ぬいぐるみ（LL）/);
  assert.match(fufu, /商品卡保留 SEGA 公布的正式名称/);
  assert.match(fufu, /href="https:\/\/segaplaza\.jp\/goods\/120696\/"/);
  assert.match(fufu, /href="https:\/\/info\.miku\.sega\.jp\/16431"/);
  assert.match(fufu, /href="https:\/\/info\.miku\.sega\.jp\/17297"/);
  assert.match(fufu, /href="https:\/\/segaplaza\.jp\/goods\/120142\/"/);
  assert.match(fufu, /href="https:\/\/segaplaza\.jp\/goods\/120683\/"/);
  assert.match(fufu, /href="https:\/\/segaplaza\.jp\/goods\/120684\/"/);
  assert.match(fufu, new RegExp(`href="${basePath}/collections/figures/"`));
  assert.doesNotMatch(fufu, /\b\d+(?:\.\d{1,2})?\s*(?:人民币|元|CNY|RMB)\b/i);
  assert.doesNotMatch(fufu, /[¥￥]\s*\d/);
  assert.doesNotMatch(fufu, /\b(?:19|20)\d{2}[/-]\d{1,2}(?:[/-]\d{1,2})?\b/);
  assert.doesNotMatch(fufu, /(?:order|订单)[-_:#：\s]*[A-Z0-9]{6,}/i);
  assert.doesNotMatch(fufu, /<time\b|data-(?:price|order|date|purchased-at)=/i);

  const controllers = exported.get("collections/controllers/index.html");
  assert.match(controllers, /aria-label="4 只手柄收藏"/);
  assert.equal(controllers.match(/<h3[^>]*id="controller-[^"]+-title"/g)?.length, 4);
  assert.equal(
    controllers.match(new RegExp(`src="${basePath}/controllers/[^"\\s]+\\.webp"`, "g"))
      ?.length,
    4,
  );
  assert.match(controllers, /Series X\|S 标准款 · 碳黑/);
  assert.match(controllers, /Nintendo Switch 2 Pro 手柄/);
  assert.match(controllers, /《原神》八重神子联名版/);
  assert.match(controllers, /图片与资料/);
  assert.match(controllers, /Xbox · Nintendo · WHOTAO/);
  assert.doesNotMatch(controllers, /非本人实拍/);
  assert.doesNotMatch(
    controllers,
    /[¥￥]\s*\d|data-(?:price|order|date|purchased-at)=/i,
  );

  const devices = exported.get("collections/devices/index.html");
  assert.match(devices, /日常与游戏，都有它们。/);
  assert.match(devices, /aria-label="4 件设备收藏"/);
  assert.match(devices, /aria-label="设备品牌"/);
  assert.match(devices, /<button\b[^>]*aria-pressed="true"[^>]*>全部<\/button>/);
  for (const brand of ["Apple", "Nintendo"]) {
    assert.match(devices, new RegExp(`<button\\b[^>]*>${brand}<\\/button>`));
    assert.match(devices.replaceAll("<!-- -->", ""), new RegExp(`${brand} 官方`));
  }
  assert.deepEqual(
    [...devices.matchAll(/<h3[^>]*id="(device-[^"]+)-title"/g)].map(
      (match) => match[1],
    ),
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
    assert.match(devices, new RegExp(`<h3[^>]*id="${id}-title">${title}<\\/h3>`));
  }
  assert.match(devices, /aria-label="奇妙收藏馆分馆导航"/);
  for (const room of [
    "anime",
    "games",
    "figures",
    "fufu",
    "controllers",
    "devices",
    "headphones",
  ]) {
    assert.match(devices, new RegExp(`href="${basePath}/collections/${room}/"`));
  }
  assert.match(
    devices,
    new RegExp(`href="${basePath}/collections/gallery/\\?room=devices"`),
  );
  assert.match(devices, /OLED 款式/);
  assert.match(devices, /普通版/);
  assert.match(devices, /星宇橙色/);
  assert.match(devices, /13 英寸 · M5 · 深空黑色/);
  assert.doesNotMatch(devices, /版本待补充/);
  for (const officialUrl of [
    "https://www.nintendo.com/hk/hardware/detail/switch-oled/index.html",
    "https://www.nintendo.com/hk/hardware/switch2/index.html",
    "https://www.apple.com.cn/newsroom/2025/09/apple-unveils-iphone-17-pro-and-iphone-17-pro-max-cn/",
    "https://www.apple.com.cn/ipad-pro/",
  ]) {
    assert.ok(
      devices.includes(`href="${officialUrl}"`),
      `${officialUrl} should link to the confirmed model's official information`,
    );
  }
  assert.doesNotMatch(
    devices,
    /[¥￥]\s*\d|\b\d+(?:\.\d{1,2})?\s*(?:人民币|元|CNY|RMB)\b/i,
  );
  assert.doesNotMatch(devices, /(?:序列号|购买日期|购入日期|订单号)/);
  assert.doesNotMatch(
    devices,
    /data-(?:price|serial(?:-number)?|order|date|purchased-at|purchase-date)=|"(?:price|serialNumber|serial|orderId|purchaseDate|purchasedAt)"\s*:/i,
  );

  const headphones = exported.get("collections/headphones/index.html");
  assert.match(headphones, /喜欢的声音，留在耳边。/);
  assert.match(headphones, /aria-label="4 副耳机收藏"/);
  assert.match(headphones, /aria-label="耳机品牌"/);
  assert.match(headphones, /<button\b[^>]*aria-pressed="true"[^>]*>全部<\/button>/);
  for (const brand of ["Sony", "Apple"]) {
    assert.match(headphones, new RegExp(`<button\\b[^>]*>${brand}<\\/button>`));
    assert.match(headphones.replaceAll("<!-- -->", ""), new RegExp(`${brand} 官方`));
  }
  const headphoneIds = [...headphones.matchAll(/<h3[^>]*id="([^"]+)-title"/g)].map(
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
    assert.match(headphones, new RegExp(`<h3[^>]*id="${id}-title">${title}<\\/h3>`));
  }
  assert.match(headphones, /午夜色/);
  assert.match(headphones, /铂金银/);
  assert.match(headphones, /黑色/);
  for (const officialUrl of [
    "https://www.apple.com.cn/airpods-pro/",
    "https://www.apple.com.cn/airpods-max/",
    "https://www.sonystyle.com.cn/products/headphone/wh_1000xm5/wh_1000xm5_s.html",
    "https://www.sonystyle.com.cn/products/headphone/wh_1000xm6/wh_1000xm6_b.html",
  ]) {
    assert.ok(headphones.includes(`href="${officialUrl}"`));
  }
  assert.doesNotMatch(
    headphones,
    /[¥￥]\s*\d|\b\d+(?:\.\d{1,2})?\s*(?:人民币|元|CNY|RMB)\b/i,
  );
  assert.doesNotMatch(headphones, /(?:序列号|购买日期|购入日期|订单号)/);
  assert.doesNotMatch(
    headphones,
    /data-(?:price|serial(?:-number)?|order|date|purchased-at|purchase-date)=|"(?:price|serialNumber|serial|orderId|purchaseDate|purchasedAt)"\s*:/i,
  );
  assert.match(headphones, new RegExp(`href="${basePath}/collections/devices/"`));
  assert.match(
    headphones,
    new RegExp(`href="${basePath}/collections/gallery/\\?room=headphones"`),
  );

  for (const [html, expectedPath] of [
    [controllers, `${basePath}/collections/controllers/`],
    [devices, `${basePath}/collections/devices/`],
    [headphones, `${basePath}/collections/headphones/`],
    [collections, `${basePath}/collections/`],
    [anime, `${basePath}/collections/anime/`],
    [games, `${basePath}/collections/games/`],
    [figures, `${basePath}/collections/figures/`],
    [fufu, `${basePath}/collections/fufu/`],
    [gallery, `${basePath}/collections/gallery/`],
  ]) {
    const match = html.match(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i);
    assert.ok(match, `${expectedPath} should expose a canonical URL`);
    assert.equal(new URL(match[1]).pathname, expectedPath);
  }

  const links = exported.get("links/index.html");
  assert.match(links, /href="https:\/\/www\.bilibili\.com\/"/);
  assert.match(links, /哔哩哔哩 · Bilibili/);
  assert.match(links, /我最喜欢的视频平台/);
  assert.match(links, /href="https:\/\/www\.apple\.com\.cn\/"/);
  assert.match(links, /Apple 中国官网/);
  assert.match(links, /我喜欢 Apple 产品/);
  assert.match(links, /href="https:\/\/store\.steampowered\.com\/"/);
  assert.match(links, /Steam 商店/);
  assert.match(
    links,
    /href="https:\/\/www\.nintendo\.com\/hk\/hardware\/switch\/index\.html"/,
  );
  assert.match(links, /Nintendo Switch 官方网站/);
  assert.match(links, /我最喜欢的游戏平台之一/);
  assert.ok(links.includes(`src="${basePath}/link-icons/nintendo-switch.svg"`));
  assert.equal(
    links.match(new RegExp(`<img[^>]*src="${basePath}/link-icons/`, "g"))?.length,
    14,
  );
  assert.match(links, /href="https:\/\/cs231n\.stanford\.edu\/"/);
  assert.match(links, /id="route-current-study-note"/);
  assert.match(links, /大模型系统学习笔记/);
  assert.match(links, /id="terminal-category-shopping"/);
  assert.match(links, /id="route-netflix"/);
  assert.match(links, /id="route-hpoi"/);
  assert.match(links, /id="route-pinduoduo"/);
  assert.doesNotMatch(links, /terminal-card-placeholder/);
  assert.match(links, new RegExp(`href="${basePath}/about/#contact"`));
  assert.match(
    links,
    new RegExp(`href="${basePath}/study/#distributed-training-transformer-tp"`),
  );
  assert.match(links, /https:\/\/github\.com\/miku-qaq\/sekai-zero/);
  assert.match(links, /https:\/\/web\.stanford\.edu\/class\/cs224n\//);
  assert.doesNotMatch(links, /miku125194847@gmail\.com/);

  const logs = exported.get("logs/index.html");
  assert.match(logs, /id="project-overview"/);
  assert.match(logs, /SEKAI \/ 00 的制作选择与更新/);
  assert.match(logs, /44 EPISODES/);
  assert.match(logs, /CASE \/ 001/);
  assert.match(logs, /https:\/\/github\.com\/miku-qaq\/sekai-zero/);
  assert.match(logs, /id="ep-018"/);
  assert.match(logs, /EP\.018/);
  assert.match(logs, /把开发桌面搬到 Mac/);
  assert.match(logs, /id="ep-017"/);
  assert.match(logs, /EP\.017/);
  assert.match(logs, /手办/);
  assert.match(logs, /id="ep-016"/);
  assert.match(logs, /EP\.016/);
  assert.match(logs, /让收藏馆切换不再打断参观/);
  assert.match(logs, /id="ep-015"/);
  assert.match(logs, /EP\.015/);
  assert.match(logs, /Fufu/);
  assert.match(logs, /id="ep-014"/);
  assert.match(logs, /EP\.014/);
  assert.match(logs, /奇妙收藏馆/);
  assert.match(logs, /id="ep-013"/);
  assert.match(logs, /EP\.013/);
  assert.match(logs, /让导航终端找回自己的名字/);
  assert.match(logs, /id="ep-012"/);
  assert.match(logs, /EP\.012/);
  assert.match(logs, /把游戏足迹与视觉学习接进收藏系统/);
  assert.match(logs, /id="ep-011"/);
  assert.match(logs, /EP\.011/);
  assert.match(logs, /把看过的动画铺成一面收藏墙/);
  assert.match(logs, /id="ep-010"/);
  assert.match(logs, /EP\.010/);
  assert.match(logs, /把网站内容重新交还给访客/);
  assert.match(logs, /id="ep-009"/);
  assert.equal(logs.match(/id="ep-\d{3}"/g)?.length, 44);
  assert.match(logs, /id="ep-030"/);
  assert.ok(logs.indexOf('id="ep-044"') < logs.indexOf('id="project-overview"'));

  const projects = exported.get("projects/index.html");
  assert.match(projects, /id="project-overview"/);
  assert.match(projects, /id="ep-018"/);
  assert.match(projects, /id="ep-017"/);
  assert.match(projects, /id="ep-016"/);
  assert.match(projects, /id="ep-015"/);
  assert.match(projects, /id="ep-014"/);
  assert.match(projects, /id="ep-013"/);
  assert.match(projects, /id="ep-012"/);
  assert.match(projects, /id="ep-011"/);
  assert.match(projects, /id="ep-010"/);
  assert.match(projects, /<meta[^>]*name="robots"[^>]*content="[^"]*noindex[^"]*"/i);
  const canonicalMatch = projects.match(
    /<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i,
  );
  assert.ok(canonicalMatch, "the compatibility route needs a canonical URL");
  const canonical = new URL(canonicalMatch[1]);
  assert.equal(canonical.pathname, `${basePath}/logs/`);

  const compatibilityPages = [
    {
      html: exported.get("anime/index.html"),
      canonicalPath: `${basePath}/collections/anime/`,
      copy: /看过的故事，也组成了我的世界/,
    },
    {
      html: exported.get("games/index.html"),
      canonicalPath: `${basePath}/collections/games/`,
      copy: /玩过的世界，也值得收藏/,
    },
  ];
  for (const compatibility of compatibilityPages) {
    assert.match(compatibility.html, compatibility.copy);
    assert.match(
      compatibility.html,
      /<meta[^>]*name="robots"[^>]*content="[^"]*noindex[^"]*"/i,
    );
    const match = compatibility.html.match(
      /<link[^>]*rel="canonical"[^>]*href="([^"]+)"/i,
    );
    assert.ok(match, "collection compatibility pages need canonical URLs");
    assert.equal(new URL(match[1]).pathname, compatibility.canonicalPath);
  }

  const publicPages = [
    homepage,
    about,
    collections,
    anime,
    games,
    figures,
    fufu,
    devices,
    headphones,
    study,
    links,
    logs,
  ].join("\n");
  assert.doesNotMatch(
    publicPages,
    new RegExp(`href="${basePath}/(?:anime|games|projects)/"`),
    "compatibility routes must not reappear in public navigation",
  );

  await access(new URL("../dist/pages/og-study.png", import.meta.url));
  await access(new URL("../dist/pages/artwork/rooftop-share.jpg", import.meta.url));
  await access(new URL("../dist/pages/og-v5.jpg", import.meta.url));
  for (const character of ["miku", "elaina", "bocchi"]) {
    await access(
      new URL(
        `../dist/pages/characters/companions/${character}-v1.webp`,
        import.meta.url,
      ),
    );
  }
  await access(new URL("../dist/pages/.nojekyll", import.meta.url));
});

test("exports every teaching center page, lesson, lab and base-prefixed link", async () => {
  const prefix = normalizedBasePath();
  for (const path of [
    "infra",
    "infra/atlas",
    "infra/labs",
    "infra/research",
    "infra/textbook",
    "infra/textbook/moe-step",
    "infra/textbook/coverage",
    "infra/textbook/cuda-gemm",
    "infra/projects",
    ...projects.map((p) => "infra/projects/" + p.id),
    ...books.map((b) => "infra/books/" + b.id),
    ...chapters.map((e) => "infra/books/" + e.key),
    "infra/source",
    "infra/benchmarks",
    "infra/practice",
    ...activities.map((a) => "infra/labs/" + a.id),
    ...catalog.map((c) => "infra/course/" + c.id),
  ]) {
    const html = await readExportedPage(path + "/index.html");
    await assertRouteArtifacts(path + "/index.html", html);
    assert.match(html, /id="main-content"/);
    await assertBasePathSafeReferences(html, path, prefix);
  }
});

function renderedFragmentLinks(html) {
  // React SSR escapes attribute values. Strip raw text and inert content before
  // reading start tags so code listings and hydration payloads cannot satisfy a link.
  const markup = html.replace(
    /<!--[\s\S]*?-->|<(script|style|template|textarea|title)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
    "",
  );
  const ids = new Set();
  const links = [];
  let canonical;
  const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  const decode = (input) =>
    input.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (_, entity) =>
      entity[0] === "#"
        ? String.fromCodePoint(
            entity[1].toLowerCase() === "x"
              ? Number.parseInt(entity.slice(2), 16)
              : Number(entity.slice(1)),
          )
        : entities[entity.toLowerCase()],
    );
  for (const [, tag, attributes] of markup.matchAll(
    /<([a-z][\w:-]*)\b((?:[^"'>]|"[^"]*"|'[^']*')*)>/gi,
  )) {
    // The serializer emits double-quoted attributes, including empty boolean props.
    const props = Object.fromEntries(
      [...attributes.matchAll(/\s([^\s=/>]+)="([^"]*)"/g)].map(([, name, value]) => [
        name.toLowerCase(),
        value,
      ]),
    );
    if (props.id) ids.add(decode(props.id));
    if (tag === "a" && props.href?.includes("#")) links.push(decode(props.href));
    if (tag === "link" && props.rel === "canonical") canonical = decode(props.href);
  }
  return { ids, links, canonical };
}

test("rendered fragment links from every infra page resolve to exported element IDs", async () => {
  const prefix = normalizedBasePath();
  const entries = await readdir(new URL("../dist/pages/infra/", import.meta.url), {
    recursive: true,
  });
  const pages = entries
    .map((name) => name.split(sep).join("/"))
    .filter((name) => name === "index.html" || name.endsWith("/index.html"))
    .map((name) => "infra/" + name);
  assert.ok(pages.includes("infra/index.html"), "expected the exported /infra/ entry");

  const documents = new Map();
  await Promise.all(
    [...pages, "study/index.html"].map(async (file) => {
      const route = prefix + "/" + file.slice(0, -"index.html".length);
      documents.set(route, renderedFragmentLinks(await readExportedPage(file)));
    }),
  );

  const problems = [];
  let infraFragments = 0,
    studyFragments = 0;
  for (const [sourceRoute, source] of documents) {
    if (sourceRoute === prefix + "/study/") continue;
    const pageUrl = new URL(sourceRoute, source.canonical || "https://export.invalid");
    for (const href of new Set(source.links)) {
      const target = new URL(href, pageUrl);
      if (target.origin !== pageUrl.origin || !target.hash) continue;
      const route = target.pathname.replace(/\/index\.html$/, "/").replace(/\/?$/, "/");
      const study = route === prefix + "/study/";
      if (!study && !route.startsWith(prefix + "/infra/")) continue;
      if (study) studyFragments++;
      else infraFragments++;
      const id = decodeURIComponent(target.hash.slice(1));
      if (!documents.get(route)?.ids.has(id)) problems.push(sourceRoute + " → " + href);
    }
  }
  assert.deepEqual(problems.sort(), [], "exported links with missing fragment targets");
  assert.ok(infraFragments > 0, "expected rendered fragments within /infra/");
  assert.ok(studyFragments > 0, "expected rendered links into /study/ notes");
});

test("the illustrated Miku stage exports a local portrait and works under the Pages base path", async () => {
  const base = normalizedBasePath();
  const stage = await readExportedPage("miku/index.html");
  await assertRouteArtifacts("miku/index.html", stage);
  assert.match(stage, /data-miku-stage/);
  assert.match(stage, /data-puppet-state="poster"/);
  const assets = "/characters/companions/";
  assert.ok(stage.includes(`src="${base}${assets}miku-stage.webp"`));
  for (const [file, width] of [
    ["miku-stage.webp", 1024],
    ["miku-blink.webp", 512],
  ]) {
    const bytes = await readFile(
      new URL(`../dist/pages${assets}${file}`, import.meta.url),
    );
    const meta = await sharp(bytes).metadata();
    assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [width, width, true]);
  }
  for (const entry of ["index.html", "collections/index.html"]) {
    assert.ok((await readExportedPage(entry)).includes(`href="${base}/miku/"`));
  }
});

test("the collection and device room lead to a self-contained 3D exhibit with a poster", async () => {
  const base = normalizedBasePath();
  const route = "collections/devices/astral-miku/";
  for (const entry of ["collections/index.html", "collections/devices/index.html"]) {
    const html = await readExportedPage(entry);
    assert.ok(html.includes('href="' + base + "/" + route + '"'), entry);
    assert.ok(html.includes(base + "/models/astral-miku-poster.webp"), entry);
  }
  const page = await readExportedPage(route + "index.html");
  assert.ok(page.includes("ROG 夜神 RTX 5080") && page.includes("3D 展柜"));
  assert.ok(page.includes(base + "/models/astral-miku-poster.webp"));
  await assertRouteArtifacts(route + "index.html", page);
  const [model, poster] = await Promise.all(
    ["astral-miku.glb", "astral-miku-poster.webp"].map((file) =>
      readFile(new URL("../dist/pages/models/" + file, import.meta.url)),
    ),
  );
  assert.equal(poster.toString("ascii", 8, 12), "WEBP");
  assert.equal(model.toString("ascii", 0, 4), "glTF");
  assert.equal(model.readUInt32LE(4), 2);
  assert.equal(model.readUInt32LE(8), model.length);
  const scene = JSON.parse(model.toString("utf8", 20, 20 + model.readUInt32LE(12)));
  assert.ok(scene.meshes.length && scene.images.length);
  const rotors = scene.nodes.filter((node) => node.name?.startsWith("rotor-"));
  assert.deepEqual(rotors.map((node) => node.name).sort(), [
    "rotor-front-center",
    "rotor-front-left",
    "rotor-front-right",
    "rotor-rear",
  ]);
  assert.ok(rotors.every((node) => Number.isInteger(node.mesh)));
  assert.ok(scene.images.every((image) => Number.isInteger(image.bufferView)));
  assert.ok(scene.buffers.every((buffer) => !buffer.uri));
});

test("the hardware museum exports a working exhibit and embedded model for every listed item", async () => {
  const base = normalizedBasePath();
  const index = await readExportedPage("collections/models/index.html");
  const posters = Array.from(
    new Set(
      Array.from(
        index.matchAll(/src="[^"]*\/models\/([\w-]+)-poster\.webp"/g),
        (match) => match[1],
      ),
    ),
  );
  assert.equal(posters.length, 19);
  const modelDir = new URL("../dist/pages/models/", import.meta.url);
  const archivedModels = (await readdir(modelDir)).filter((f) => f.endsWith(".glb"));
  assert.deepEqual(archivedModels.sort(), posters.map((id) => id + ".glb").sort());
  assert.ok(!posters.includes("miku-xg27"));
  for (const retired of [
    "collections/models/miku-xg27/index.html",
    "collections/models/miku-xg27.html",
    "models/miku-xg27-poster.webp",
    "models/miku-xg27-poster-hd.webp",
  ]) {
    await assert.rejects(access(new URL("../dist/pages/" + retired, import.meta.url)), {
      code: "ENOENT",
    });
  }
  for (const id of posters) {
    const route =
      id === "astral-miku"
        ? "collections/devices/astral-miku/"
        : `collections/models/${id}/`;
    assert.ok(index.includes(`href="${base}/${route}"`), id);
    const page = await readExportedPage(route + "index.html");
    assert.ok(page.includes(`/models/${id}-poster.webp`), id);
    const asset = await readFile(
      new URL(`../dist/pages/models/${id}.glb`, import.meta.url),
    );
    const modelUrl = `${base}/models/${id}.glb`;
    const revision = createHash("sha256").update(asset).digest("hex").slice(0, 12);
    assert.ok(page.includes(`href="${modelUrl}?v=${revision}"`), id);
    assert.equal(asset.toString("ascii", 0, 4), "glTF", id);
    assert.equal(asset.readUInt32LE(8), asset.length, id);
    const scene = JSON.parse(asset.toString("utf8", 20, 20 + asset.readUInt32LE(12)));
    assert.ok(scene.meshes.length > 1, id);
    assert.ok(
      scene.buffers.every((b) => !b.uri),
      id,
    );
    if (id === "miku-gs7")
      assert.equal(scene.extensions.KHR_materials_variants.variants.length, 2);
    await assertImageRenditions(
      id,
      [
        ["-poster", 960],
        ["-poster-hd", 2400],
      ],
      index,
      page,
    );
    assert.ok(
      page.includes(`href="${base}/models/${id}-poster-hd.webp?v=${revision}"`),
      id,
    );
  }
});

test("each controller exports distinct left and right triggers on their own hinges", async () => {
  const layouts = new Map([
    ["controller-xbox-carbon-black", ["LT", "RT"]],
    ["controller-switch-pro", ["ZL", "ZR"]],
    ["controller-switch2-pro", ["ZL", "ZR"]],
    ["controller-apex4-yae-miko", ["LT", "RT"]],
  ]);
  for (const [slug, labels] of layouts) {
    const page = await readExportedPage(`collections/models/${slug}/index.html`);
    const preview = `/models/${slug}-trigger-detail.webp`;
    const picture = await sharp(
      await readFile(new URL("../dist/pages" + preview, import.meta.url)),
    ).metadata();
    assert.deepEqual(
      [picture.format, picture.width, picture.height],
      ["webp", 2400, 1350],
      slug,
    );
    const bytes = await readFile(
      new URL(`../dist/pages/models/${slug}.glb`, import.meta.url),
    );
    const version = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
    const previewUrl = `${normalizedBasePath()}${preview}?v=${version}`;
    assert.ok(page.includes(`href="${previewUrl}"`), slug);
    assert.ok(page.includes(`src="${previewUrl}"`), slug);
    const scene = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
    const movingMeshes = new Set();
    for (const [index, side] of ["left", "right"].entries()) {
      const trigger = scene.nodes.find((node) => node.name === `trigger-${side}`);
      const bumper = scene.nodes.find((node) => node.name === `bumper-${side}`);
      assert.ok(
        trigger && bumper,
        `${slug} must have a separate ${side} bumper and trigger`,
      );
      assert.ok(Number.isInteger(trigger.mesh) && Number.isInteger(bumper.mesh), slug);
      assert.notEqual(bumper.mesh, trigger.mesh, slug);
      assert.equal(trigger.extras.buttonLabel, labels[index], slug);
      assert.ok(
        Number.isFinite(trigger.extras.pressDegrees) && trigger.extras.pressDegrees < 0,
        slug,
      );
      assert.equal(Math.sign(trigger.translation[0]), index === 0 ? -1 : 1, slug);
      const primitives = scene.meshes[trigger.mesh].primitives;
      assert.ok(
        primitives.some((p) => scene.accessors[p.attributes.POSITION].count >= 3),
        slug,
      );
      movingMeshes.add(trigger.mesh);
    }
    assert.equal(movingMeshes.size, 2, slug);
  }
});

test("fan exhibits export loopable shaft rotations and a matching cooling detail", async () => {
  const expected = new Map([
    ["astral-miku", 4],
    ["miku-helios", 4],
    ["miku-ryuo", 3],
    ["miku-thor", 1],
    ["device-nintendo-switch", 1],
    ["device-nintendo-switch-2", 1],
  ]);
  const dir = new URL("../dist/pages/models/", import.meta.url);
  let found = 0;
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".glb"))) {
    const id = file.slice(0, -4);
    const bytes = await readFile(new URL(file, dir));
    const jsonEnd = 20 + bytes.readUInt32LE(12);
    const doc = JSON.parse(bytes.toString("utf8", 20, jsonEnd));
    const clip = doc.animations?.find((a) => a.name === "Fans");
    if (!expected.has(id)) {
      assert.ok(!clip, id);
      continue;
    }
    found++;
    assert.equal(clip?.channels.length, expected.get(id), id);
    assert.equal(
      new Set(clip.channels.map((c) => c.target.node)).size,
      expected.get(id),
    );
    if (clip.channels.length > 1) {
      const labels = clip.channels.map(
        (c) => doc.nodes[c.target.node].extras?.fanLabel,
      );
      assert.ok(
        labels.every((label) => typeof label === "string" && label.trim()),
        id,
      );
      assert.equal(new Set(labels).size, clip.channels.length, id);
    }
    const focused = doc.nodes.filter((n) => n.extras?.fanFocus);
    assert.ok(focused.length && focused.length <= expected.get(id), id);
    const isConsole = id.startsWith("device-nintendo");
    assert.equal(doc.nodes[doc.scenes[0].nodes[0]].extras.fanEnclosed, isConsole);
    if (id === "miku-helios" || isConsole)
      assert.ok(
        doc.nodes.some((n) => n.extras?.fanCover),
        id,
      );
    function floats(index, components) {
      const ac = doc.accessors[index];
      const view = doc.bufferViews[ac.bufferView];
      assert.equal(ac.componentType, 5126);
      const offset = jsonEnd + 8 + (view.byteOffset ?? 0) + (ac.byteOffset ?? 0);
      return Array.from({ length: ac.count }, (_, k) =>
        Array.from({ length: components }, (_, c) =>
          bytes.readFloatLE(offset + (k * components + c) * 4),
        ),
      );
    }
    for (const channel of clip.channels) {
      assert.equal(channel.target.path, "rotation");
      const node = doc.nodes[channel.target.node],
        sampler = clip.samplers[channel.sampler];
      assert.ok(node.translation?.length === 3, node.name);
      assert.ok(!node.extras?.fanCover, node.name);
      const times = floats(sampler.input, 1).flat();
      assert.equal(times[0], 0);
      assert.ok(times.every((v, i) => !i || v > times[i - 1]));
      const keys = floats(sampler.output, 4);
      assert.equal(keys.length, times.length);
      const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);
      let travelled = 0;
      for (let i = 0; i < keys.length; i++) {
        assert.ok(Math.abs(dot(keys[i], keys[i]) - 1) < 0.0001, node.name);
        if (i)
          travelled += 2 * Math.acos(Math.min(1, Math.abs(dot(keys[i], keys[i - 1]))));
      }
      assert.ok(Math.abs(travelled - 2 * Math.PI) < 0.001, node.name);
      for (const key of [keys[0], keys.at(-1)]) {
        assert.ok(
          Math.abs(dot(key, node.rotation ?? [0, 0, 0, 1])) > 0.9999,
          node.name,
        );
      }
    }
    const route =
      id === "astral-miku"
        ? "collections/devices/astral-miku/"
        : "collections/models/" + id + "/";
    const page = await readExportedPage(route + "index.html");
    await assertImageRenditions(
      id,
      [
        ["-cooling", 960],
        ["-cooling-1920", 1920],
        ["-cooling-4k", 3840],
      ],
      page,
    );
    assert.ok(
      ["", "?v=" + createHash("sha256").update(bytes).digest("hex").slice(0, 12)].some(
        (query) =>
          page.includes(
            `href="${normalizedBasePath()}/models/${id}-cooling-4k.webp${query}"`,
          ),
      ),
      id,
    );
  }
  assert.equal(found, expected.size);
});

test("controller triggers rotate independently at their authored hinges and reset exactly", async () => {
  const { Group, Mesh, BoxGeometry, Quaternion, MathUtils, Vector3 } =
    await import("three");
  const { loadControllerTriggers } =
    await import("../app/collections/devices/astral-miku/controller-triggers.ts");
  const root = new Group();
  assert.equal(loadControllerTriggers(root), undefined);
  const geometry = new BoxGeometry(1, 1.5, 2);
  const parts = {};
  for (const [side, x, degrees] of [
    ["left", -2, -6],
    ["right", 2, -18],
  ]) {
    const trigger = new Mesh(geometry);
    trigger.name = "trigger-" + side;
    trigger.position.set(x, 3, -1);
    trigger.rotation.z = Math.PI / 9;
    trigger.userData = {
      pressDegrees: degrees,
      buttonLabel: side === "left" ? "ZL" : "ZR",
    };
    const bumper = trigger.clone();
    bumper.name = "bumper-" + side;
    bumper.position.z += 1;
    root.add(trigger, bumper);
    parts[side] = { trigger, bumper, rest: trigger.quaternion.clone() };
  }
  const assembly = loadControllerTriggers(root);
  assert.deepEqual(assembly.labels, { left: "ZL", right: "ZR" });
  const fit = assembly.view("pair").bounds;
  assert.ok(fit.containsPoint(parts.left.trigger.position));
  assert.ok(fit.containsPoint(parts.right.trigger.position));
  assert.ok(!assembly.view("left").bounds.containsPoint(parts.right.trigger.position));
  const { trigger, bumper, rest } = parts.right;
  const position = trigger.position.clone();
  assembly.press("right", true);
  assert.ok(assembly.update(0.5));
  assert.ok(trigger.quaternion.angleTo(rest) > 0.01);
  assert.equal(assembly.update(1), false);
  const turn = new Quaternion().setFromAxisAngle(
    new Vector3(1, 0, 0),
    MathUtils.degToRad(-18),
  );
  assert.ok(trigger.quaternion.angleTo(rest.clone().multiply(turn)) < 1e-7);
  assert.ok(trigger.position.equals(position));
  assert.ok(parts.left.trigger.quaternion.equals(parts.left.rest));
  assert.ok(bumper.quaternion.equals(rest));
  assembly.reset();
  assert.equal(assembly.update(1), false);
  assert.ok(trigger.quaternion.equals(rest));
  geometry.dispose();
});

test("every figure and Fufu has its own self-contained model, rendered cover and exhibit", async () => {
  const base = normalizedBasePath();
  const index = await readExportedPage("collections/models/index.html");
  const seen = new Set();
  const digests = new Set();
  for (const [room, count] of [
    ["fufu", 6],
    ["figures", 16],
  ]) {
    const catalog = await readExportedPage(`collections/${room}/index.html`);
    const ids = [...catalog.matchAll(/data-collection-card="([^"]+)"/g)].map(
      (m) => m[1],
    );
    assert.equal(ids.length, count, room);
    for (const id of ids) {
      assert.ok(!seen.has(id), id);
      seen.add(id);
      const route = `collections/models/${id}/`;
      const asset = "collectibles/" + id;
      for (const parent of [catalog, index])
        assert.ok(parent.includes(`href="${base}/${route}"`), route);
      const page = await readExportedPage(route + "index.html");
      const download = `/models/${asset}.glb`;
      assert.ok(page.includes(`href="${base}${download}`), download);
      assert.ok(page.includes(`href="${base}/collections/${room}/"`), room);
      assert.ok(page.includes("原型参考"), route);
      await assertImageRenditions(
        asset,
        [
          ["-poster", 960],
          ["-poster-hd", 2400],
        ],
        index,
        page,
      );
      const bytes = await readFile(
        new URL("../dist/pages" + download, import.meta.url),
      );
      assert.equal(bytes.toString("ascii", 0, 4), "glTF", id);
      assert.equal(bytes.readUInt32LE(4), 2, id);
      assert.equal(bytes.readUInt32LE(8), bytes.length, id);
      const scene = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
      assert.ok(
        scene.nodes.some((node) => node.name === "Portrait_face"),
        "Missing portrait on " + id,
      );
      assert.ok(
        scene.buffers.every((buffer) => !buffer.uri),
        id,
      );
      assert.ok(
        (scene.images ?? []).every((im) => im.bufferView != null && !im.uri),
        id,
      );
      const digest = createHash("sha256").update(bytes).digest("hex");
      assert.ok(
        page.includes(`href="${base}${download}?v=${digest.slice(0, 12)}"`),
        id,
      );
      if (room === "figures") {
        const portrait = `/portraits/${id}.webp`;
        assert.ok(
          page.includes(`href="${base}${portrait}?v=${digest.slice(0, 12)}"`),
          portrait,
        );
        const shot = await sharp(
          await readFile(new URL("../dist/pages" + portrait, import.meta.url)),
        ).metadata();
        assert.deepEqual([shot.format, shot.width, shot.height], ["webp", 1600, 2000]);
      }
      const height = {
        "figure-001": 0.274,
        "figure-002": 0.34,
        "figure-004": 0.31,
        // Display estimates where a precise overall height is unavailable.
        "figure-005": 0.18,
        "figure-006": 0.1,
        "figure-007": 0.17,
        "figure-008": 0.2,
        "figure-009": 0.27,
        "figure-010": 0.25,
        "figure-011": 0.21,
        "figure-012": 0.21,
        "figure-013": 0.245,
        "figure-014": 0.215,
        "figure-015": 0.24,
        "figure-016": 0.34,
        "figure-017": 0.28,
      }[id];
      if (room === "figures") {
        assert.ok(height, "Missing display height for " + id);
        const root = scene.nodes[scene.scenes[0].nodes[0]];
        const positions = scene.meshes.flatMap((mesh) =>
          mesh.primitives.map((prim) => scene.accessors[prim.attributes.POSITION]),
        );
        const upper = Math.max(...positions.map((p) => p.max[1]));
        const lower = Math.min(...positions.map((p) => p.min[1]));
        // Symphony is exported in world metres. Other editions keep a uniform root scale.
        const unit = root.scale?.[1] ?? 1;
        assert.ok(Math.abs((upper - lower) * unit - height) < 0.0001, id);
      }
      assert.ok(
        scene.meshes.every((mesh) =>
          mesh.primitives.every((p) => p.attributes.COLOR_0 !== undefined),
        ),
        "Missing baked contact shading in " + id,
      );
      if (room === "fufu")
        assert.ok(
          scene.materials.some((m) => m.normalTexture),
          "Missing pile normal map in " + id,
        );
      assert.ok(!digests.has(digest), "Duplicate collectible mesh: " + id);
      digests.add(digest);
    }
  }
  const assets = await readdir(
    new URL("../dist/pages/models/collectibles/", import.meta.url),
  );
  assert.deepEqual(
    assets.filter((name) => name.endsWith(".glb")).sort(),
    [...seen].map((id) => id + ".glb").sort(),
  );
});

test("Blender exhibits link to their editable project files", async () => {
  for (const [id, file] of [
    ["figure-002", "miku-yoneyama"],
    ["figure-003", "miku-fufu"],
    ["figure-007", "kangel"],
    ["figure-008", "elaina"],
    ["figure-014", "frieren"],
    ["figure-016", "miku-symphony"],
    ["figure-017", "sakura-miku-hanami"],
    ["miku-ryuo", "rog-miku-ryuo"],
  ]) {
    const page = await readExportedPage(`collections/models/${id}/index.html`);
    const path = `artwork/blender/${file}.blend`;
    assert.ok(
      page.includes(
        `href="https://raw.githubusercontent.com/miku-qaq/sekai-zero/main/${path}"`,
      ),
      id,
    );
    const project = await readFile(new URL(`../${path}`, import.meta.url));
    assert.ok(project.length > 0, path);
  }
});
