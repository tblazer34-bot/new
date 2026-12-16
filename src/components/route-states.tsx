import { useT } from "@/lib/i18n";
import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export function RouteError({ error, reset }: ErrorComponentProps) {
  const t = useT();
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-semibold">{t("This page didn't load")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {error instanceof Error ? t(error.message) : t("Something went wrong.")}
      </p>
      <Button
        className="mt-6"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        {t("Try again")}
      </Button>
    </div>
  );
}

export function RouteNotFound() {
  const t = useT();
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-xl font-semibold">{t("Not found")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("This item no longer exists.")}</p>
      <Button asChild className="mt-6">
        <Link to="/products">{t("Back to products")}</Link>
      </Button>
    </div>
  );
}
