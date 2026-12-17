import { fixtures } from '../../lib/ml/experiment';
import { stratifiedFolds, type Validation } from '../../lib/ml/ranches';

const previewGroups = stratifiedFolds(fixtures.development).map((group) =>
  group.map((r) => r.id).sort(),
);
const reserved = fixtures.test.map((r) => r.id).sort();
type Predictions = Validation['folds'][number]['predictions'];

function RanchRow({
  ids,
  label,
  role,
  predictions = [],
}: {
  ids: string[];
  label: string;
  role: 'Train' | 'Check' | 'Reserved' | 'Test';
  predictions?: Predictions;
}) {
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
            <span
              key={id}
              data-ranch={id}
              data-outcome={outcome}
              title={[id, role, outcome].filter(Boolean).join(' · ')}
            >
              {id.slice(-2)}
              {outcome && <span className="sr-only"> {outcome}</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function RanchSplit({
  round,
  results,
}: {
  round: number;
  results: Validation | null;
}) {
  const selected = results?.folds[round];
  const groups =
    results?.folds.map((fold) => [...fold.validationIds].sort()) ??
    previewGroups;
  return (
    <figure className="ranch-split" aria-label="Ranch assignments by group">
      {groups.map((ids, i) => (
        <RanchRow
          key={i}
          ids={ids}
          label={'Group ' + (i + 1)}
          role={i === round ? 'Check' : 'Train'}
          predictions={i === round ? selected?.predictions : undefined}
        />
      ))}
      <RanchRow ids={reserved} label="Final 18" role="Reserved" />
      <figcaption>
        Each number identifies one fictional ranch.{' '}
        {selected
          ? 'Blue marks correct predictions. An underlined number marks a miss.'
          : 'The blue group sits out of training in round 1.'}
      </figcaption>
    </figure>
  );
}

export function FinalRanches({ predictions }: { predictions: Predictions }) {
  return (
    <figure className="ranch-split">
      <RanchRow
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
