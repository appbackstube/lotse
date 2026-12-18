import { convertFileSrc } from "@tauri-apps/api/core";
import { FileText, X } from "lucide-react";
import { isChatUpload } from "../chatAttachments";
import type { ChatAttachment } from "../types";

export function ChatUploads({
  images,
  removable,
  onRemove,
}: {
  images: ChatAttachment[];
  removable?: boolean;
  onRemove?: (path: string) => void;
}) {
  const attached = images.filter(isChatUpload);
  return attached.length ? (
    <div className="chat-images">
      {attached.map((image) => (
        <div key={image.path} className="chat-image">
          {image.kind === "image" ? (
            <img src={convertFileSrc(image.path)} alt={image.name} />
          ) : (
            <div className="chat-file-icon">
              <FileText size={28} aria-hidden="true" />
            </div>
          )}
          <span title={image.name}>{image.name}</span>
          {removable && (
            <button
              type="button"
              onClick={() => onRemove?.(image.path)}
              aria-label={`Remove ${image.name}`}
            >
              <X size={12} />
            </button>
          )}
        </div>
      ))}
    </div>
  ) : null;
}

export function ChatAssetNames({ attachments }: { attachments: ChatAttachment[] }) {
  const assets = attachments.filter(
    (attachment): attachment is Extract<ChatAttachment, { kind: "taskAsset" }> =>
      attachment.kind === "taskAsset",
  );
  return assets.length ? (
    <div className="flex flex-wrap gap-1.5">
      {assets.map((asset) => (
        <span
          key={asset.id}
          className="rounded-md border border-[#294536] bg-[#111A15] px-2 py-1 text-xs text-[#7C9B88]"
        >
          {asset.name}
        </span>
      ))}
    </div>
  ) : null;
}
