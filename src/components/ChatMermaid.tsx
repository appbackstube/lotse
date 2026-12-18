import { useEffect, useState, type ReactNode } from "react";

export function ChatMermaid({ code, fallback }: { code: string; fallback: ReactNode }) {
  const [result, setResult] = useState<{ code: string; url: string } | null>(null);
  useEffect(() => {
    let active = true;
    void import("pele/lazy")
      .then(async ({ renderAsync }) => {
        const { svg } = await renderAsync(code, { links: false, images: false });
        if (active)
          setResult({ code, url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` });
      })
      .catch(() => {
        if (active) setResult({ code, url: "" });
      });
    return () => {
      active = false;
    };
  }, [code]);
  if (!result || result.code !== code || !result.url) return fallback;
  return (
    <div className="chat-mermaid">
      <img src={result.url} alt="Mermaid diagram" />
    </div>
  );
}
