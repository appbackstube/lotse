import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MergeView } from "@codemirror/merge";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { openSearchPanel, search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, RangeSetBuilder, type Extension } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutter,
  gutterLineClass,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { isLargeCodeDocument } from "../codeMirror";
import { findCodeLanguage } from "../codeLanguage";
import { unchangedLineCount, type DiffChangeBlock } from "../diff";
import type { CodeSelection, CommentSide, DiffCell, FileDiff } from "../types";

export type DiffNavigation = { diff: FileDiff; index: number };

type ReviewCodeLine = {
  cell: DiffCell;
  side: CommentSide;
  kind: "context" | "added" | "removed" | "gap";
};

function reviewGap(diff: FileDiff, index: number): ReviewCodeLine[] {
  const count = index > 0 ? unchangedLineCount(diff.hunks[index - 1], diff.hunks[index]) : 0;
  return count
    ? [{ cell: { lineNumber: 0, text: `${count} unmodified lines` }, side: "compare", kind: "gap" }]
    : [];
}

function reviewUnifiedLines(diff: FileDiff): ReviewCodeLine[] {
  return diff.hunks.flatMap((hunk, index) => [
    ...reviewGap(diff, index),
    ...hunk.rows.flatMap((row): ReviewCodeLine[] =>
      row.kind === "changed"
        ? [
            { cell: row.old!, side: "base", kind: "removed" },
            { cell: row.new!, side: "compare", kind: "added" },
          ]
        : row.kind === "removed"
          ? [{ cell: row.old!, side: "base", kind: "removed" }]
          : [{ cell: row.new!, side: "compare", kind: row.kind }],
    ),
  ]);
}

class ChangeMarker extends GutterMarker {
  constructor(private readonly kind: ReviewCodeLine["kind"]) {
    super();
  }
  toDOM() {
    const marker = document.createElement("span");
    marker.className = `cm-review-change-marker ${this.kind}`;
    return marker;
  }
}

class ReviewGutterMarker extends GutterMarker {
  elementClass: string;
  constructor(kind: ReviewCodeLine["kind"]) {
    super();
    this.elementClass = `cm-review-gutter-${kind}`;
  }
}

export function CodeMirrorReviewWorkspace({
  mode,
  diff,
  changeBlocks,
  navigation,
  selection,
  onSelectLine,
}: {
  mode: "split" | "unified";
  diff: FileDiff;
  changeBlocks: DiffChangeBlock[];
  navigation: DiffNavigation | null;
  selection: CodeSelection | null;
  onSelectLine: (side: CommentSide, cell: DiffCell, extend: boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | MergeView | null>(null);
  const [selectionCompartment] = useState(() => new Compartment());
  const onSelectLineRef = useRef(onSelectLine);
  useLayoutEffect(() => {
    onSelectLineRef.current = onSelectLine;
  }, [onSelectLine]);
  const baseLines = useMemo<ReviewCodeLine[]>(
    () =>
      diff.hunks.flatMap((hunk, index) => [
        ...reviewGap(diff, index),
        ...hunk.rows.flatMap((row) =>
          row.old
            ? [
                {
                  cell: row.old,
                  side: "base" as const,
                  kind:
                    row.kind === "changed" || row.kind === "removed"
                      ? ("removed" as const)
                      : ("context" as const),
                },
              ]
            : [],
        ),
      ]),
    [diff],
  );
  const compareLines = useMemo<ReviewCodeLine[]>(
    () =>
      diff.hunks.flatMap((hunk, index) => [
        ...reviewGap(diff, index),
        ...hunk.rows.flatMap((row) =>
          row.new
            ? [
                {
                  cell: row.new,
                  side: "compare" as const,
                  kind:
                    row.kind === "changed" || row.kind === "added"
                      ? ("added" as const)
                      : ("context" as const),
                },
              ]
            : [],
        ),
      ]),
    [diff],
  );
  const unifiedLines = useMemo(() => reviewUnifiedLines(diff), [diff]);
  const documents = useMemo(
    () => ({
      base: baseLines.map((line) => line.cell.text).join("\n"),
      compare: compareLines.map((line) => line.cell.text).join("\n"),
      unified: unifiedLines.map((line) => line.cell.text).join("\n"),
    }),
    [baseLines, compareLines, unifiedLines],
  );
  const largeFile =
    isLargeCodeDocument(mode === "unified" ? documents.unified : documents.base) ||
    (mode === "split" && isLargeCodeDocument(documents.compare));
  const language = useCodeMirrorLanguage(diff.path, false, !largeFile);
  useEffect(() => {
    if (!host.current) return;
    const extensions = (lines: ReviewCodeLine[]) => {
      const changeLines = [];
      let lineStart = 0;
      for (const line of lines) {
        if (line.kind !== "context")
          changeLines.push(
            Decoration.line({ class: `cm-review-${line.kind}-line` }).range(lineStart),
          );
        lineStart += line.cell.text.length + 1;
      }
      const changeHighlights = changeLines.length
        ? [EditorView.decorations.of(Decoration.set(changeLines))]
        : [];
      const gutterColors = new RangeSetBuilder<GutterMarker>();
      let gutterStart = 0;
      for (const line of lines) {
        if (line.kind !== "context")
          gutterColors.add(gutterStart, gutterStart, new ReviewGutterMarker(line.kind));
        gutterStart += line.cell.text.length + 1;
      }
      const changeGutter = gutter({
        class: "cm-review-change-gutter",
        markers(view) {
          const markers = new RangeSetBuilder<GutterMarker>();
          lines.forEach((line, index) => {
            if (line.kind === "added" || line.kind === "removed")
              markers.add(
                view.state.doc.line(index + 1).from,
                view.state.doc.line(index + 1).from,
                new ChangeMarker(line.kind),
              );
          });
          return markers.finish();
        },
      });
      return [
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        changeGutter,
        lineNumbers({ formatNumber: (number) => String(lines[number - 1]?.cell.lineNumber || "") }),
        gutterLineClass.of(gutterColors.finish()),
        selectionCompartment.of(EditorView.decorations.of(Decoration.none)),
        appliedDiffTheme,
        ...language,
        ...codeSearch,
        ...(largeFile ? [] : [EditorView.lineWrapping]),
        ...changeHighlights,
        EditorView.domEventHandlers({
          mousedown(event, editor) {
            const position = editor.posAtCoords({ x: event.clientX, y: event.clientY });
            const reviewLine =
              position === null ? null : lines[editor.state.doc.lineAt(position).number - 1];
            if (reviewLine && reviewLine.kind !== "gap")
              onSelectLineRef.current(reviewLine.side, reviewLine.cell, event.shiftKey);
            return false;
          },
        }),
      ];
    };
    const view =
      mode === "unified"
        ? new EditorView({
            doc: documents.unified,
            extensions: extensions(unifiedLines),
            parent: host.current,
          })
        : new MergeView({
            a: { doc: documents.base, extensions: extensions(baseLines) },
            b: { doc: documents.compare, extensions: extensions(compareLines) },
            parent: host.current,
            orientation: "a-b",
            gutter: false,
            diffConfig: largeFile ? { scanLimit: 200, timeout: 50 } : undefined,
          });
    viewRef.current = view;
    const openSearch = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        const editor = view instanceof MergeView ? (view.a.hasFocus ? view.a : view.b) : view;
        editor.focus();
        openSearchPanel(editor);
      }
    };
    window.addEventListener("keydown", openSearch);
    return () => {
      window.removeEventListener("keydown", openSearch);
      viewRef.current = null;
      view.destroy();
    };
  }, [
    baseLines,
    compareLines,
    documents,
    language,
    largeFile,
    mode,
    selectionCompartment,
    unifiedLines,
  ]);
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const update = (editor: EditorView, lines: ReviewCodeLine[]) => {
      const marks = [];
      let from = 0;
      for (const line of lines) {
        if (
          selection?.filePath === diff.path &&
          selection.side === line.side &&
          selection.lines.some(
            (item) => item.lineNumber === line.cell.lineNumber && item.text === line.cell.text,
          )
        )
          marks.push(Decoration.line({ class: "cm-review-selected-line" }).range(from));
        from += line.cell.text.length + 1;
      }
      editor.dispatch({
        effects: selectionCompartment.reconfigure(EditorView.decorations.of(Decoration.set(marks))),
      });
    };
    if (view instanceof MergeView) {
      update(view.a, baseLines);
      update(view.b, compareLines);
    } else update(view, unifiedLines);
  }, [baseLines, compareLines, diff.path, mode, selection, selectionCompartment, unifiedLines]);
  useEffect(() => {
    if (navigation?.diff !== diff) return;
    const block = changeBlocks[navigation.index];
    const view = viewRef.current;
    if (!block || !view) return;
    const lines =
      mode === "unified" ? unifiedLines : block.side === "base" ? baseLines : compareLines;
    const lineIndex = lines.findIndex(
      (line) => line.side === block.side && line.cell.lineNumber === block.lineNumber,
    );
    if (lineIndex < 0) return;
    const editor = view instanceof MergeView ? (block.side === "base" ? view.a : view.b) : view;
    editor.dispatch({
      effects: EditorView.scrollIntoView(editor.state.doc.line(lineIndex + 1).from, {
        y: "center",
      }),
    });
  }, [baseLines, changeBlocks, compareLines, diff, mode, navigation, unifiedLines]);
  return (
    <div className="flex h-full min-h-0 flex-col bg-[#111A15]">
      {largeFile && (
        <div
          role="status"
          className="shrink-0 border-b border-[#294536] bg-[#111A15] px-[18px] py-1.5 text-xs text-[#7C9B88]"
        >
          Performance mode · wrapping is off for this large file.
        </div>
      )}
      <div
        ref={host}
        className={`codemirror-review codemirror-diff codemirror-review-${mode} min-h-0 flex-1`}
      />
    </div>
  );
}

export function CodeMirrorFileEditor({
  path,
  content,
  onChange,
  onSave,
}: {
  path: string;
  content: string;
  onChange: (content: string) => void;
  onSave: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const documentRef = useRef(content);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
    onSaveRef.current = onSave;
  }, [onChange, onSave]);
  const language = useCodeMirrorLanguage(path);
  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({
      doc: documentRef.current,
      extensions: [
        lineNumbers(),
        appliedDiffTheme,
        ...codeSearch,
        keymap.of([
          {
            key: "Mod-s",
            preventDefault: true,
            run: () => {
              onSaveRef.current();
              return true;
            },
          },
        ]),
        ...language,
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            documentRef.current = update.state.doc.toString();
            onChangeRef.current(documentRef.current);
          }
        }),
      ],
      parent: host.current,
    });
    view.focus();
    return () => view.destroy();
  }, [content, language, path]);
  return (
    <div
      ref={host}
      className="codemirror-review codemirror-diff codemirror-file-editor h-full min-h-0 bg-[#111A15]"
    />
  );
}

export function ChatCodeBlock({ code, language }: { code: string; language?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const [languageCompartment] = useState(() => new Compartment());
  const languageExtensions = useCodeMirrorLanguage(language ?? "", true);
  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({
      doc: code,
      parent: host.current,
      extensions: [
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        lineNumbers(),
        appliedDiffTheme,
        languageCompartment.of([]),
      ],
    });
    viewRef.current = view;
    return () => {
      viewRef.current = null;
      view.destroy();
    };
  }, [code, languageCompartment]);
  useEffect(() => {
    viewRef.current?.dispatch({ effects: languageCompartment.reconfigure(languageExtensions) });
  }, [code, languageCompartment, languageExtensions]);
  return (
    <div
      ref={host}
      className="chat-code-block codemirror-diff"
      aria-label={language ? `${language} code` : "Code"}
    />
  );
}

const appliedDiffTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "var(--ios-elevated-background)",
      color: "var(--ios-label)",
      fontSize: "13px",
    },
    ".cm-gutters": {
      backgroundColor: "var(--ios-background)",
      color: "var(--ios-tertiary-label)",
      border: "0",
    },
    ".cm-content": { fontFamily: "var(--font-mono)", lineHeight: "22px", padding: "8px 0" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--ios-label)" },
    ".cm-line": { minHeight: "22px", padding: "0 10px" },
  },
  { dark: true },
);

const codeHighlightStyle = HighlightStyle.define([
  {
    tag: [tags.keyword, tags.modifier, tags.controlKeyword, tags.definitionKeyword],
    class: "cm-code-keyword",
  },
  {
    tag: [
      tags.typeName,
      tags.className,
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
    ],
    class: "cm-code-type",
  },
  { tag: [tags.string, tags.character, tags.attributeValue, tags.regexp], class: "cm-code-string" },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], class: "cm-code-number" },
  { tag: [tags.tagName, tags.attributeName], class: "cm-code-name" },
  { tag: tags.operator, class: "cm-code-type" },
  { tag: tags.comment, class: "cm-code-comment" },
]);

const codeHighlighting = syntaxHighlighting(codeHighlightStyle);
const noCodeMirrorExtensions: Extension[] = [];
const codeSearch = [search({ top: true }), keymap.of(searchKeymap)];

function useCodeMirrorLanguage(value: string, byName = false, enabled = true) {
  const [extensions, setExtensions] = useState<Extension[]>([codeHighlighting]);
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    setExtensions([codeHighlighting]);
    const language = findCodeLanguage(value, byName);
    if (language)
      void language
        .load()
        .then((support) => {
          if (current) setExtensions([support, codeHighlighting]);
        })
        .catch(() => {});
    return () => {
      current = false;
    };
  }, [byName, enabled, value]);
  return enabled ? extensions : noCodeMirrorExtensions;
}

export function CodeMirrorFilePreview({
  path,
  content,
  line,
}: {
  path: string;
  content: string;
  line: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const language = useCodeMirrorLanguage(path);
  useEffect(() => {
    if (!host.current) return;
    const doc = EditorState.create({ doc: content }).doc;
    const target = doc.line(Math.min(line, doc.lines));
    const view = new EditorView({
      doc: content,
      parent: host.current,
      extensions: [
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        lineNumbers(),
        appliedDiffTheme,
        ...codeSearch,
        ...language,
        EditorView.decorations.of(
          Decoration.set([Decoration.line({ class: "cm-reference-line" }).range(target.from)]),
        ),
      ],
    });
    view.dispatch({
      selection: { anchor: target.from },
      effects: EditorView.scrollIntoView(target.from, { y: "center" }),
    });
    return () => view.destroy();
  }, [content, language, line]);
  return <div ref={host} className="reference-code codemirror-diff h-full min-h-0" />;
}

export function CodeMirrorTaskDiff({
  diff,
  applied = false,
}: {
  diff: FileDiff;
  applied?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => reviewUnifiedLines(diff), [diff]);
  const language = useCodeMirrorLanguage(diff.path);
  useEffect(() => {
    if (!host.current) return;
    const decorations = [];
    const colors = new RangeSetBuilder<GutterMarker>();
    let from = 0;
    for (const line of lines) {
      if (line.kind !== "context") {
        decorations.push(Decoration.line({ class: `cm-review-${line.kind}-line` }).range(from));
        colors.add(from, from, new ReviewGutterMarker(line.kind));
      }
      from += line.cell.text.length + 1;
    }
    const view = new EditorView({
      doc: lines.map((line) => line.cell.text).join("\n"),
      parent: host.current,
      extensions: [
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        lineNumbers({ formatNumber: (number) => String(lines[number - 1]?.cell.lineNumber || "") }),
        gutterLineClass.of(colors.finish()),
        appliedDiffTheme,
        ...language,
        ...(applied ? [] : [EditorView.lineWrapping]),
        EditorView.decorations.of(Decoration.set(decorations)),
      ],
    });
    if (applied) {
      view.scrollDOM.tabIndex = 0;
      view.scrollDOM.setAttribute("role", "region");
      view.scrollDOM.setAttribute("aria-label", "Applied diff");
    }
    return () => view.destroy();
  }, [applied, language, lines]);
  return (
    <div
      ref={host}
      className={`codemirror-diff ${applied ? "applied-diff" : "codemirror-task-diff"}`}
    />
  );
}
