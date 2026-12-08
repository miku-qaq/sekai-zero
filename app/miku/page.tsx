import type { Metadata } from "next";
import { SiteFooter } from "../components/site-footer";
import { MikuStage } from "./stage";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "初音小舞台",
  description: "在 Mirena 的小舞台见见初音未来，和她打个招呼。",
};

export default function MikuPage() {
  return (
    <main id="main-content">
      <MikuStage />
      <SiteFooter />
    </main>
  );
}
