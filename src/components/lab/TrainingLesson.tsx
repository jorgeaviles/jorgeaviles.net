import { useState } from 'react';
import { ScenarioInput } from './ScenarioInput';
import {
  fixtures,
  MAX_UPDATES,
  developmentRanch,
} from '../../lib/ml/experiment';
import { predictProfit, predictProfitability } from '../../lib/ml/ranches';
import { dollars, fmt, pct } from '../../lib/ml/presentation';
import type { LabController } from './useLabExperiment';
import { ModelPlot } from './ModelPlot';
import { LossHistory } from './LossHistory';
export function TrainingLesson({ state, dispatch }: LabController) {
  const logistic = state.lesson === 1,
    kind = logistic ? 'logistic' : 'linear',
    experiment = state[kind];
  const profit = predictProfit(state.linear, state.cattle),
    chance = predictProfitability(state.logistic, state.cattle, state.feed);
  const [base, setBase] = useState({ cattle: state.cattle, feed: state.feed });
  const original = logistic
    ? predictProfitability(state.logistic, base.cattle, base.feed)
    : predictProfit(state.linear, base.cattle);
  const delta = logistic
    ? Math.round(
        (Number((chance * 100).toFixed(1)) -
          Number((original * 100).toFixed(1))) *
          10,
      ) / 10
    : Math.round(profit) - Math.round(original);
  const difference = logistic
    ? Math.abs(delta).toFixed(1) + ' percentage points'
    : dollars(Math.abs(delta));
  const changed =
    base.cattle !== state.cattle || (logistic && base.feed !== state.feed);
  function change(feature: 'cattle' | 'feed', value: number) {
    dispatch({ type: 'input', feature, value });
  }
  const inspected = state.inspected
    ? developmentRanch(state.inspected)
    : undefined;
  const disabled = experiment.steps >= MAX_UPDATES;
  return (
    <div className="ranch-training">
      <p className="lesson-instruction">
        {logistic
          ? 'Your cattle count carries over. Try raising feed cost to $1,300 with sales held steady.'
          : 'Try 400 cattle. Type a value or move the slider to compare two predictions.'}
      </p>
      <div className="ranch-workspace">
        <div className="ranch-controls">
          <ScenarioInput
            id="ranch-cattle"
            label="Cattle sold annually"
            min={50}
            max={500}
            unit="cattle"
            value={state.cattle}
            onChange={(v) => change('cattle', v)}
          />
          {logistic && (
            <ScenarioInput
              id="ranch-feed"
              label="Feed cost per animal ($)"
              min={400}
              max={1400}
              unit="dollars"
              value={state.feed}
              onChange={(v) => change('feed', v)}
            />
          )}
          <div
            className="ranch-result"
            role="status"
            aria-live={state.running ? 'off' : 'polite'}
            aria-atomic="true"
          >
            {logistic ? (
              <>
                <p>Chance of profitability</p>
                <strong data-testid="profitability-prediction">
                  {pct(chance)}
                </strong>
                <p>
                  Predicted class:{' '}
                  <b>{chance >= 0.5 ? 'Profitable' : 'Not profitable'}</b>
                </p>
              </>
            ) : (
              <>
                <p>Predicted annual {profit < 0 ? 'loss' : 'profit'}</p>
                <strong data-testid="profit-prediction">
                  {dollars(Math.abs(profit))}
                </strong>
              </>
            )}
            <p className="scenario-delta">
              {changed
                ? delta === 0
                  ? 'No change at this precision'
                  : difference + (delta > 0 ? ' higher' : ' lower')
                : 'Move a slider to compare'}
            </p>
            <p>
              Baseline · {base.cattle} cattle
              {logistic ? ' at ' + dollars(base.feed) + ' each' : ''} ·{' '}
              {logistic ? pct(original) : dollars(original)}
            </p>
          </div>
          <div className="scenario-actions">
            <button
              type="button"
              onClick={() =>
                setBase({ cattle: state.cattle, feed: state.feed })
              }
            >
              Set baseline
            </button>
            <button
              type="button"
              onClick={() => {
                change('cattle', base.cattle);
                if (logistic) change('feed', base.feed);
              }}
            >
              Reset inputs
            </button>
          </div>
        </div>
        <ModelPlot
          base={base}
          changed={changed}
          kind={kind}
          fit={experiment}
          cattle={state.cattle}
          feed={state.feed}
          inspected={inspected}
        />
      </div>
      <p className="lesson-takeaway">
        <b>{state.running ? 'Training changes the model.' : 'What changed?'}</b>{' '}
        {changed ? (
          <>
            Sales{' '}
            {base.cattle === state.cattle
              ? 'stayed at ' + state.cattle
              : 'went from ' + base.cattle + ' to ' + state.cattle}
            {logistic && (
              <>
                {' '}
                and feed cost{' '}
                {base.feed === state.feed
                  ? 'stayed at ' + dollars(state.feed)
                  : 'went from ' +
                    dollars(base.feed) +
                    ' to ' +
                    dollars(state.feed)}
              </>
            )}
            .{' '}
          </>
        ) : null}{' '}
        Both scenarios use the same model at step {experiment.steps}. Editing
        inputs moves the cross. Training changes the{' '}
        {logistic ? 'probability map' : 'line'} for both scenarios.{' '}
        {logistic && 'At 50% or above the model predicts profitable. '}{' '}
        {logistic
          ? 'Logistic regression estimates the probability of a category, such as whether a ranch earns a profit.'
          : 'Linear regression finds a relationship in observed data and uses it to predict a number.'}
      </p>
      <details
        className="ranch-details"
        onToggle={(e) => {
          if (!e.currentTarget.open) dispatch({ type: 'pause' });
        }}
      >
        <summary>
          {logistic
            ? 'Watch the classifier learn from data'
            : 'Watch the line learn from data'}
        </summary>
        <p>
          The model starts fitted to 72 development ranches. Reset training to
          keep your inputs and start with zero weights. Train one step at a time
          and watch the error and prediction change.
        </p>
        <div className="ml-actions">
          <button
            disabled={disabled || state.running}
            onClick={() => dispatch({ type: 'step' })}
          >
            Train one step
          </button>
          <button
            disabled={disabled}
            aria-pressed={state.running}
            onClick={() => dispatch({ type: 'toggle-running' })}
          >
            {state.running ? 'Pause training' : 'Train automatically'}
          </button>
          <button onClick={() => dispatch({ type: 'reset-model' })}>
            Reset training
          </button>
        </div>
        <p
          className="training-feedback"
          role="status"
          aria-live={state.running ? 'off' : 'polite'}
        >
          Step {experiment.steps} ·{' '}
          {logistic ? 'Log loss' : 'MSE (scaled profit)'}{' '}
          {fmt(experiment.history.at(-1)!.loss)}{' '}
          {experiment.steps > 0 && (
            <> · Previous error {fmt(experiment.history.at(-2)!.loss)}</>
          )}
          {experiment.steps >= MAX_UPDATES ? ' · Training limit reached' : ''}
        </p>
        <LossHistory experiment={experiment} logistic={logistic} />
        <h3>How the model learns</h3>
        {logistic ? (
          <p>
            Unlike linear regression, this model estimates a probability between
            0% and 100%. A weighted combination of standardized cattle sales and
            feed costs passes through a sigmoid function. Gradient descent
            reduces binary cross-entropy (log loss). A probability of at least
            50% predicts profitable.
          </p>
        ) : (
          <p>
            A residual is observed profit minus predicted profit. Gradient
            descent adjusts the slope and intercept to reduce mean squared
            error, the average squared residual. This line uses cattle sold
            alone; feed costs and other variation explain why similar-sized
            ranches have different profits. Training uses profit in $100,000
            units and displays predictions in dollars.
          </p>
        )}
        <dl
          className="ranch-parameters"
          aria-label="Standardized model parameters"
        >
          {[...experiment.model.w, experiment.model.b].map((v, i) => (
            <div key={i}>
              <dt>
                {i === experiment.model.w.length
                  ? 'Intercept'
                  : i === 0
                    ? 'Cattle weight'
                    : 'Feed-cost weight'}
              </dt>
              <dd>{fmt(v)}</dd>
            </div>
          ))}
        </dl>
        <label htmlFor="ranch-inspect">Inspect a development ranch</label>
        <select
          id="ranch-inspect"
          value={state.inspected ?? ''}
          onChange={(e) => dispatch({ type: 'inspect', id: e.target.value })}
        >
          <option value="" disabled>
            Choose a ranch
          </option>
          {fixtures.development.map((r) => (
            <option value={r.id} key={r.id}>
              {r.id}
            </option>
          ))}
        </select>
        {inspected && (
          <p className="ranch-observation">
            {inspected.id}: {inspected.cattle} cattle, feed{' '}
            {dollars(inspected.feed)} per animal; observed annual{' '}
            {inspected.profit < 0 ? 'loss' : 'profit'}{' '}
            {dollars(Math.abs(inspected.profit))}. Outcome:{' '}
            {inspected.profitable ? 'Profitable' : 'Not profitable'}.
          </p>
        )}
      </details>
    </div>
  );
}
