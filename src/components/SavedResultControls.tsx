import { retainedInputsCopy, savedResultCopy } from "../content/uiCopy";

type SavedResultControlsProps = {
  inputsOnly?: boolean;
  onClear: () => void;
};

export function SavedResultControls({ inputsOnly, onClear }: SavedResultControlsProps) {
  const copy = inputsOnly ? retainedInputsCopy : savedResultCopy;
  return (
    <section className="saved-result-panel" aria-labelledby="saved-result-title">
      <div>
        <h2 id="saved-result-title">{copy.title}</h2>
        <p>{copy.body}</p>
        <p className="hint">{savedResultCopy.clearNote}</p>
      </div>
      <button type="button" className="text-button" onClick={onClear}>
        {copy.clearButton}
      </button>
    </section>
  );
}
