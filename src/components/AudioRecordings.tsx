import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ask } from "@tauri-apps/plugin-dialog";
import { ChevronLeft, ChevronRight, Download, Mic, Music2 } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { cn } from "@/lib/utils";
import { fileStore } from "../fileStore";
import { voiceLanguageKey, voiceModelKey } from "./VoiceSettings";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "./ui/popover";

type AudioRecording = {
  id: string;
  title: string;
  startedAt: number;
  durationMs: number;
  summary: string | null;
  interrupted?: boolean;
  needsExport?: boolean;
};

type AudioRecordingState =
  | { phase: "idle" | "starting" | "processing" }
  | { phase: "recording"; startedAt: number };

const controls = {
  idle: "Start recording",
  starting: "Starting recording…",
  recording: "Stop recording",
  processing: "Generating summary…",
};

const actionClass = "inline-flex min-h-7 items-center gap-1.5 rounded-[7px] border border-border px-2.5 text-xs hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring";

function elapsedTime(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function recordingDate(recording: AudioRecording) {
  const date = new Date(recording.startedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  return recording.needsExport ? date : `${date} · ${elapsedTime(recording.durationMs)}`;
}

function RecordingTimer({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <span className="pomodoro-toolbar-time" aria-hidden="true">{elapsedTime(now - startedAt)}</span>;
}

function RecordingDetails({ recording, onBack, onDownload, onDelete }: {
  recording: AudioRecording;
  onBack: () => void;
  onDownload: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const back = useRef<HTMLButtonElement>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  useEffect(() => { back.current?.focus(); }, []);

  const copySummary = async () => {
    if (!recording.summary) return;
    try {
      await navigator.clipboard.writeText(recording.summary);
      setCopyStatus("Summary copied.");
    } catch {
      setCopyStatus("Could not copy the summary. Select the text to copy it manually.");
    }
  };

  const downloadAudio = async () => {
    setDownloading(true);
    setDownloadError(false);
    try {
      await onDownload(recording.id);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  };

  const deleteRecording = async () => {
    setDeleting(true);
    setDeleteError(false);
    try {
      if (await ask("Delete the stored audio and summary? Downloaded copies are not affected.", { title: "Delete recording", kind: "warning", okLabel: "Delete" })) {
        await onDelete(recording.id);
        onBack();
      }
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  };

  return <>
    <button ref={back} type="button" className={cn(actionClass, "-ml-2.5 mb-2.5 w-fit border-transparent text-sm")} onClick={onBack}><ChevronLeft size={14} aria-hidden="true" />All recordings</button>
    <PopoverTitle className="font-semibold">{recording.title}</PopoverTitle>
    <p className="mt-1 mb-3.5 text-xs text-muted-foreground">{recordingDate(recording)}</p>
    {recording.interrupted && <p className="mb-2 text-xs text-muted-foreground">This recording ended early.</p>}
    {recording.needsExport && <p className="mb-2 text-xs text-muted-foreground">The audio export failed. Choose Download audio to retry the export.</p>}
    <div className="mb-1.5 flex items-center justify-between gap-2 font-semibold">
      <span>Summary</span>
      <button type="button" className={cn(actionClass, "font-normal disabled:opacity-50")} aria-label="Copy summary" disabled={!recording.summary} onClick={() => void copySummary()}>Copy</button>
    </div>
    <div className="max-h-60 space-y-2 overflow-y-auto break-words leading-relaxed [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:whitespace-pre-wrap [&_ul]:list-disc [&_ul]:pl-5">
      {recording.summary ? <ReactMarkdown skipHtml allowedElements={["h2", "p", "ul", "ol", "li", "strong", "em"]} unwrapDisallowed>{recording.summary}</ReactMarkdown> : <p>No summary available.</p>}
    </div>
    <p role="status" className="text-xs text-muted-foreground not-empty:mt-1.5">{copyStatus}</p>
    <div className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={cn(actionClass, "disabled:opacity-50")} disabled={downloading || deleting} onClick={() => void downloadAudio()}><Download size={14} aria-hidden="true" />Download audio</button>
        <button type="button" className={cn(actionClass, "disabled:opacity-50")} disabled={downloading || deleting} onClick={() => void deleteRecording()}>Delete recording</button>
      </div>
      {downloadError && <p role="alert" className="mt-1.5 text-xs text-muted-foreground">Could not save the audio file.</p>}
      {deleteError && <p role="alert" className="mt-1.5 text-xs text-muted-foreground">Could not delete the recording.</p>}
    </div>
  </>;
}

export function AudioRecordings({ repositoryRoot }: { repositoryRoot?: string }) {
  const [state, setState] = useState<AudioRecordingState>({ phase: "idle" });
  const [history, setHistory] = useState<{ root: string; recordings: AudioRecording[] } | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rowToFocus = useRef<string | null>(null);
  const recordings = history && history.root === repositoryRoot ? history.recordings : [];
  const selected = recordings.find((recording) => recording.id === selectedId);
  const running = state.phase === "recording";
  const busy = state.phase === "starting" || state.phase === "processing";

  useEffect(() => {
    const subscription = listen("audio-recordings-changed", () => setRevision((value) => value + 1));
    void subscription.catch(() => {});
    return () => { void subscription.then((unlisten) => unlisten()).catch(() => {}); };
  }, []);

  useEffect(() => {
    if (!repositoryRoot) return;
    let active = true;
    void invoke<AudioRecording[]>("list_audio_recordings").then((recordings) => {
      if (active) { setHistory({ root: repositoryRoot, recordings }); setLoadError(undefined); }
    }).catch((reason) => { if (active) setLoadError(String(reason)); });
    return () => { active = false; };
  }, [repositoryRoot, revision]);

  const start = async () => {
    if (!repositoryRoot || busy || running) return;
    const model = fileStore.getItem(voiceModelKey) ?? "";
    if (!model) { setError("Select a transcription model in Settings → Voice."); return; }
    const selectedLanguage = fileStore.getItem(voiceLanguageKey) ?? "system";
    const code = (selectedLanguage === "system" ? navigator.language : selectedLanguage).split(/[-_]/)[0].toLowerCase();
    const language = /^[a-z]{2}$/.test(code) ? code : null;
    setError(undefined);
    setState({ phase: "starting" });
    try {
      const startedAt = await invoke<number>("start_audio_recording", { model, language });
      setState({ phase: "recording", startedAt });
    } catch (reason) {
      setError(String(reason));
      setState({ phase: "idle" });
    }
  };

  const stop = async () => {
    if (!running) return;
    setError(undefined);
    setState({ phase: "processing" });
    try {
      const interrupted = await invoke<boolean>("stop_audio_recording");
      if (interrupted) setError("The recording ended early. The captured audio was saved.");
    } catch (reason) {
      setError(String(reason));
    } finally {
      setState({ phase: "idle" });
      setRevision((value) => value + 1);
    }
  };

  return <>
    <Popover onOpenChange={(open) => { if (!open) { rowToFocus.current = null; setSelectedId(null); } }}>
      <PopoverTrigger className="top-button github-inbox-trigger pomodoro-trigger" title="Audio recordings" aria-label={running ? "Audio recordings: recording in progress" : "Audio recordings"}>
        <Mic size={15} aria-hidden="true" />
        {running && <RecordingTimer key={state.startedAt} startedAt={state.startedAt} />}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="block max-h-(--available-height) w-[360px] max-w-(--available-width) overflow-y-auto rounded-[14px] bg-card p-4 text-[13px] text-card-foreground shadow-lg ring-border">
        {selected ? <RecordingDetails key={selected.id} recording={selected} onDownload={(id) => invoke("download_audio_recording", { id })} onDelete={async (id) => {
          await invoke("delete_audio_recording", { id });
          setRevision((value) => value + 1);
        }} onBack={() => {
          rowToFocus.current = selected.id;
          setSelectedId(null);
        }} /> : <>
          <PopoverTitle className="text-sm font-semibold">Audio recordings</PopoverTitle>
          <PopoverDescription className="mt-1 mb-4 text-xs">Record microphone and system audio together. OpenRouter processes the audio and transcript to generate the summary.</PopoverDescription>
          {error && <p role="alert" className="mb-2 text-xs text-muted-foreground">{error}</p>}
          {!repositoryRoot && !running && <p className="mb-2 text-xs text-muted-foreground">Open a repository to record.</p>}
          <button type="button" disabled={busy || (!repositoryRoot && !running)} className={cn("flex h-[34px] w-full items-center justify-center gap-2 rounded-lg border font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-55", running ? "border-border bg-muted text-foreground" : "border-primary bg-primary text-primary-foreground")} onClick={() => void (running ? stop() : start())}>
            <span className={cn("size-2 bg-current", running ? "rounded-xs" : "rounded-full")} aria-hidden="true" />
            <span aria-live="polite">{controls[state.phase]}</span>
          </button>
          <div className="mt-4 border-t border-border pt-3.5">
            <p className="mb-1.5 text-[11px] font-semibold tracking-[.04em] text-muted-foreground uppercase">Recent recordings</p>
            {loadError ? <p role="alert" className="py-2 text-xs text-muted-foreground">{loadError}</p> : !recordings.length && <p className="py-2 text-xs text-muted-foreground">No recordings yet.</p>}
            {recordings.map((recording) => <button key={recording.id} type="button" ref={(row) => {
              if (row && rowToFocus.current === recording.id) {
                rowToFocus.current = null;
                row.focus();
              }
            }} className="flex w-full items-center gap-2.5 border-b border-border px-1 py-2.5 text-left last:border-b-0 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring" onClick={() => setSelectedId(recording.id)}>
              <span className="grid size-[30px] shrink-0 place-items-center rounded-lg bg-muted"><Music2 size={14} aria-hidden="true" /></span>
              <span className="min-w-0"><strong className="block truncate font-semibold">{recording.title}</strong><small className="mt-0.5 block text-xs text-muted-foreground">{recordingDate(recording)}</small></span>
              <ChevronRight className="ml-auto shrink-0 text-muted-foreground" size={14} aria-hidden="true" />
            </button>)}
          </div>
        </>}
      </PopoverContent>
    </Popover>
    <span className="ios-nav-divider shrink-0" aria-hidden="true" />
  </>;
}
