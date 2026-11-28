import { ModelImage } from "../../model-image";
import { sitePath } from "@/lib/site-path";
import styles from "./exhibit.module.css";

type CoolingDetail = {
  title: string;
  caption: string;
  alt: string;
  reference?: string;
};
const cooling: Record<string, CoolingDetail> = {
  "astral-miku": {
    title: "束流环与七片扇叶",
    caption:
      "看青色叶片的最外缘：七个叶尖连在同一圈细环上，中央的 01 徽标随整副叶轮转动。环外带刻度的粉色饰条固定在导风罩上。",
    alt: "青色扇叶、01 轮毂徽标、叶尖束流环和固定的粉色饰条",
  },
  "miku-helios": {
    title: "前面板后的三把进风扇",
    caption:
      "移开前面板，可以看见三枚 140 mm 风扇纵向排列。方框和四角螺钉锁在机箱上，叶轮在框内旋转。转到背面，还能看到第四枚排风扇。",
    alt: "太阳神 II 移开前面板后，中间一枚进风扇的扇叶和四角安装框",
  },
  "miku-ryuo": {
    title: "三联冷排的扇叶与灯框",
    caption:
      "每把风扇有七片弯曲的宽叶。轮毂上的徽标跟随叶轮旋转，角垫、侧面灯饰和后方的冷排鳍片留在原位。",
    alt: "龙王 IV 冷排上的弯曲扇叶、轮毂徽标和青粉色风扇框",
  },
  "miku-thor": {
    title: "格栅下面的 135 mm 风扇",
    caption:
      "青黑双色的 ROG 眼纹沿着斜向格栅铺开。透过栅条的缝隙，可以看到后方的扇叶依次掠过。切到慢动作，更容易分辨固定的栅条和转动的叶轮。",
    alt: "雷神 III 顶部固定格栅及下方的风扇叶轮",
  },
  "device-nintendo-switch": {
    title: "OLED 主机的离心风扇",
    caption:
      "「查看风扇」会切开一小块虚拟背壳。小叶轮的叶片围成一圈，从中间吸气，沿蜗壳把空气送往顶边的鳍片。内部位置和比例依据拆机照片重建。",
    alt: "Nintendo Switch OLED 背面的局部剖视，露出离心叶轮与散热结构",
    reference:
      "https://www.ifixit.com/Guide/Nintendo+Switch+OLED+Model+Fan+Replacement/150096",
  },
  "device-nintendo-switch-2": {
    title: "Switch 2 的顶部排风通道",
    caption:
      "沿着局部剖面，从黑色叶轮向顶边看，排风通道接到散热鳍片，铜色热管把热量送到这里。剖面中的内部形状依据拆机照片近似建模。",
    alt: "Nintendo Switch 2 的离心风扇、铜色热管与顶部散热鳍片",
    reference: "https://www.ifixit.com/Guide/Nintendo+Switch+2+Fan+Replacement/194217",
  },
};

export function FanDetail({ slug }: { slug: string }) {
  const detail = cooling[slug];
  if (!detail) return null;
  return (
    <figure className={styles.coolingPlate}>
      <a
        className={styles.coolingImage}
        href={sitePath(`/models/${slug}-cooling-4k.webp`)}
      >
        <ModelImage
          slug={slug}
          kind="cooling"
          alt={detail.alt}
          loading="lazy"
          sizes="(max-width: 700px) calc(100vw - 40px), (max-width: 1330px) 54vw, 690px"
        />
        <span>查看 4K 原图</span>
      </a>
      <figcaption>
        <h2>{detail.title}</h2>
        <p>{detail.caption}</p>
        {detail.reference && <a href={detail.reference}>iFixit 拆机实拍</a>}
      </figcaption>
    </figure>
  );
}
