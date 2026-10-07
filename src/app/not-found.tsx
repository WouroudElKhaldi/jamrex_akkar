import { getT } from "@/i18n";
import { NotFoundView } from "@/components/not-found-view";

// No headers() here: a 404 inside a cached page must not force that page to render per request.
// Both languages' strings go to the client, which picks one from the URL.
export default function NotFound() {
  const text = (l: "en" | "ar") => {
    const t = getT(l);
    return { title: t("common.notFound"), body: t("common.notFoundText"), home: t("common.goHome") };
  };
  return <NotFoundView en={text("en")} ar={text("ar")} />;
}
