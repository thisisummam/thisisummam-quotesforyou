import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import appCss from "../styles.css?url";

const THEME_BOOT = `!function(){try{var t=localStorage.getItem("thisisummam-theme");var r=document.documentElement;if(t==="light"){r.classList.add("light");r.classList.remove("dark")}else{r.classList.add("dark");r.classList.remove("light")}var l=localStorage.getItem("thisisummam-lang");r.lang=l==="en"?"en":"id"}catch(e){document.documentElement.classList.add("dark")}}();`;

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "thisisummam" },
      { name: "description", content: "Quotes for you. A personal letter, one envelope at a time." },
      { name: "theme-color", content: "#000000" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/quotesforyou/favicon.svg" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/quotesforyou/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/quotesforyou/__grok/icon-180.png" },
    ],
    scripts: [{ children: THEME_BOOT }],
  }),
  component: () => (
    <html lang="id" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <AuthProvider>
          <Outlet />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});
