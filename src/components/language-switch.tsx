import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setLang, useLang } from "@/lib/i18n";

/** Switches the whole app between English and Arabic; the button names the other language. */
export function LanguageSwitch() {
  const lang = useLang();
  return (
    <Button
      variant="outline"
      size="sm"
      lang={lang === "ar" ? "en" : "ar"}
      data-testid="language-switch"
      onClick={() => setLang(lang === "ar" ? "en" : "ar")}
    >
      <Languages className="h-4 w-4" aria-hidden="true" />
      {lang === "ar" ? "English" : "العربية"}
    </Button>
  );
}
