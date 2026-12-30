"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { Button, Card, Field } from "@/components/ui";
import { configureGemini, removeGemini } from "../nutrition/actions";
import { defaultOptions, models, type GeminiOptions } from "@/lib/nutrition/fields";

export default function GeminiSettings({ initial }: { initial: GeminiOptions }) {
  const [options, setOptions] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(form: HTMLFormElement, remove = false) {
    if (remove && !window.confirm("Remove your saved Gemini key and model choices?")) return;
    setBusy(true);
    setMessage("");
    try {
      const result = remove
        ? await removeGemini()
        : await configureGemini(Object.fromEntries(new FormData(form)));
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      const next = typeof result.data === "boolean" ? defaultOptions : result.data;
      setOptions(next);
      form.reset();
      setMessage(
        remove ? "Key removed." : "Preferences saved. Your key will be checked on the next Gemini request.",
      );
    } catch {
      setMessage("Couldn’t save your preferences. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="nutrition gemini-settings">
      <section id="gemini">
        <div className="nut-row">
          <h2 className="subhead">Google Gemini</h2>
          <span className="nut-action">
            <KeyRound size={15} />
            {options.configured ? "Key saved" : "No key"}
          </span>
        </div>
        <p className="nut-copy">
          Use your own{" "}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            Google AI key
          </a>{" "}
          for training reports, meal photos and InBody scans. The key is encrypted on the server. You can
          still enter everything manually.
        </p>
        <form
          key={JSON.stringify(options)}
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
          className="nut-stack"
        >
          <Field
            label="Google AI API key"
            type="password"
            name="key"
            autoComplete="new-password"
            required={!options.configured}
            maxLength={512}
            placeholder={options.configured ? "Leave blank to keep saved key" : "Paste your API key"}
          />
          <datalist id="gemini-models">
            {models.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <div className="nut-fields">
            <Field
              label="Primary model"
              required
              name="primary"
              list="gemini-models"
              defaultValue={options.primary}
              autoComplete="off"
            />
            <Field
              label="Fallback model"
              name="fallback"
              list="gemini-models"
              defaultValue={options.fallback}
              autoComplete="off"
              placeholder="Off"
            />
          </div>
          <p className="nut-copy">
            Pick a model or type its Gemini ID. A failed request can retry once with the fallback. Clear it to
            turn that off. Each attempt may incur charges.
          </p>
          <div className="nut-row">
            <Button type="submit" loading={busy}>
              Save Gemini settings
            </Button>
            {options.configured && (
              <button
                className="nut-danger"
                disabled={busy}
                type="button"
                onClick={(e) => void submit(e.currentTarget.form!, true)}
              >
                Remove key
              </button>
            )}
          </div>
          {message && <p role="status">{message}</p>}
          <Link className="nut-action" href="/history/report">
            Open training report →
          </Link>
          <Link className="nut-action" href="/nutrition">
            Open Nutrition →
          </Link>
        </form>
      </section>
    </Card>
  );
}
