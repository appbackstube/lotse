import { useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { taskFilterKey, taskFilterToken, type TaskFilterField } from "../taskFilter";

export function TaskFilter({ value, onChange, fields, error }: { value: string; onChange: (value: string) => void; fields: TaskFilterField[]; error?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const { start, token } = taskFilterToken(value, cursor);
  const negative = token.startsWith("-") ? "-" : "";
  const plain = negative ? token.slice(1) : token;
  const colon = plain.indexOf(":");
  const key = plain.slice(0, colon).replace(/"/g, "").toLowerCase();
  const field = colon >= 0 ? fields.find((item) => item.key.toLowerCase() === key) : undefined;
  const typed = (colon >= 0 ? plain.slice(colon + 1) : plain).replace(/"/g, "").toLowerCase();
  const displayedError = colon >= 0 && field && !typed ? undefined : error;
  const options = colon < 0
    ? fields.filter((item) => item.key.toLowerCase().includes(typed)).map((item) => ({ label: `${taskFilterKey(item.key)}:`, detail: item.label, replacement: `${negative}${taskFilterKey(item.key)}:` }))
    : (field?.values ?? []).filter((item) => item.toLowerCase().includes(typed)).map((item) => ({ label: item, detail: field!.label, replacement: `${negative}${taskFilterKey(field!.key)}:${/\s/.test(item) ? `"${item}"` : item} ` }));
  const insert = (replacement: string) => {
    const next = value.slice(0, start) + replacement + value.slice(cursor);
    const position = start + replacement.length;
    onChange(next); setCursor(position); setOpen(true);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(position, position); });
  };
  return <div className="task-filter" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <div className="ios-sidebar-search"><Search size={13} /><input ref={input} value={value} placeholder="Search tasks" aria-label="Search tasks" aria-invalid={!!displayedError} aria-expanded={open} aria-controls="task-filter-suggestions" title={displayedError} onFocus={(event) => { setCursor(event.currentTarget.selectionStart ?? 0); setOpen(true); }} onClick={(event) => setCursor(event.currentTarget.selectionStart ?? 0)} onChange={(event) => { onChange(event.currentTarget.value); setCursor(event.currentTarget.selectionStart ?? 0); setOpen(true); }} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }} onKeyUp={(event) => setCursor(event.currentTarget.selectionStart ?? 0)} />{value && <button type="button" aria-label="Clear task search" onClick={() => { onChange(""); setCursor(0); input.current?.focus(); }}><X size={13} /></button>}</div>
    {open && <div id="task-filter-suggestions" className="task-filter-popup"><div className="task-filter-caption">{colon < 0 ? "Filters" : field?.values ? "Values" : "Free text"}</div>{options.map((option, index) => <button key={`${option.label}-${index}`} type="button" className="task-filter-option" onMouseDown={(event) => event.preventDefault()} onClick={() => insert(option.replacement)}><span>{option.label}</span><small>{option.detail}</small></button>)}{colon >= 0 && field && !field.values && <div className="task-filter-caption">Enter a value; use quotes for spaces.</div>}{displayedError && <div className="task-filter-error" role="status">{displayedError}</div>}<div className="task-filter-help">Combine terms and filters · - excludes · use quotes for spaces<br />Custom fields use field. before the field name. Clear the search to reorder tasks.</div></div>}
  </div>;
}
