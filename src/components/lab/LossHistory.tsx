import { TRAINING_STEPS } from '../../lib/ml/ranches';
import type { Experiment } from '../../lib/ml/experiment';
import { fmt } from '../../lib/ml/presentation';
export function LossHistory({
  experiment,
  logistic,
}: {
  experiment: Experiment;
  logistic: boolean;
}) {
  const { history } = experiment,
    first = history[0],
    last = history[history.length - 1];
  const top = Math.max(...history.map((p) => p.loss), Number.EPSILON) * 1.05;
  const horizon = TRAINING_STEPS[logistic ? 'logistic' : 'linear'];
  const x = (step: number) => 62 + (step / horizon) * 206;
  const y = (loss: number) => 90 - (loss / top) * 68;
  return (
    <figure className="loss-history">
      <figcaption>
        {logistic ? 'Log loss' : 'MSE (scaled profit)'} versus training step
      </figcaption>
      <dl className="loss-values" aria-label="Training loss values">
        <div>
          <dt>Initial {logistic ? 'log loss' : 'MSE'}</dt>
          <dd>{fmt(first.loss)}</dd>
        </div>
        <div>
          <dt>Current {logistic ? 'log loss' : 'MSE'}</dt>
          <dd>{fmt(last.loss)}</dd>
        </div>
      </dl>
      <svg
        viewBox="0 0 290 123"
        role="img"
        aria-label={`Loss history: initial ${fmt(first.loss)}, current ${fmt(last.loss)}, ${last.step} updates. Vertical scale zero to ${fmt(top)}.`}
      >
        <path d="M62 18V90H270" stroke="currentColor" fill="none" />
        {[0, top / 2, top].map((v) => (
          <text key={v} x="56" y={y(v) + 4} textAnchor="end">
            {v >= 100 ? v.toFixed(0) : v.toFixed(v < 0.01 ? 4 : 2)}
          </text>
        ))}
        <polyline
          fill="none"
          stroke="#254f3e"
          strokeWidth="2"
          points={history.map((p) => `${x(p.step)},${y(p.loss)}`).join(' ')}
        />
        <circle cx={x(first.step)} cy={y(first.loss)} r="3" fill="#254f3e" />
        <circle cx={x(last.step)} cy={y(last.loss)} r="3" fill="#254f3e" />
        <text x="62" y="110">
          0
        </text>
        <text x="270" y="110" textAnchor="end">
          {horizon} steps
        </text>
      </svg>
      <p>
        Lower loss means a closer fit to development ranches. Validation checks
        predictions on ranches outside the training group.
      </p>
    </figure>
  );
}
