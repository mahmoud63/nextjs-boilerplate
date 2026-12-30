"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Camera, FileUp, ScanLine } from "lucide-react";
import { Button } from "@/components/ui";
import { models, type GeminiOptions, type ReportFields, type Food } from "@/lib/nutrition/fields";
import { readFields } from "@/lib/nutrition/validate";

type Props = { options: GeminiOptions; onBusy: (active: boolean) => void } & (
  | { kind: "meal"; onMeal: (items: Food[], note: string) => void }
  | { kind: "report"; onReport: (fields: ReportFields) => void }
);
async function prepare(file: File) {
  if (file.size > 25000000) throw new Error("Choose an image under 25 MB.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Use a JPEG, PNG or WebP image that opens on this device.");
  });
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Couldn’t prepare the photo.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.94, 0.8, 0.65]) {
      const image = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (image && image.size <= 4 * 1024 * 1024) return image;
    }
    throw new Error("Crop the photo to reduce its size.");
  } finally {
    bitmap.close();
  }
}

export default function ScanPhoto(props: Props) {
  const report = props.kind === "report";
  const { options } = props;
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [override, setOverride] = useState("");
  const [busy, busyState] = useState(false);
  function setBusy(v: boolean) {
    busyState(v);
    props.onBusy(v);
  }
  const [attempted, setAttempted] = useState(false);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  async function choose(file: File) {
    setPhoto(null);
    setPreview("");
    setMessage("");
    setError("");
    setAttempted(false);
    setBusy(true);
    try {
      if (props.kind === "report" && file.name.toLowerCase().endsWith(".json")) {
        if (file.size > 150000) throw new Error("Choose a smaller JSON report.");
        const json = JSON.parse(await file.text());
        props.onReport(readFields(json.fields ?? json));
        setMessage("Imported on this device. Review the fields before saving.");
      } else {
        const image = await prepare(file);
        setPhoto(image);
        setPreview(URL.createObjectURL(image));
      }
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? "Invalid report file."
          : e instanceof Error
            ? e.message
            : "Couldn’t read file.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function scan() {
    if (!photo || busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    setAttempted(true);
    try {
      const response = await fetch("/api/nutrition/scan", {
        method: "POST",
        body: photo,
        headers: {
          "x-tracker-scan": "1",
          "x-scan-kind": props.kind,
          ...(override ? { "x-scan-model": override } : {}),
        },
      });
      const result = await response.json();
      const tried = result.attempted?.join(" → ") || "";
      if (!response.ok || !result.ok) {
        setError([result.error || "Scan failed.", tried].filter(Boolean).join(" · "));
        return;
      }
      if (props.kind === "meal") props.onMeal(result.items, result.note);
      else props.onReport(result.fields);
      setMessage("Filled by " + tried + ". Review the values below.");
    } catch {
      setError("The scan was interrupted. Retry with this photo or enter the values below.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="scan-tool">
      {preview && (
        <a
          href={preview}
          target="_blank"
          rel="noreferrer"
          aria-label="View full photo"
          className="scan-preview"
          style={{ backgroundImage: "url(" + preview + ")" }}
        />
      )}
      <label className="photo-select">
        {report ? <FileUp size={21} /> : <Camera size={21} />}
        {photo ? "Change photo" : report ? "Upload InBody report" : "Choose meal photo"}
        <input
          type="file"
          aria-label={report ? "Report file" : "Meal photo"}
          className="sr-only"
          accept={report ? "image/*,.json" : "image/*"}
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void choose(file);
          }}
        />
      </label>
      {report && (
        <p className="nut-copy">
          Choose a photo, screenshot or exported JSON. JSON imports stay local until saved.
        </p>
      )}
      {!options.configured ? (
        <p className="nut-copy">
          <Link href="/settings#gemini">Add a Google AI key</Link> for photo scanning or fill in the fields
          below.
        </p>
      ) : (
        photo && (
          <>
            <p className="nut-copy">
              Scanning sends this photo to Google Gemini. The app saves only reviewed entries.{" "}
              {report && (
                <>
                  Use a paid Gemini project for personal reports.{" "}
                  <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">
                    Data terms
                  </a>
                </>
              )}
            </p>
            <label className="nut-label">
              Scan model
              <select value={override} disabled={busy} onChange={(e) => setOverride(e.target.value)}>
                <option value="">
                  Auto · {options.primary}
                  {options.fallback ? " + fallback" : ""}
                </option>
                {[...new Set([options.primary, options.fallback, ...models])].filter(Boolean).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <Button type="button" loading={busy} icon={<ScanLine size={18} />} onClick={scan} fullWidth>
              {busy
                ? "Reading photo…"
                : attempted
                  ? "Retry scan"
                  : report
                    ? "Extract report"
                    : "Estimate calories"}
            </Button>
          </>
        )
      )}
      {error && <p role="alert">{error}</p>}
      {message && (
        <p role="status" className="nut-status">
          {message}
        </p>
      )}
    </div>
  );
}
