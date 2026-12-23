import { useRef, useState } from "react";

interface LabResult {
  totalBytes: number;
  chunkCount: number;
  chunkBytes: number;
  elapsedMs: number;
  throughputMbps: number;
  keyExtractable: boolean;
  tamperRejected: boolean;
  sampleDigestHex: string;
}

const WORKER_SOURCE = `
self.onmessage = async (event) => {
  const { buffer, chunkSize } = event.data;
  const started = performance.now();
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
  const bytes = new Uint8Array(buffer);
  const totalChunks = Math.max(1, Math.ceil(bytes.length / chunkSize));
  let firstCipher = null;
  let firstIv = null;
  const hashCtxChunks = [];

  for (let i = 0; i < totalChunks; i += 1) {
    const start = i * chunkSize;
    const end = Math.min(bytes.length, start + chunkSize);
    const slice = bytes.subarray(start, end);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const aad = new TextEncoder().encode("chunk:" + i + "/" + totalChunks);
    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: aad },
      key,
      slice
    );
    if (i === 0) {
      firstCipher = encrypted.slice(0);
      firstIv = iv;
    }
    hashCtxChunks.push(encrypted.byteLength);
    if (i % 1 === 0) {
      self.postMessage({ type: "progress", done: i + 1, total: totalChunks });
    }
  }

  let tamperRejected = false;
  if (firstCipher && firstIv) {
    try {
      const wrongAad = new TextEncoder().encode("chunk:999/" + totalChunks);
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: firstIv, additionalData: wrongAad },
        key,
        firstCipher
      );
    } catch {
      tamperRejected = true;
    }
  }

  const digestBuf = await crypto.subtle.digest(
    "SHA-256",
    new Uint8Array(firstCipher || new ArrayBuffer(0))
  );
  const sampleDigestHex = Array.from(new Uint8Array(digestBuf))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const elapsedMs = Math.max(1, Math.round(performance.now() - started));
  const mb = bytes.length / (1024 * 1024);
  const throughputMbps = Number((mb / (elapsedMs / 1000)).toFixed(1));

  self.postMessage({
    type: "done",
    result: {
      totalBytes: bytes.length,
      chunkCount: totalChunks,
      chunkBytes: chunkSize,
      elapsedMs,
      throughputMbps,
      keyExtractable: key.extractable,
      tamperRejected,
      sampleDigestHex,
    },
  });
};
`;

const CHUNK_SIZE_BYTES = 1024 * 1024;
const SYNTHETIC_SIZE_BYTES = 5 * 1024 * 1024;

export function WebCryptoChunkLab() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<LabResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const workerRef = useRef<Worker | null>(null);

  function stopWorker() {
    workerRef.current?.terminate();
    workerRef.current = null;
  }

  async function runWithBuffer(buffer: ArrayBuffer) {
    setError(null);
    setResult(null);
    setRunning(true);
    setProgress({ done: 0, total: Math.max(1, Math.ceil(buffer.byteLength / CHUNK_SIZE_BYTES)) });

    if (
      typeof Worker === "undefined" ||
      typeof Blob === "undefined" ||
      typeof URL.createObjectURL !== "function"
    ) {
      setError("Dedicated Web Worker / WebCrypto unavailable in this browser environment.");
      setRunning(false);
      return;
    }

    stopWorker();
    const blob = new Blob([WORKER_SOURCE], { type: "text/javascript" });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<{ type: string; done?: number; total?: number; result?: LabResult }>) => {
      if (event.data.type === "progress" && event.data.done !== undefined && event.data.total !== undefined) {
        setProgress({ done: event.data.done, total: event.data.total });
      } else if (event.data.type === "done" && event.data.result) {
        setResult(event.data.result);
        setRunning(false);
        stopWorker();
        URL.revokeObjectURL(workerUrl);
      }
    };

    worker.onerror = () => {
      setError("Web Worker encryption failed. Try again in a modern browser.");
      setRunning(false);
      stopWorker();
      URL.revokeObjectURL(workerUrl);
    };

    worker.postMessage({ buffer, chunkSize: CHUNK_SIZE_BYTES }, [buffer]);
  }

  function handleSyntheticRun() {
    const bytes = new Uint8Array(SYNTHETIC_SIZE_BYTES);
    // Deterministic fill (avoids getRandomValues 64KB quota limit)
    for (let i = 0; i < bytes.length; i += 4096) {
      bytes[i] = (i >> 12) & 0xff;
      bytes[i + 1] = 0x4d;
    }
    void runWithBuffer(bytes.buffer);
  }

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setError("Demo cap is 25 MB to keep browser tabs responsive.");
      return;
    }
    const buffer = await file.arrayBuffer();
    void runWithBuffer(buffer);
  }

  return (
    <section
      aria-label="Client-side WebCrypto Worker lab"
      className="rounded-xl border border-emerald-500/35 bg-[#06080a] p-3 font-mono text-[10.5px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
            Live Browser Proof · AES-256-GCM Worker Lab
          </p>
          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
            100% client-side in a Dedicated Web Worker using Transferable ArrayBuffers. Zero upload.
          </p>
        </div>
        <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] text-emerald-300">
          extractable: false
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={running}
          onClick={handleSyntheticRun}
          className="cursor-pointer rounded-md bg-emerald-600 px-3 py-2 text-[10.5px] font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
        >
          {running ? "Encrypting in Worker…" : "Encrypt 5 MB Synthetic Blob"}
        </button>

        <label className="inline-flex cursor-pointer items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2 text-[10.5px] text-[var(--text-secondary)] hover:border-white/25">
          <span>Or Drop Local File (≤25 MB)</span>
          <input
            type="file"
            className="sr-only"
            disabled={running}
            onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
          />
        </label>
      </div>

      {progress ? (
        <div className="mt-2.5">
          <div className="flex justify-between text-[9.5px] text-[var(--text-muted)] tabular-nums">
            <span>
              Chunk {progress.done} / {progress.total} (1 MB AES-GCM + AAD)
            </span>
            <span>{Math.round((progress.done / progress.total) * 100)}%</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-emerald-500 transition-all duration-150"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-2 text-[10px] text-rose-400">
          {error}
        </p>
      ) : null}

      {result ? (
        <div
          aria-live="polite"
          className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-card)] p-2.5 text-[10px] tabular-nums sm:grid-cols-3"
        >
          <div>
            <span className="block text-[9px] text-[var(--text-muted)]">Throughput</span>
            <span className="font-semibold text-emerald-400">{result.throughputMbps} MB/s</span>
          </div>
          <div>
            <span className="block text-[9px] text-[var(--text-muted)]">Total Time</span>
            <span className="font-semibold text-[var(--text-primary)]">{result.elapsedMs} ms</span>
          </div>
          <div>
            <span className="block text-[9px] text-[var(--text-muted)]">Chunks</span>
            <span>{result.chunkCount} × 1 MB</span>
          </div>
          <div>
            <span className="block text-[9px] text-[var(--text-muted)]">Key Export</span>
            <span className="text-emerald-300">
              {result.keyExtractable ? "EXTRACTABLE" : "BLOCKED (false)"}
            </span>
          </div>
          <div>
            <span className="block text-[9px] text-[var(--text-muted)]">AAD Tamper Check</span>
            <span className={result.tamperRejected ? "text-emerald-400" : "text-rose-400"}>
              {result.tamperRejected ? "REJECTED ✓" : "FAILED"}
            </span>
          </div>
          <div>
            <span className="block text-[9px] text-[var(--text-muted)]">Chunk-0 SHA-256</span>
            <span className="text-[var(--text-secondary)]">{result.sampleDigestHex}…</span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
