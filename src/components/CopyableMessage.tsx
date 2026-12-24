import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { disputeSupportCopy } from "../content/uiCopy";

type CopyableMessageProps = {
  message: string;
  title: string;
  description: string;
};

export function CopyableMessage({ message, title, description }: CopyableMessageProps) {
  const [draft, setDraft] = useState(message);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setDraft(message);
    setCopyStatus("idle");
  }, [message]);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [draft]);

  useEffect(() => {
    if (copyStatus !== "copied") return undefined;

    const timeoutId = window.setTimeout(() => {
      setCopyStatus("idle");
    }, 1800);

    return () => window.clearTimeout(timeoutId);
  }, [copyStatus]);

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(draft);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  }

  return (
    <section className="copyable-template" aria-labelledby="message-title">
      <div className="section-heading">
        <h3 id="message-title">{title}</h3>
        <p>{description}</p>
      </div>
      <label className="field">
        <span>{disputeSupportCopy.editableLabel}</span>
        <textarea
          ref={textareaRef}
          value={draft}
          rows={1}
          onChange={(event) => {
            setDraft(event.target.value);
            setCopyStatus("idle");
          }}
        />
      </label>
      <button
        className="secondary-button"
        type="button"
        aria-live="polite"
        onClick={copyMessage}
      >
        {copyStatus === "copied" ? disputeSupportCopy.copiedButton : disputeSupportCopy.copyButton}
      </button>
      {copyStatus === "failed" && (
        <p className="form-error" role="alert">
          {disputeSupportCopy.copyError}
        </p>
      )}
    </section>
  );
}
