import { useEffect, useRef } from 'react';
import { fixtures, type LabState } from '../../lib/ml/experiment';
import {
  predictProfitability,
  type Fit,
  type Ranch,
} from '../../lib/ml/ranches';
import { dollars, pct } from '../../lib/ml/presentation';

function Explanation({
  ranch,
  fit,
  probability,
}: {
  ranch: Ranch;
  fit: Fit;
  probability: number;
}) {
  const [sales, cost] = fit.scaler.mean;
  const positive = probability >= 0.5;
  const correct = positive === Boolean(ranch.profitable);
  const scenarios = [
    { label: 'Actual inputs', value: probability },
    {
      label: 'Average sales (' + Math.round(sales) + ' cattle)',
      value: predictProfitability(fit, sales, ranch.feed),
    },
    {
      label: 'Average feed cost (' + dollars(cost) + ')',
      value: predictProfitability(fit, ranch.cattle, cost),
    },
  ];
  return (
    <>
      <h4>
        {correct
          ? 'Correct prediction'
          : positive
            ? 'Missed a loss'
            : 'Missed a profit'}
      </h4>
      <p>
        The model estimated a{' '}
        <strong data-testid="ranch-probability">{pct(probability)}</strong>{' '}
        chance of profit. That’s {positive ? 'at or above' : 'below'} the 50%
        cutoff, so it predicted <b>{positive ? 'a profit' : 'no profit'}</b>.
        The ranch{' '}
        {ranch.profit > 0
          ? 'earned ' + dollars(ranch.profit)
          : ranch.profit < 0
            ? 'lost ' + dollars(-ranch.profit)
            : 'broke even'}
        .
      </p>
      <h4>What influenced the estimate?</h4>
      <p>
        Replace one input with its training average and keep the other fixed.
        The dashed mark shows the 50% cutoff.
      </p>
      {scenarios.map(({ label, value }) => (
        <div className="ranch-comparison" key={label}>
          <span>{label}</span>
          <b>{pct(value)}</b>
          <svg
            viewBox="0 0 100 4"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <rect width="100" height="4" fill="#e0e5df" />
            <rect
              width={100 * value}
              height="4"
              fill={value >= 0.5 ? '#254f3e' : '#235b88'}
            />
            <path
              d="M50 0V4"
              stroke="#17251b"
              strokeDasharray=".65 .45"
              strokeWidth=".55"
            />
          </svg>
        </div>
      ))}
      <p className="fold-caption">
        These comparisons explain the model’s estimate. The fictional profit
        calculation also includes random variation that the model can’t observe.
      </p>
    </>
  );
}

export function RanchInspector({
  id,
  state,
  onClose,
}: {
  id: string;
  state: LabState;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  const reserved = fixtures.test.find((r) => r.id === id);
  const ranch = reserved ?? fixtures.development.find((r) => r.id === id)!;
  const fit = reserved ? state.finished : state.validation?.folds[state.fold];
  const saved = fit?.predictions.find((p) => p.id === id);
  const context = reserved
    ? 'Final test'
    : fit
      ? 'Round ' + (state.fold + 1) + (saved ? ' · Held out' : ' · Training')
      : 'Development sample';
  return (
    <dialog
      className="ranch-inspector"
      ref={dialog}
      aria-labelledby="inspector-title"
      onClose={onClose}
    >
      <header>
        <div>
          <p className="eyebrow">{context}</p>
          <h3 id="inspector-title">Ranch {id.slice(-2)}</h3>
        </div>
        <button type="button" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </header>
      <dl>
        {[
          ['Cattle sold annually', ranch.cattle],
          ['Feed cost per animal', dollars(ranch.feed)],
          [
            'Actual annual profit',
            reserved && !fit ? 'Reserved' : dollars(ranch.profit),
          ],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {fit ? (
        <>
          {!saved && (
            <p className="inspector-note">
              This ranch helped train the model. Its prediction does not count
              toward this round’s score.
            </p>
          )}
          <Explanation
            ranch={ranch}
            fit={fit}
            probability={
              saved?.probability ??
              predictProfitability(fit, ranch.cattle, ranch.feed)
            }
          />
        </>
      ) : (
        <p>
          {reserved
            ? 'This ranch stays out of all five rounds. Run the final test to reveal its profit and prediction.'
            : 'Run the five validation checks to see predictions for this ranch in each round.'}
        </p>
      )}
    </dialog>
  );
}
