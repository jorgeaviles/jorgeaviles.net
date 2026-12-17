import { useState, useRef, useEffect } from 'react';
import { notify } from '../../lib/feedback';
import { ScenarioInput } from './ScenarioInput';
import { fixtures, developmentRanch } from '../../lib/ml/experiment';
import {
  TRAINING_STEPS,
  predictProfit,
  predictProfitability,
} from '../../lib/ml/ranches';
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
  const training = state.training;
  const workspace = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (training)
      workspace.current?.scrollIntoView({
        behavior: 'instant',
        block: 'start',
      });
  }, [training]);
  const total = TRAINING_STEPS[kind];
  const complete = experiment.steps >= total;
  const loss = experiment.history.at(-1)!.loss;
  const improvement = 100 * (1 - loss / experiment.history[0].loss);
  const prediction = logistic ? (
    <>
      <p>Chance of profitability</p>
      <strong data-testid="profitability-prediction">{pct(chance)}</strong>
      <p>
        Predicted class:{' '}
        <b>
          {training && experiment.steps === 0
            ? 'At the 50% threshold'
            : chance >= 0.5
              ? 'Profitable'
              : 'Not profitable'}
        </b>
      </p>
    </>
  ) : (
    <>
      <p>Predicted annual {profit < 0 ? 'loss' : 'profit'}</p>
      <strong data-testid="profit-prediction">
        {dollars(Math.abs(profit))}
      </strong>
    </>
  );
  const controls = (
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
      {!training && (
        <>
          <div
            className="ranch-result"
            role="status"
            aria-live={state.running ? 'off' : 'polite'}
            aria-atomic="true"
          >
            {prediction}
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
              onClick={() => {
                setBase({ cattle: state.cattle, feed: state.feed });
                notify('Baseline set for this lesson');
              }}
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
        </>
      )}
    </div>
  );
  return (
    <div
      ref={workspace}
      className={training ? 'ranch-training teaching' : 'ranch-training'}
    >
      <div className="lesson-switch">
        <p className="lesson-instruction">
          {training
            ? logistic
              ? 'Shading starts at 50%. Watch the dashed boundary move as the model learns.'
              : 'Watch the line tilt from zero profit toward the observed ranches.'
            : logistic
              ? 'Sales carry over. Try $1,300 in feed costs per animal.'
              : 'Try 400 cattle with the slider or number field.'}
        </p>
        <button
          className="lesson-toggle"
          onClick={() =>
            dispatch({ type: training ? 'close-training' : 'open-training' })
          }
        >
          {training
            ? 'Use trained model'
            : logistic
              ? 'Watch the classifier learn from data'
              : 'Watch the line learn from data'}
        </button>
      </div>
      {training && (
        <div className="training-bar">
          <div className="ml-actions">
            <button
              className="ranch-primary"
              aria-pressed={state.running}
              onClick={() => {
                if (complete) dispatch({ type: 'reset-model' });
                dispatch({ type: 'toggle-running' });
              }}
            >
              {state.running
                ? 'Pause training'
                : complete
                  ? 'Replay training'
                  : 'Train automatically'}
            </button>
            <button
              disabled={complete || state.running}
              onClick={() => dispatch({ type: 'step' })}
            >
              Train one step
            </button>
            <button
              onClick={() => {
                dispatch({ type: 'reset-model' });
                notify('Training reset to step 0');
              }}
            >
              Reset training
            </button>
          </div>
          <p
            className="training-feedback"
            role="status"
            aria-live={state.running ? 'off' : 'polite'}
          >
            Step {experiment.steps} of {total} · {logistic ? 'Log loss' : 'MSE'}{' '}
            {loss.toFixed(5)}
            <span className="compact-prediction">
              Prediction · {logistic ? pct(chance) : dollars(profit)}
            </span>
          </p>
        </div>
      )}
      <div className="ranch-workspace">
        {!training && controls}
        <ModelPlot
          base={base}
          changed={changed}
          kind={kind}
          fit={experiment}
          cattle={state.cattle}
          feed={state.feed}
          inspected={inspected}
        />

        {training && (
          <div className="training-readout">
            <div
              className="ranch-result"
              role="status"
              aria-live={state.running ? 'off' : 'polite'}
              aria-atomic="true"
            >
              {prediction}
              <p>
                {state.cattle} cattle
                {logistic
                  ? ' · ' + dollars(state.feed) + ' feed per animal'
                  : ''}
              </p>
            </div>
            <LossHistory experiment={experiment} logistic={logistic} />
            <p className="fit-note">
              {complete
                ? 'Training complete. Use Replay to start again. '
                : experiment.steps > 15 &&
                    experiment.history.at(-2)!.loss - loss < 0.0001
                  ? 'The fit is settling. Each step now reduces loss by less than 0.0001. '
                  : ''}
              {experiment.steps === 0
                ? 'All weights start at zero. Choose Train automatically or advance one step.'
                : 'Training loss is ' +
                  improvement.toFixed(1) +
                  '% lower than at step zero.'}
            </p>
          </div>
        )}
      </div>
      {training && (
        <>
          <h3>Try different inputs</h3>
          <p>
            Editing inputs pauses training. The model keeps its current weights.
          </p>
          {controls}
        </>
      )}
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
        key={training ? 'training' : 'prediction'}
        className="ranch-details"
        open={training}
      >
        <summary>Model details and ranch data</summary>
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
