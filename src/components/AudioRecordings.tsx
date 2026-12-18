import { useEffect, useRef, useState } from "react";
import { createTimeout } from "../lib/timeout";
import { withOccurrenceKeys } from "../lib/listKeys";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ask } from "@tauri-apps/plugin-dialog";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Mic,
  MicOff,
  Music2,
  Volume2,
  VolumeX,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { cn } from "@/lib/utils";
import { meetingLanguage, meetingLanguageName } from "../meetingLanguage";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "./ui/popover";

type AudioRecording = {
  id: string;
  title: string;
  startedAt: number;
  durationMs: number;
  summary: string | null;
  language?: string | null;
  hasTranscript?: boolean;
  interrupted?: boolean;
  needsExport?: boolean;
};

type Segment = {
  startMs: number;
  endMs?: number;
  source: string;
  text: string;
  provisional?: boolean;
  muted?: boolean;
};
type Transcript = {
  segments: Segment[];
  warning?: string | null;
};

const sourceNames = { microphone: "Microphone", systemAudio: "System audio" } as const;
type AudioSource = keyof typeof sourceNames;
type AudioLevels = Record<AudioSource, number>;
const silentLevels: AudioLevels = { microphone: 0, systemAudio: 0 };

type AudioRecordingState =
  { phase: "idle" | "starting" | "processing" } | { phase: "recording"; startedAt: number };

const controls = {
  idle: "Start recording",
  starting: "Preparing local transcription…",
  recording: "Stop recording",
  processing: "Saving recording and generating summary…",
};

const actionClass =
  "inline-flex min-h-7 items-center gap-1.5 rounded-[7px] border border-border px-2.5 text-xs hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring";

function elapsedTime(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function segmentHeading(segment: Segment) {
  return `${elapsedTime(segment.startMs)}${segment.endMs === undefined ? "" : `–${elapsedTime(segment.endMs)}`} · ${segment.source}`;
}

function SourceControl({
  source,
  muted,
  pending,
  disabled,
  recording,
  level,
  onToggle,
}: {
  source: AudioSource;
  muted: boolean;
  pending: boolean;
  disabled: boolean;
  recording: boolean;
  level: number;
  onToggle: () => void;
}) {
  const label = sourceNames[source];
  const Icon = source === "microphone" ? (muted ? MicOff : Mic) : muted ? VolumeX : Volume2;
  const percent =
    recording && !muted ? Math.round(Math.sqrt(Math.max(0, Math.min(1, level))) * 100) : 0;
  return (
    <div className="min-w-0 space-y-1.5">
      <button
        type="button"
        className={cn(
          actionClass,
          "w-full justify-center disabled:opacity-55",
          muted && "bg-muted",
        )}
        aria-label={`Mute ${label.toLowerCase()}`}
        aria-pressed={muted}
        disabled={disabled}
        onClick={onToggle}
      >
        <Icon size={14} aria-hidden="true" />
        {label}
      </button>
      <meter
        aria-label={`${label} level`}
        min={0}
        max={100}
        value={percent}
        className="audio-source-meter"
      />
      <p aria-live="polite" className="text-[11px] text-muted-foreground">
        {pending
          ? muted
            ? "Unmuting…"
            : "Muting…"
          : muted
            ? "Muted · not recorded"
            : recording
              ? "Recording enabled"
              : "Enabled"}
      </p>
    </div>
  );
}

function recordingDate(recording: AudioRecording) {
  const date = new Date(recording.startedAt).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return recording.needsExport ? date : `${date} · ${elapsedTime(recording.durationMs)}`;
}

function meetingTitle(recording: AudioRecording) {
  if (recording.title && recording.title !== "Audio recording" && recording.title !== "Meeting")
    return recording.title;
  return `Meeting · ${new Date(recording.startedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
}

function RecordingTimer({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <span className="recording-toolbar-time" aria-hidden="true">
      {elapsedTime(now - startedAt)}
    </span>
  );
}

function TranscriptView({
  transcript,
  empty,
  live = false,
}: {
  transcript: Transcript | undefined;
  empty: string;
  live?: boolean;
}) {
  const segments = withOccurrenceKeys(transcript?.segments ?? [], (segment) =>
    JSON.stringify([segment.startMs, segment.source, Boolean(segment.muted)]),
  );
  if (live) segments.reverse();
  return (
    <>
      {transcript?.warning && (
        <p role="alert" className="mb-1.5 text-xs text-muted-foreground">
          {transcript.warning}
        </p>
      )}
      {segments?.length ? (
        <ol
          className="max-h-60 space-y-2 overflow-y-auto break-words leading-relaxed"
          aria-label="Transcript segments"
        >
          {segments.map(({ item: segment, key }) => (
            <li key={key}>
              <p className="text-xs text-muted-foreground">
                {segmentHeading(segment)}
                {segment.provisional ? " · Draft" : ""}
              </p>
              <p className="whitespace-pre-wrap">{segment.text}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xs text-muted-foreground">{empty}</p>
      )}
    </>
  );
}

function RecordingDetails({
  recording,
  onBack,
  onDownload,
  onDelete,
  onRegenerate,
}: {
  recording: AudioRecording;
  onBack: () => void;
  onDownload: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRegenerate: (id: string) => Promise<void>;
}) {
  const back = useRef<HTMLButtonElement>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const [transcript, setTranscript] = useState<Transcript>();
  const [transcriptError, setTranscriptError] = useState<string>();
  const [summarizing, setSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState<string>();
  useEffect(() => {
    back.current?.focus();
  }, []);
  useEffect(() => {
    if (!recording.hasTranscript) return;
    let active = true;
    void invoke<Transcript>("get_audio_transcript", { id: recording.id })
      .then((result) => {
        if (active) setTranscript(result);
      })
      .catch((reason) => {
        if (active) setTranscriptError(String(reason));
      });
    return () => {
      active = false;
    };
  }, [recording.id, recording.hasTranscript]);

  const regenerate = async () => {
    setSummarizing(true);
    setSummaryError(undefined);
    setCopyStatus("");
    try {
      await onRegenerate(recording.id);
    } catch (reason) {
      setSummaryError(String(reason));
    } finally {
      setSummarizing(false);
    }
  };

  const copyTranscript = async () => {
    if (!transcript?.segments.length) return;
    try {
      await navigator.clipboard.writeText(
        transcript.segments
          .map((segment) => `${segmentHeading(segment)}\n${segment.text}`)
          .join("\n\n"),
      );
      setCopyStatus("Transcript copied.");
    } catch {
      setCopyStatus("Could not copy the transcript.");
    }
  };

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
      if (
        await ask(
          "Delete the stored audio, transcript, and summary? Downloaded copies are not affected.",
          { title: "Delete recording", kind: "warning", okLabel: "Delete" },
        )
      ) {
        await onDelete(recording.id);
        onBack();
      }
    } catch {
      setDeleteError(true);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <button
        ref={back}
        type="button"
        className={cn(actionClass, "-ml-2.5 mb-2.5 w-fit border-transparent text-sm")}
        onClick={onBack}
      >
        <ChevronLeft size={14} aria-hidden="true" />
        All recordings
      </button>
      <PopoverTitle className="font-semibold">{meetingTitle(recording)}</PopoverTitle>
      <p className="mt-1 mb-3.5 text-xs text-muted-foreground">{recordingDate(recording)}</p>
      {recording.interrupted && (
        <p className="mb-2 text-xs text-muted-foreground">This recording ended early.</p>
      )}
      {recording.needsExport && (
        <p className="mb-2 text-xs text-muted-foreground">
          The audio export failed. Choose Download audio to retry the export.
        </p>
      )}
      <div className="mb-1.5 flex items-center justify-between gap-2 font-semibold">
        <span>Summary</span>
        <button
          type="button"
          className={cn(actionClass, "font-normal disabled:opacity-50")}
          aria-label="Copy summary"
          disabled={!recording.summary}
          onClick={() => void copySummary()}
        >
          Copy
        </button>
      </div>
      <div
        role="region"
        aria-label="Saved summary"
        className="max-h-60 space-y-2 overflow-y-auto break-words leading-relaxed [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:whitespace-pre-wrap [&_ul]:list-disc [&_ul]:pl-5"
      >
        {recording.summary ? (
          <ReactMarkdown
            skipHtml
            allowedElements={["h2", "p", "ul", "ol", "li", "strong", "em"]}
            unwrapDisallowed
          >
            {recording.summary}
          </ReactMarkdown>
        ) : (
          <p>No summary available.</p>
        )}
      </div>
      {transcript?.segments.some((segment) => !segment.muted) && (
        <button
          type="button"
          className={cn(actionClass, "mt-2 disabled:opacity-50")}
          disabled={summarizing || deleting}
          onClick={() => void regenerate()}
        >
          {summarizing
            ? "Generating summary…"
            : recording.summary
              ? "Regenerate summary"
              : "Generate summary"}
        </button>
      )}
      {summaryError && (
        <p role="alert" className="mt-1.5 text-xs text-muted-foreground">
          {summaryError}
        </p>
      )}
      <div className="mt-4 border-t border-border pt-3">
        <div className="mb-1.5 flex items-center justify-between gap-2 font-semibold">
          <span>
            Transcript{recording.language ? ` · ${meetingLanguageName(recording.language)}` : ""}
          </span>
          {!!transcript?.segments.length && (
            <button
              type="button"
              className={cn(actionClass, "font-normal")}
              aria-label="Copy transcript"
              onClick={() => void copyTranscript()}
            >
              Copy
            </button>
          )}
        </div>
        {transcriptError ? (
          <p role="alert" className="text-xs text-muted-foreground">
            {transcriptError}
          </p>
        ) : (
          <TranscriptView
            transcript={transcript}
            empty={
              !recording.hasTranscript
                ? "No transcript was saved for this recording."
                : transcript
                  ? "No speech was found."
                  : "Loading transcript…"
            }
          />
        )}
      </div>
      <p role="status" className="text-xs text-muted-foreground not-empty:mt-1.5">
        {copyStatus}
      </p>
      <div className="mt-4 border-t border-border pt-3">
        <div className="flex flex-wrap justify-between gap-2">
          <button
            type="button"
            className={cn(actionClass, "disabled:opacity-50")}
            disabled={downloading || deleting}
            onClick={() => void downloadAudio()}
          >
            <Download size={14} aria-hidden="true" />
            Download audio
          </button>
          <button
            type="button"
            className={cn(actionClass, "disabled:opacity-50")}
            disabled={downloading || deleting}
            onClick={() => void deleteRecording()}
          >
            Delete recording
          </button>
        </div>
        {downloadError && (
          <p role="alert" className="mt-1.5 text-xs text-muted-foreground">
            Could not save the audio file.
          </p>
        )}
        {deleteError && (
          <p role="alert" className="mt-1.5 text-xs text-muted-foreground">
            Could not delete the recording.
          </p>
        )}
      </div>
    </>
  );
}

export function AudioRecordings({
  repositoryRoot,
  onOpenSettings,
}: {
  repositoryRoot?: string;
  onOpenSettings: () => void;
}) {
  const [state, setState] = useState<AudioRecordingState>({ phase: "idle" });
  const [history, setHistory] = useState<{ root: string; recordings: AudioRecording[] } | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string>();
  const [error, setError] = useState<string>();
  const [open, setOpen] = useState(false);
  const [languages, setLanguages] = useState<string[]>();
  const [languageError, setLanguageError] = useState<string>();
  const [live, setLive] = useState<Transcript>();
  const [muted, setMuted] = useState({ microphone: false, systemAudio: false });
  const [levels, setLevels] = useState<AudioLevels>(silentLevels);
  const [mutePending, setMutePending] = useState<AudioSource>();
  const [revision, setRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const rowToFocus = useRef<string | null>(null);
  const recordings = history && history.root === repositoryRoot ? history.recordings : [];
  const selected = recordings.find((recording) => recording.id === selectedId);
  const running = state.phase === "recording";
  const busy = state.phase === "starting" || state.phase === "processing";
  const selectedLanguage = meetingLanguage(languages ?? []);
  const bothMuted = muted.microphone && muted.systemAudio;

  useEffect(() => {
    if (!open || languages) return;
    let active = true;
    void invoke<string[]>("audio_recording_languages")
      .then((locales) => {
        if (active) {
          setLanguages(locales);
          setLanguageError(
            locales.length
              ? undefined
              : "Apple Speech returned no available transcription languages.",
          );
        }
      })
      .catch((reason) => {
        if (active) setLanguageError(String(reason));
      });
    return () => {
      active = false;
    };
  }, [open, languages]);

  useEffect(() => {
    if (!open || !running || selectedId) return;
    let active = true;
    const timer = createTimeout();
    const refresh = async () => {
      try {
        const result = await invoke<Transcript>("live_audio_transcript");
        if (active) setLive(result);
      } catch {
        if (!active) return;
      }
      if (active) timer.schedule(() => void refresh(), 1000);
    };
    void refresh();
    return () => {
      active = false;
      timer.cancel();
    };
  }, [open, running, selectedId]);

  useEffect(() => {
    if (!open || !running || selectedId) return;
    let active = true;
    const timer = createTimeout();
    const refresh = async () => {
      try {
        const result = await invoke<AudioLevels>("audio_recording_levels");
        if (active) setLevels(result);
      } catch {
        if (active) setLevels(silentLevels);
      }
      if (active) timer.schedule(() => void refresh(), 120);
    };
    void refresh();
    return () => {
      active = false;
      timer.cancel();
    };
  }, [open, running, selectedId]);

  useEffect(() => {
    const subscription = listen("audio-recordings-changed", () =>
      setRevision((value) => value + 1),
    );
    void subscription.catch(() => {});
    return () => {
      void subscription.then((unlisten) => unlisten()).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!repositoryRoot) return;
    let active = true;
    void invoke<AudioRecording[]>("list_audio_recordings")
      .then((recordings) => {
        if (active) {
          setHistory({ root: repositoryRoot, recordings });
          setLoadError(undefined);
        }
      })
      .catch((reason) => {
        if (active) setLoadError(String(reason));
      });
    return () => {
      active = false;
    };
  }, [repositoryRoot, revision]);

  const start = async () => {
    const language = meetingLanguage(languages ?? []);
    if (!repositoryRoot || busy || running || bothMuted || !language) return;
    setError(undefined);
    setLive(undefined);
    setLevels(silentLevels);
    setState({ phase: "starting" });
    try {
      const startedAt = await invoke<number>("start_audio_recording", {
        language,
        microphoneMuted: muted.microphone,
        systemAudioMuted: muted.systemAudio,
      });
      setState({ phase: "recording", startedAt });
    } catch (reason) {
      setError(String(reason));
      setState({ phase: "idle" });
    }
  };

  const toggleSource = async (source: AudioSource) => {
    if (busy || mutePending) return;
    const next = !muted[source];
    setError(undefined);
    if (running) {
      setMutePending(source);
      try {
        await invoke("set_audio_recording_muted", { source, muted: next });
      } catch (reason) {
        setError(
          `Could not ${next ? "mute" : "unmute"} ${sourceNames[source].toLowerCase()}: ${String(reason)}`,
        );
        return;
      } finally {
        setMutePending(undefined);
      }
    }
    setMuted((current) => ({ ...current, [source]: next }));
    setLevels((current) => ({ ...current, [source]: 0 }));
  };

  const stop = async () => {
    if (!running || mutePending) return;
    setError(undefined);
    setState({ phase: "processing" });
    try {
      const interrupted = await invoke<boolean>("stop_audio_recording");
      if (interrupted)
        setError(
          "Capture was interrupted or one audio source was missing. The available audio was saved.",
        );
    } catch (reason) {
      setError(String(reason));
    } finally {
      setState({ phase: "idle" });
      setRevision((value) => value + 1);
    }
  };

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            rowToFocus.current = null;
            setSelectedId(null);
          }
        }}
      >
        <PopoverTrigger
          className="top-button github-inbox-trigger"
          title="Meeting Notes"
          aria-label={running ? "Meeting Notes: recording in progress" : "Meeting Notes"}
        >
          <Mic size={15} aria-hidden="true" />
          {running && <RecordingTimer key={state.startedAt} startedAt={state.startedAt} />}
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={8}
          className="block max-h-(--available-height) w-[360px] max-w-(--available-width) overflow-y-auto rounded-[14px] bg-card p-4 text-[13px] text-card-foreground shadow-lg ring-border"
        >
          {selected ? (
            <RecordingDetails
              key={selected.id}
              recording={selected}
              onDownload={(id) => invoke("download_audio_recording", { id })}
              onRegenerate={async (id) => {
                await invoke("regenerate_audio_summary", { id });
                setRevision((value) => value + 1);
              }}
              onDelete={async (id) => {
                await invoke("delete_audio_recording", { id });
                setRevision((value) => value + 1);
              }}
              onBack={() => {
                rowToFocus.current = selected.id;
                setSelectedId(null);
              }}
            />
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <PopoverTitle className="text-sm font-semibold">Meeting Notes</PopoverTitle>
                <button
                  type="button"
                  className={actionClass}
                  aria-label="Meeting Notes settings"
                  onClick={() => {
                    setOpen(false);
                    onOpenSettings();
                  }}
                >
                  Settings
                </button>
              </div>
              <PopoverDescription className="mt-1 mb-4 text-xs">
                Transcribe microphone and system audio on this Mac. If you choose a summary model,
                only the transcript is sent to its provider.
              </PopoverDescription>
              {languageError && (
                <p role="alert" className="mb-2 text-xs text-muted-foreground">
                  {languageError}
                </p>
              )}
              {error && (
                <p role="alert" className="mb-2 text-xs text-muted-foreground">
                  {error}
                </p>
              )}
              {!repositoryRoot && !running && (
                <p className="mb-2 text-xs text-muted-foreground">Open a repository to record.</p>
              )}
              <div className="mb-3 grid grid-cols-2 gap-2">
                {(["microphone", "systemAudio"] as const).map((source) => (
                  <SourceControl
                    key={source}
                    source={source}
                    muted={muted[source]}
                    pending={mutePending === source}
                    disabled={busy || mutePending !== undefined}
                    recording={running}
                    level={levels[source]}
                    onToggle={() => void toggleSource(source)}
                  />
                ))}
              </div>
              {muted.systemAudio && !muted.microphone && (
                <p className="mb-2 text-xs text-muted-foreground">
                  Use headphones. The microphone can still pick up other voices in the room.
                </p>
              )}
              {!running && bothMuted && (
                <p className="mb-2 text-xs text-muted-foreground">
                  Enable at least one source to start recording.
                </p>
              )}
              <button
                type="button"
                disabled={
                  busy ||
                  mutePending !== undefined ||
                  (!running && (!repositoryRoot || !selectedLanguage || bothMuted))
                }
                className={cn(
                  "flex min-h-[34px] w-full items-center justify-center gap-2 rounded-lg border font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-55",
                  running
                    ? "border-border bg-muted text-foreground"
                    : "border-primary bg-primary text-primary-foreground",
                )}
                onClick={() => void (running ? stop() : start())}
              >
                <span
                  className={cn("size-2 bg-current", running ? "rounded-xs" : "rounded-full")}
                  aria-hidden="true"
                />
                <span aria-live="polite">{controls[state.phase]}</span>
              </button>
              {running && (
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-1.5 font-semibold">Live transcript</p>
                  <TranscriptView transcript={live} empty="Waiting for speech…" live />
                </div>
              )}
              <div className="mt-4 border-t border-border pt-3.5">
                <p className="mb-1.5 text-[11px] font-semibold tracking-[.04em] text-muted-foreground uppercase">
                  Recent meetings
                </p>
                {loadError ? (
                  <p role="alert" className="py-2 text-xs text-muted-foreground">
                    {loadError}
                  </p>
                ) : (
                  !recordings.length && (
                    <p className="py-2 text-xs text-muted-foreground">No recordings yet.</p>
                  )
                )}
                {recordings.map((recording) => (
                  <button
                    key={recording.id}
                    type="button"
                    ref={(row) => {
                      if (row && rowToFocus.current === recording.id) {
                        rowToFocus.current = null;
                        row.focus();
                      }
                    }}
                    className="flex w-full items-center gap-2.5 border-b border-border px-1 py-2.5 text-left last:border-b-0 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                    onClick={() => setSelectedId(recording.id)}
                  >
                    <span className="grid size-[30px] shrink-0 place-items-center rounded-lg bg-muted">
                      <Music2 size={14} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <strong className="block truncate font-semibold">
                        {meetingTitle(recording)}
                      </strong>
                      <small className="mt-0.5 block text-xs text-muted-foreground">
                        {recordingDate(recording)}
                      </small>
                    </span>
                    <ChevronRight
                      className="ml-auto shrink-0 text-muted-foreground"
                      size={14}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}
