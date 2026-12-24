import { retainedInputsCopy, savedResultCopy } from "../content/uiCopy";

type SavedResultControlsProps = {
  inputsOnly?: boolean;
  listings?: boolean;
  records?: boolean;
  onSavePmiChange?: (kind: "listings" | "records", save: boolean) => void;
  storageFailed?: boolean;
  onClear: () => void;
};

export function SavedResultControls({
  inputsOnly, onClear, listings, records, onSavePmiChange, storageFailed
}: SavedResultControlsProps) {
  const copy = inputsOnly ? retainedInputsCopy : savedResultCopy;
  return (
    <section className="saved-result-panel" aria-labelledby="saved-result-title">
      <div>
        <h2 id="saved-result-title">{copy.title}</h2>
        {storageFailed ? (
          <p role="alert">Could not update browser storage. Check your saved data on this device.</p>
        ) : (
          <p>{copy.body}</p>
        )}
        {onSavePmiChange && (["listings", "records"] as const).map((kind) => {
          const checked = kind === "listings" ? listings : records;
          if (checked === undefined) return null;
          return (
            <label key={kind} className="checkbox-row">
              <input
                type="checkbox"
                checked={checked}
                onChange={(event) => onSavePmiChange(kind, event.target.checked)}
              />
              Save PMI {kind === "listings" ? "listings" : "rented records"} with this check.
              My licence allows local storage.
            </label>
          );
        })}
        <p className="hint">{savedResultCopy.clearNote}</p>
      </div>
      <button type="button" className="text-button" onClick={onClear}>
        {copy.clearButton}
      </button>
    </section>
  );
}
