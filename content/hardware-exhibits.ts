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
      "沿着两根编织管转到泵头，曲面屏上是国行预设里的 RO姬与初音。稍稍俯视，能看见青色边框下的散热片。翻到背面，铜底四角各有一组弹簧螺丝。",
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
    "四色 ABXY 和分享键位于正面。点「查看扳机」，从背侧分别试按 LT 和 RT，观察弯曲的指腹接触面如何绕轴收进握把，同时留意上方的 LB 和 RB。",
  "controller-switch-pro":
    "烟灰色面板上有独立的截屏键。切到扳机近景，先找窄肩键 L 和 R，再试按后排宽一些的 ZL 和 ZR，观察两排按键之间的分缝。",
  "controller-switch2-pro":
    "先看正面的 C 键，再到背侧试按浅色 ZL 和 ZR。沿着按键边缘向下看，握把内侧还各有一枚独立的背键。",
  "controller-apex4-yae-miko":
    "樱粉右握把上印着八重神子线稿。到侧后方试按 LT 和 RT，可以看到扳机与前排肩键各自的轮廓。转向背面还能找到四枚背键。",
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
function studioAngles(id: string, group: ExhibitGroup): HardwareExhibit["angles"] {
  if (id === "device-iphone-17-pro") return [0.1, 2.76, 0.035];
  if (group === "controllers") return [0.35, -0.32, -0.025];
  if (group === "headphones" || id === "device-airpods-max-2")
    return [0.1, -0.78, 0.055];
}

function owned(entries: readonly Owned[], group: ExhibitGroup): HardwareExhibit[] {
  return entries.map((entry) => ({
    id: entry.id,
    name: entry.title,
    edition: entry.edition ?? "",
    source: entry.sourceUrl,
    group,
    kind: entry.category ?? "手柄",
    detail: notes[entry.id],
    angles: studioAngles(entry.id, group),
  }));
}
export const rogExhibitCount = collaboration.length;
export const hardwareExhibits = [
  ...collaboration,
  ...owned(deviceCollection, "devices"),
  ...owned(controllerCollection, "controllers"),
  ...owned(headphoneCollection, "headphones"),
];
export const exhibitPath = (id: string) =>
  id === "astral-miku" ? astralExhibit.path : `/collections/models/${id}/`;
export const posterPath = (id: string) => `/models/${id}-poster-hd.webp`;
