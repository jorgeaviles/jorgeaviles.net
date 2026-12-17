import { fixtures } from '../../lib/ml/experiment';
import { stratifiedFolds, type Validation } from '../../lib/ml/ranches';

const previewGroups = stratifiedFolds(fixtures.development).map((group) =>
  group.map((r) => r.id).sort(),
);
const reserved = fixtures.test.map((r) => r.id).sort();
type Predictions = Validation['folds'][number]['predictions'];

type Inspect = { onInspect: (id: string) => void };
function RanchRow({
  onInspect,
  ids,
  label,
  role,
  predictions = [],
}: {
  ids: string[];
  label: string;
  role: 'Train' | 'Check' | 'Reserved' | 'Test';
  predictions?: Predictions;
} & Inspect) {
  const missed = new Set(
    predictions
      .filter((p) => Number(p.probability >= 0.5) !== p.actual)
      .map((p) => p.id),
  );
  return (
    <div className="ranch-row" data-role={role}>
      <div className="group-label">
        <b>{label}</b>
        <span>{role}</span>
      </div>
      <div className="ranch-ids">
        {ids.map((id) => {
          const outcome = predictions.length
            ? missed.has(id)
              ? 'Incorrect'
              : 'Correct'
            : undefined;
          return (
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={['Ranch ' + id.slice(-2), role, outcome]
                .filter(Boolean)
                .join(', ')}
              onClick={() => onInspect(id)}
              key={id}
              data-ranch={id}
              data-outcome={outcome}
              title={[id, role, outcome].filter(Boolean).join(' · ')}
            >
              {id.slice(-2)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function RanchSplit({
  onInspect,
  round,
  results,
}: {
  round: number;
  results: Validation | null;
} & Inspect) {
  const selected = results?.folds[round];
  const groups =
    results?.folds.map((fold) => [...fold.validationIds].sort()) ??
    previewGroups;
  return (
    <figure className="ranch-split" aria-label="Ranch assignments by group">
      {groups.map((ids, i) => (
        <RanchRow
          onInspect={onInspect}
          key={i}
          ids={ids}
          label={'Group ' + (i + 1)}
          role={i === round ? 'Check' : 'Train'}
          predictions={i === round ? selected?.predictions : undefined}
        />
      ))}
      <RanchRow
        onInspect={onInspect}
        ids={reserved}
        label="Final 18"
        role="Reserved"
      />
      <figcaption>
        Select a ranch number to inspect its inputs and prediction.{' '}
        {selected
          ? 'Blue marks correct predictions. An underlined number marks a miss.'
          : 'The blue group sits out of training in round 1.'}
      </figcaption>
    </figure>
  );
}

export function FinalRanches({
  predictions,
  onInspect,
}: { predictions: Predictions } & Inspect) {
  return (
    <figure className="ranch-split">
      <RanchRow
        onInspect={onInspect}
        ids={reserved}
        label="Final 18"
        role="Test"
        predictions={predictions}
      />
      <figcaption>
        All 72 development ranches trained this model. Underlined numbers show
        missed predictions on the separate test set.
      </figcaption>
    </figure>
  );
}
