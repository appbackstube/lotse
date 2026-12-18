import { useId, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import {
  decodeTaskFilterText,
  formatTaskFilterText,
  taskFilterKey,
  taskFilterToken,
  type TaskFilterField,
} from "../taskFilter";

export function TaskFilter({
  value,
  onChange,
  fields,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  fields: TaskFilterField[];
  error?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const suggestionsId = useId();
  const errorId = `${suggestionsId}-error`;
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const { start, end, token, separator: colon } = taskFilterToken(value, cursor);
  const negative = token.startsWith("-") ? "-" : "";
  const key =
    colon < 0 ? "" : decodeTaskFilterText(token.slice(negative.length, colon)).toLowerCase();
  const field = colon >= 0 ? fields.find((item) => item.key.toLowerCase() === key) : undefined;
  const typed = decodeTaskFilterText(
    token.slice(colon >= 0 ? colon + 1 : negative.length),
  ).toLowerCase();
  const displayedError = colon >= 0 && field && !typed ? undefined : error;
  const options =
    colon < 0
      ? fields
          .filter((item) => item.key.toLowerCase().includes(typed))
          .map((item) => ({
            label: `${taskFilterKey(item.key)}:`,
            detail: item.label,
            replacement: `${negative}${taskFilterKey(item.key)}:`,
          }))
      : (field?.values ?? [])
          .filter((item) => item.toLowerCase().includes(typed))
          .map((item) => ({
            label: item,
            detail: field!.label,
            replacement: `${negative}${taskFilterKey(field!.key)}:${formatTaskFilterText(item)} `,
          }));
  const insert = (replacement: string) => {
    const suffix = value.slice(end);
    const next =
      value.slice(0, start) +
      replacement +
      (replacement.endsWith(" ") ? suffix.replace(/^ /, "") : suffix);
    const position = start + replacement.length;
    onChange(next);
    setCursor(position);
    setOpen(true);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(position, position);
    });
  };
  return (
    <div
      className="task-filter"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className="ios-sidebar-search">
        <Search size={13} />
        <input
          ref={input}
          value={value}
          placeholder="Search tasks"
          aria-label="Search tasks"
          aria-invalid={!!displayedError}
          aria-controls={open ? suggestionsId : undefined}
          aria-describedby={open && displayedError ? errorId : undefined}
          title={displayedError}
          onFocus={(event) => {
            setCursor(event.currentTarget.selectionStart ?? 0);
            setOpen(true);
          }}
          onClick={(event) => setCursor(event.currentTarget.selectionStart ?? 0)}
          onChange={(event) => {
            onChange(event.currentTarget.value);
            setCursor(event.currentTarget.selectionStart ?? 0);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
          onKeyUp={(event) => setCursor(event.currentTarget.selectionStart ?? 0)}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear task search"
            onClick={() => {
              onChange("");
              setCursor(0);
              input.current?.focus();
            }}
          >
            <X size={13} />
          </button>
        )}
      </div>
      {open && (
        <div
          id={suggestionsId}
          role="group"
          aria-label="Task filter suggestions"
          className="task-filter-popup"
        >
          <div className="task-filter-caption">
            {colon < 0 ? "Filters" : field?.values ? "Values" : "Free text"}
          </div>
          {[...new Map(options.map((option) => [option.replacement, option])).values()].map(
            (option) => (
              <button
                key={option.replacement}
                type="button"
                className="task-filter-option"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => insert(option.replacement)}
              >
                <span>{option.label}</span>
                <small>{option.detail}</small>
              </button>
            ),
          )}
          {colon >= 0 && field && !field.values && (
            <div className="task-filter-caption">Enter a value; use quotes for spaces.</div>
          )}
          {displayedError && (
            <div id={errorId} className="task-filter-error" role="status">
              {displayedError}
            </div>
          )}
          <div className="task-filter-help">
            Combine terms and filters · - excludes · use quotes for spaces
            <br />
            Custom fields use field. before the field name.
          </div>
        </div>
      )}
    </div>
  );
}
