import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Download } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ChatAssetNames, ChatUploads } from "./ChatAttachments";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { taskDescriptionImages, taskDescriptionUrl } from "../taskDescriptionImages";
import type { RepositoryTask } from "../types";

export default function TaskArchive({
  tasks,
  onClose,
}: {
  tasks: RepositoryTask[];
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string>();
  const [assetError, setAssetError] = useState("");
  const task = tasks.find((entry) => entry.id === selectedId);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-[min(760px,94vw)] !max-w-none max-h-[85vh] overflow-y-auto">
        <DialogTitle>Task archive</DialogTitle>
        <DialogDescription>Archived tasks are read only and cannot be reopened.</DialogDescription>
        {!task ? (
          tasks.length ? (
            <ul className="space-y-2">
              {tasks.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    className="quiet-button w-full justify-between px-3 py-2 text-left"
                    onClick={() => {
                      setSelectedId(entry.id);
                      setAssetError("");
                    }}
                  >
                    <span>
                      {entry.number ? `#${entry.number} · ` : ""}
                      {entry.title}
                    </span>
                    <span className="text-xs opacity-70">
                      {new Date(entry.archivedAt!).toLocaleDateString()}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>No archived tasks.</p>
          )
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              className="quiet-button px-2 py-1"
              onClick={() => setSelectedId(undefined)}
            >
              Back to archive
            </button>
            <h3 className="text-lg font-semibold [overflow-wrap:anywhere]">
              {task.number ? `#${task.number} · ` : ""}
              {task.title}
            </h3>
            {task.description && (
              <div className="chat-markdown text-sm">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  rehypePlugins={[taskDescriptionImages]}
                  urlTransform={taskDescriptionUrl}
                >
                  {task.description}
                </ReactMarkdown>
              </div>
            )}
            {task.comments.length > 0 && (
              <section>
                <h4 className="font-semibold">Comments</h4>
                {task.comments.map((comment) => (
                  <article key={comment.id} className="border-t border-[var(--ios-separator)] py-2">
                    <p className="text-xs opacity-70">
                      {comment.author === "agent" ? "Agent" : "You"} ·{" "}
                      {new Date(comment.createdAt).toLocaleString()}
                    </p>
                    <div className="chat-markdown text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{comment.body}</ReactMarkdown>
                    </div>
                  </article>
                ))}
              </section>
            )}
            {(task.assets.length > 0 || task.attachments.length > 0) && (
              <section>
                <h4 className="font-semibold">Attachments</h4>
                <ChatUploads images={task.attachments} />
                <div className="flex flex-wrap gap-2">
                  {task.assets.map((asset) => (
                    <button
                      type="button"
                      key={asset.id}
                      className="quiet-button px-2 py-1"
                      onClick={() => {
                        setAssetError("");
                        void invoke("download_task_asset", {
                          taskId: task.id,
                          assetId: asset.id,
                          name: asset.name,
                        }).catch((reason) =>
                          setAssetError(reason instanceof Error ? reason.message : String(reason)),
                        );
                      }}
                    >
                      <Download size={14} /> {asset.name}
                    </button>
                  ))}
                </div>
                {assetError && <p role="alert">{assetError}</p>}
              </section>
            )}
            {task.chatMessages.length > 0 && (
              <section>
                <h4 className="font-semibold">Chat</h4>
                {task.chatMessages.map((entry) => (
                  <article key={entry.id} className="border-t border-[var(--ios-separator)] py-2">
                    <p className="text-xs opacity-70">
                      {entry.role === "user" ? "You" : "Agent"} ·{" "}
                      {new Date(entry.createdAt).toLocaleString()}
                    </p>
                    <div className="chat-markdown text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{entry.body}</ReactMarkdown>
                    </div>
                    <ChatUploads images={entry.attachments ?? []} />
                    <ChatAssetNames attachments={entry.attachments ?? []} />
                  </article>
                ))}
              </section>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
