import type { Element, Root } from "hast";
import { defaultUrlTransform, type UrlTransform } from "react-markdown";

export const taskDescriptionUrl: UrlTransform = (url, key, node) => {
  if (
    node.tagName === "img" &&
    key === "src" &&
    /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[a-z\d+/]+=*$/i.test(url)
  )
    return url;
  return defaultUrlTransform(url);
};

export function taskDescriptionImages() {
  return (tree: Root) => {
    function replaceImages(parent: Root | Element) {
      for (let index = parent.children.length - 1; index >= 0; index--) {
        const child = parent.children[index];
        if (child.type === "element") replaceImages(child);
        if (child.type !== "raw") continue;

        const template = document.createElement("template");
        template.innerHTML = child.value;
        const nodes = Array.from(template.content.childNodes);
        if (
          !nodes.some((node) => node instanceof HTMLImageElement) ||
          !nodes.every(
            (node) =>
              node instanceof HTMLImageElement ||
              (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()),
          )
        )
          continue;

        const images = nodes.flatMap((node): Element[] => {
          if (!(node instanceof HTMLImageElement)) return [];
          const dimension = (name: string) => {
            const value = node.getAttribute(name);
            return value && /^\d+$/.test(value) ? Number(value) : undefined;
          };
          return [
            {
              type: "element",
              tagName: "img",
              children: [],
              position: child.position,
              properties: {
                src: node.getAttribute("src") ?? "",
                alt: node.alt,
                width: dimension("width"),
                height: dimension("height"),
              },
            },
          ];
        });
        parent.children.splice(index, 1, ...images);
      }
    }
    replaceImages(tree);
  };
}
