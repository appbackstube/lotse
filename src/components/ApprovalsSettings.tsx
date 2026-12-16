import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Plus, Trash2 } from "lucide-react";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

const promptModes = { on_request: "Ask when needed", never: "Don’t request approval", granular: "Choose what to ask about" };
const reviewers = { user: "Ask me", auto_review: "Use Codex automatic review" };
const categories = {
  sandbox_approval: "Run commands with additional sandbox access",
  rules: "Run commands covered by a prompt rule",
  skill_approval: "Run skill scripts that need approval",
  request_permissions: "Grant additional permissions for the current turn",
  mcp_elicitations: "Respond to MCP server prompts",
};
const fileModes = { workspace: "Workspace write", read_only: "Read-only", custom: "Custom profile" };
const pathModes = { read: "Read only", write: "Read and write", deny: "Block access" };
const approvalModes = { auto: "Codex automatic rules", prompt: "Require confirmation", writes: "Require confirmation for writes", approve: "Pre-allow" };
const toolModes = { inherit: "Use server default", ...approvalModes, disabled: "Disable tool" };
type ToolMode = Exclude<keyof typeof toolModes, "inherit">;
type Settings = {
  prompts: keyof typeof promptModes;
  reviewer: keyof typeof reviewers;
  categories: Record<keyof typeof categories, boolean>;
  files: keyof typeof fileModes;
  network: boolean;
  paths: { path: string; access: keyof typeof pathModes }[];
  serverDefault: keyof typeof approvalModes | null;
  tools: Record<string, ToolMode>;
};
type Snapshot = { settings: Settings; toolNames: string[]; builtInApprovals: Record<string, { approval_mode: keyof typeof approvalModes }> };

const defaults: Settings = {
  prompts: "on_request", reviewer: "user",
  categories: { sandbox_approval: true, rules: true, skill_approval: true, request_permissions: true, mcp_elicitations: true },
  files: "workspace", network: false, paths: [], serverDefault: null, tools: {},
};

function Choice<Key extends string>({ label, value, options, onChange }: { label: string; value: Key; options: Record<Key, string>; onChange: (value: Key) => void }) {
  return <Select value={value} onValueChange={(next) => { if (next && Object.prototype.hasOwnProperty.call(options, next)) onChange(next as Key); }}>
    <SelectTrigger aria-label={label} className="min-h-9 w-full border-[#294536] bg-[#050807] text-[#E8FFF0]"><SelectValue>{() => options[value]}</SelectValue></SelectTrigger>
    <SelectContent className="ios-select-content">{(Object.keys(options) as Key[]).map((key) => <SelectItem key={key} value={key}>{options[key]}</SelectItem>)}</SelectContent>
  </Select>;
}

function Setting({ title, help, children }: { title: string; help: ReactNode; children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
    <div><h3 className="text-sm font-semibold text-[#E8FFF0]">{title}</h3><p className="mt-1 text-xs leading-relaxed text-[#7C9B88]">{help}</p></div>
    <div>{children}</div>
  </div>;
}

export function ApprovalsSettings() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [draft, setDraft] = useState<Settings>(defaults);
  const [toolFilter, setToolFilter] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    void invoke<Snapshot>("load_approval_settings").then((result) => {
      if (current) { setSnapshot(result); setDraft(result.settings); }
    }).catch((reason: unknown) => { if (current) setError(String(reason)); });
    return () => { current = false; };
  }, []);

  const edit = (change: Partial<Settings>) => {
    setDraft((previous) => ({ ...previous, ...change }));
    setNotice("");
    setError("");
  };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!snapshot || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await invoke<Snapshot>("save_approval_settings", { settings: draft });
      setSnapshot(result);
      setDraft(result.settings);
      setNotice("Saved. All Codex threads use these settings on their next turn.");
    } catch (reason) { setError(String(reason)); }
    finally { setSaving(false); }
  };
  const setTool = (name: string, rule: keyof typeof toolModes) => {
    const tools = { ...draft.tools };
    if (rule === "inherit") delete tools[name];
    else tools[name] = rule;
    edit({ tools });
  };
  const tools = snapshot?.toolNames.filter((name) => name.includes(toolFilter.trim().toLowerCase())) ?? [];
  const dirty = snapshot !== null && JSON.stringify(snapshot.settings) !== JSON.stringify(draft);

  return <form onSubmit={(event) => void save(event)} className="mx-auto max-w-3xl space-y-5">
    <header><h2 className="text-[17px] font-semibold text-[#E8FFF0]">Approvals &amp; Access</h2><p className="mt-1 text-sm text-[#7C9B88]">One configuration for all Codex threads, including agents and pipelines. Managed policies can still restrict access.</p></header>
    {!snapshot && !error && <p role="status" className="text-sm text-[#7C9B88]">Loading approvals and access…</p>}
    {snapshot && <fieldset disabled={saving} className="min-w-0 space-y-4">
      <section className="space-y-4 rounded-xl border border-[#294536] bg-[#111A15] p-5">
        <Setting title="Approval prompts" help={draft.prompts === "never" ? "Codex won’t ask for extra access. Actions that still require approval are blocked; this setting does not grant more access." : "Choose when Codex may request approval. This does not change what it can already access."}>
          <Choice label="Approval prompts" value={draft.prompts} options={promptModes} onChange={(prompts) => edit({ prompts })} />
        </Setting>
        {draft.prompts === "granular" && <div className="ml-3 space-y-2 border-l border-[#294536] pl-4">
          <p className="text-xs text-[#7C9B88]">Unchecked categories cannot ask for approval.</p>
          {(Object.keys(categories) as (keyof typeof categories)[]).map((category) => <label key={category} className="flex items-center gap-2 text-sm text-[#E8FFF0]">
            <input type="checkbox" checked={draft.categories[category]} onChange={(event) => edit({ categories: { ...draft.categories, [category]: event.currentTarget.checked } })} />{categories[category]}
          </label>)}
        </div>}
        {draft.prompts !== "never" && <Setting title="Who reviews requests?" help="Automatic review evaluates requests; it does not approve everything.">
          <Choice label="Who reviews requests?" value={draft.reviewer} options={reviewers} onChange={(reviewer) => edit({ reviewer })} />
        </Setting>}
      </section>

      <section className="space-y-4 rounded-xl border border-[#294536] bg-[#111A15] p-5">
        <Setting title="File access" help="Workspace write allows edits in the workspace and temporary directories. Plan mode never grants file writes through the sandbox profile.">
          <Choice label="File access" value={draft.files} options={fileModes} onChange={(files) => edit({ files })} />
        </Setting>
        {draft.files === "custom" && <div className="ml-3 space-y-3 border-l border-[#294536] pl-4">
          <p className="text-xs leading-relaxed text-[#7C9B88]">Add absolute file or folder paths. Folders include their contents. Apart from minimal runtime reads, only listed paths are granted access. A blocked folder stays blocked even if a child path is granted access.</p>
          {draft.paths.map((rule, index) => <div key={index} className="flex flex-wrap gap-2">
            <Input aria-label={`Path ${index + 1}`} placeholder="/absolute/path" value={rule.path} required className="min-w-36 flex-1" onChange={(event) => { const path = event.currentTarget.value; edit({ paths: draft.paths.map((item, position) => position === index ? { ...item, path } : item) }); }} />
            <div className="w-40"><Choice label={`Access for path ${index + 1}`} value={rule.access} options={pathModes} onChange={(access) => edit({ paths: draft.paths.map((item, position) => position === index ? { ...item, access } : item) })} /></div>
            <button type="button" className="quiet-button h-9" aria-label={`Remove path ${index + 1}`} onClick={() => edit({ paths: draft.paths.filter((_, position) => position !== index) })}><Trash2 size={14} /></button>
          </div>)}
          <button type="button" className="quiet-button" disabled={draft.paths.length >= 100} onClick={() => edit({ paths: [...draft.paths, { path: "", access: "read" }] })}><Plus size={14} /> Add path</button>
        </div>}
        <Setting title="Network access" help="Controls network access for sandboxed Codex commands, not the connection to your model provider or MCP servers.">
          <Choice label="Network access" value={draft.network ? "allow" : "block"} options={{ block: "Restricted", allow: "Allow network access" }} onChange={(value) => edit({ network: value === "allow" })} />
        </Setting>
      </section>

      <section className="space-y-4 rounded-xl border border-[#294536] bg-[#111A15] p-5">
        <Setting title="Lotse MCP server" help="Choose which tools may run without confirmation. External MCP servers keep their existing policies.">
          <Choice label="Lotse MCP server default" value={draft.serverDefault ?? "lotse"} options={{ lotse: "Keep Lotse defaults", ...approvalModes }} onChange={(value) => edit({ serverDefault: value === "lotse" ? null : value })} />
        </Setting>
        <details className="ml-3 space-y-3 border-l border-[#294536] pl-4" open={Object.keys(draft.tools).length > 0 || undefined}>
          <summary className="cursor-pointer text-sm font-semibold text-[#E8FFF0]">Tool rules · {Object.keys(draft.tools).length} exceptions</summary>
          <p className="text-xs leading-relaxed text-[#7C9B88]">Pre-allow skips Codex’s tool confirmation, not Lotse’s own safeguards. If approval prompts are disabled, a tool that needs confirmation may be blocked.</p>
          <Input aria-label="Search Lotse tools" placeholder="Search tools…" value={toolFilter} onChange={(event) => setToolFilter(event.currentTarget.value)} />
          <div className="max-h-80 divide-y divide-[var(--ios-separator)] overflow-y-auto">
            {tools.length === 0 && <p className="py-3 text-xs text-[#7C9B88]">No matching tools.</p>}
            {tools.map((name) => {
              const rule = Object.prototype.hasOwnProperty.call(draft.tools, name) ? draft.tools[name] : undefined;
              const inherited = draft.serverDefault ?? snapshot.builtInApprovals[name]?.approval_mode ?? "auto";
              return <div key={name} className="grid gap-2 py-2 pr-2 sm:grid-cols-2 sm:items-center">
                <div className="min-w-0"><code className="break-all text-xs text-[#E8FFF0]">{name}</code><p className="text-xs text-[#7C9B88]">{rule ? "Tool exception" : `Inherits: ${approvalModes[inherited]}`}</p></div>
                <Choice label={`Approval rule for ${name}`} value={rule ?? "inherit"} options={toolModes} onChange={(mode) => setTool(name, mode)} />
              </div>;
            })}
          </div>
        </details>
      </section>
      <footer className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="quiet-button" onClick={() => edit(defaults)}>Restore defaults</button>
        <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-[#7C9B88]">Save when no Codex turn is running.</span><button type="submit" className="accent-button" disabled={!dirty || saving}>{saving ? "Saving…" : "Save settings"}</button></div>
      </footer>
    </fieldset>}
    {error && <p role="alert" className="text-sm text-[#FB7185]">{error}</p>}
    {notice && <p role="status" className="text-sm text-[#7C9B88]">{notice}</p>}
  </form>;
}
