import { astralExhibit } from "./astral-miku";
import { controllerCollection } from "./controllers";
import { deviceCollection } from "./devices";
import { headphoneCollection } from "./headphones";

export type ExhibitGroup = "rog" | "devices" | "controllers" | "headphones";
export type HardwareExhibit = {
  id: string;
  name: string;
  edition: string;
  group: ExhibitGroup;
  kind: string;
  detail: string;
  source: string;
  artSource?: string;
  angles?: readonly [number, number, number];
};

const china = "https://rog.asus.com.cn/";
const duo = "RO姬 × 初音未来版";
export const rooms: { id: ExhibitGroup; name: string }[] = [
  { id: "rog", name: "RO姬 × 初音未来" },
  { id: "devices", name: "主机与移动设备" },
  { id: "controllers", name: "游戏手柄" },
  { id: "headphones", name: "耳机" },
];

const collaboration: HardwareExhibit[] = [
  {
    id: "astral-miku",
    name: astralExhibit.name,
    kind: "显卡",
    edition: duo,
    group: "rog",
    source: astralExhibit.overview,
    detail:
      "背板左侧是红黑配色的 RO姬，右侧是青发初音。两个人物之间的黑色 X 形压架与卡尾的第四枚风扇都是独立的立体部件。",
  },
  {
    id: "miku-x870e",
    artSource:
      "https://dlcdnwebimgs.asus.com.cn/gain/F5EFCD89-361F-4AA5-ACE8-292FA72FF7A3",
    name: "ROG Strix X870E-H",
    kind: "主板",
    edition: "Gaming WiFi7 S",
    group: "rog",
    source:
      china +
      "motherboards/rog-strix/rog-strix-x870e-h-gaming-wifi7-s-hatsune-miku-edition/",
    angles: [0.15, 0.29, -0.025],
    detail:
      "先看左上方 I/O 装甲的双人彩绘，再顺着 CPU 插座往下找，第一块 M.2 散热片上还有两枚像素头像。翻到背面，可以看到两人的剪影。",
  },
  {
    id: "miku-helios",
    artSource:
      "https://dlcdnwebimgs.asus.com.cn/files/media/202507/674416c8-4769-4a9b-8f76-f8a95239030b/5.jpg",
    name: "ROG 太阳神 II",
    kind: "机箱",
    edition: "Helios II",
    group: "rog",
    source: china + "cases/rog-strix-helios-ii-hatsune-miku-edition/",
    angles: [0.24, 0.67, 0],
    detail:
      "初音立绘占据机箱前面板。绕到透窗一侧，朝电源舱罩下沿看，洋红色的 RO姬剪影和青绿色的初音剪影并排印在那里。",
  },
  {
    id: "miku-ryuo",
    artSource:
      "https://dlcdnwebimgs.asus.com.cn/files/media/202507/d08f0a64-1124-427a-9563-824a2f1ef20a/7.jpg",
    name: "ROG 龙王 IV 360",
    kind: "一体式水冷",
    edition: "Ryuo IV 360 ARGB",
    group: "rog",
    source:
      china +
      "cooling/cpu-liquid-coolers/rog-ryuo/rog-ryuo-iv-360-argb-hatsune-miku-edition/",
    angles: [0.15, 0.2, 0.01],
    detail:
      "沿双编织管从三风扇冷排转向冷头，曲面屏采用华硕中国展示的双人预设画面。稍微侧转，可以看到画面随屏幕一起弯曲。",
  },
  {
    id: "miku-thor",
    artSource:
      "https://dlcdnwebimgs.asus.com.cn/files/media/202508/6ee49836-298d-49a1-9028-53a435da6bc1/PS_05.jpg",
    name: "ROG 雷神 III 1200W",
    kind: "电源",
    edition: "Thor 1200W Platinum III",
    group: "rog",
    source: china + "power-supply-units/rog-thor/rog-thor-1200p3-miku/",
    angles: [0.32, 0.39, 0],
    detail:
      "两位角色在磁吸 OLED 屏上变成了白色像素头像，中间隔着一颗小爱心。转向顶部，可以透过斜向格栅看到进气风扇。",
  },
  {
    id: "miku-xg27",
    artSource:
      "https://dlcdnwebimgs.asus.com.cn/gain/3E815048-F2A1-4BF7-BD89-7DD5BE76CA95",
    name: "ROG 绝神 27″",
    kind: "显示器",
    edition: "Strix XG27ACMEG-R",
    group: "rog",
    source:
      china + "monitors/27-to-31-5-inches/rog-strix-xg27acmeg-r-hatsune-miku-edition/",
    angles: [0.075, -0.2, 0],
    detail:
      "正面保留了国行 -R 产品图上的开屏画面，左侧是 RO姬，右侧是初音。绕到屏幕后面，还能看到支架转轴、穿线孔和收在下沿的接口。",
  },
  {
    id: "miku-arion",
    artSource:
      "https://dlcdnwebimgs.asus.com.cn/files/media/202507/45fe2a7b-a2f2-43d3-9e2f-7d8cc57e9db7/18.jpg",
    name: "ROG 幻影 Arion",
    kind: "M.2 硬盘盒",
    edition: "Strix Arion",
    group: "rog",
    source: china + "storage/rog-strix-arion-hatsune-miku-edition/",
    angles: [0.13, -0.28, -0.79],
    detail:
      "绿色挂带上有两枚像素人物，红黑的 RO姬和青绿双马尾的初音之间是一段白色波形。盒体正面是 01 与均衡器，背面刻着初音的条纹剪影。",
  },
  {
    id: "miku-gs7",
    artSource:
      "https://dlcdnwebimgs.asus.com.cn/files/media/202507/606b7a23-bac3-47a2-9e24-cbf37fa7fbe5/GS7_04.jpg",
    name: "ROG 魔盒 GS7",
    kind: "Wi-Fi 7 路由器",
    edition: "Strix GS7",
    group: "rog",
    source: china + "networking/rog-strix-gs7-hatsune-edition/",
    angles: [0.14, 0.5, 0],
    detail:
      "窄面上印着两位角色的像素头像，另一侧的散热格栅里藏着双人剪影。点「RO姬光栅画」可在透明侧窗切换两幅原厂光栅画，分别近看两位角色。",
  },
];

const notes: Record<string, string> = {
  "device-nintendo-switch":
    "白色 Joy-Con 和 OLED 屏之间有两道细接缝。转到背面可以看到横跨机身的大支架。白色取自馆藏参考图。",
  "device-nintendo-switch-2":
    "观察两支 Joy-Con 2 的摇杆根部与内侧边缘，可以看到浅蓝和橙色。背面的 U 形支架与上一代 OLED 主机不同。",
  "device-iphone-17-pro":
    "从背面看横向相机平台，再转到侧边观察镜头凸起的层次。星宇橙色沿着一体式机身延伸到圆角。",
  "device-ipad-pro-m5":
    "横过来观察超薄边框、后置摄像头和三枚 Smart Connector 触点，深空黑色铝合金背面与玻璃正面有不同的反光。",
  "controller-xbox-carbon-black":
    "非对称双摇杆之间是分享键，右侧四枚碳黑按键分别印着四色 ABXY。转到背面可以看握把和电池盖。",
  "controller-switch-pro":
    "烟灰色控制面板由一圈细接缝勾边。转到上沿看两组肩键，再回到正面找独立的截屏键。",
  "controller-switch2-pro":
    "正面的 C 键和底部耳机孔辨认出第二代。把手柄转过来，两侧握把内缘还各有一枚背键。",
  "controller-apex4-yae-miko":
    "樱粉外壳右握把印着八重神子的线稿。顶端面板有一朵樱花，转到背面可以看到四枚背键。",
  "device-airpods-pro-3":
    "耳机和打开的充电盒一起陈列。转到侧面观察倾斜的耳塞、短柄，以及盖子与盒身相接的转轴。",
  "device-airpods-max-2":
    "午夜色耳罩与网状头梁之间由金属支臂连接。放大右侧耳罩上缘，可以近看数码旋钮。",
  "headphone-sony-wh-1000xm5":
    "铂金银耳罩的外壳连成平滑曲面。转动模型，能看清细头梁接入耳罩的单侧支点。",
  "headphone-sony-wh-1000xm6":
    "黑色耳罩上方是这一代重新采用的折叠铰链。放大查看铰链圆轴，再回到正面比较左右耳罩的轮廓。",
};
type Owned = {
  id: string;
  title: string;
  edition: string | null;
  sourceUrl: string;
  category?: string;
};
function owned(entries: readonly Owned[], group: ExhibitGroup): HardwareExhibit[] {
  return entries.map((entry) => ({
    id: entry.id,
    name: entry.title,
    edition: entry.edition ?? "",
    source: entry.sourceUrl,
    group,
    kind: entry.category ?? "手柄",
    detail: notes[entry.id],
    angles: entry.id === "device-iphone-17-pro" ? [0.1, 2.76, 0.035] : undefined,
  }));
}
export const hardwareExhibits = [
  ...collaboration,
  ...owned(deviceCollection, "devices"),
  ...owned(controllerCollection, "controllers"),
  ...owned(headphoneCollection, "headphones"),
];
export const exhibitPath = (id: string) =>
  id === "astral-miku" ? astralExhibit.path : `/collections/models/${id}/`;
export const posterPath = (id: string) => `/models/${id}-poster-hd.webp`;
