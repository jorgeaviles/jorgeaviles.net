import { RanchInspector } from './RanchInspector';
import { useEffect, useRef, useState } from 'react';
import { RanchSplit, FinalRanches } from './RanchSplit';
import { pct } from '../../lib/ml/presentation';
import type { Metrics } from '../../lib/ml/ranches';
import type { LabController } from './useLabExperiment';
function MetricDetails({ metrics }: { metrics: Metrics }) {
  return (
    <dl className="ranch-confusion">
      <div>
        <dt>Profitable, predicted profitable (true positives)</dt>
        <dd>{metrics.tp}</dd>
      </div>
      <div>
        <dt>Not profitable, predicted not profitable (true negatives)</dt>
        <dd>{metrics.tn}</dd>
      </div>
      <div>
        <dt>Not profitable, predicted profitable (false positives)</dt>
        <dd>{metrics.fp}</dd>
      </div>
      <div>
        <dt>Profitable, predicted not profitable (false negatives)</dt>
        <dd>{metrics.fn}</dd>
      </div>
      <div>
        <dt>
          Precision · share of predicted profitable ranches that are profitable
        </dt>
        <dd>{pct(metrics.precision)}</dd>
      </div>
      <div>
        <dt>Recall · share of profitable ranches correctly identified</dt>
        <dd>{pct(metrics.recall)}</dd>
      </div>
    </dl>
  );
}
export function EvaluationLesson({ state, dispatch }: LabController) {
  const result = state.validation,
    selected = result?.folds[state.fold],
    final = state.finished;
  const [playing, setPlaying] = useState(false);
  const [inspected, setInspected] = useState<string | null>(null);
  function inspect(id: string) {
    setPlaying(false);
    setInspected(id);
  }
  const board = useRef<HTMLDivElement>(null);
  const last = result !== null && state.fold === result.folds.length - 1;
  const select = (value: number) => {
    setPlaying(false);
    dispatch({ type: 'fold', value });
  };
  useEffect(() => {
    if (!playing || !result) return;
    if (last) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(
      () => dispatch({ type: 'fold', value: state.fold + 1 }),
      3000,
    );
    return () => window.clearTimeout(timer);
  }, [playing, result, state.fold, last, dispatch]);
  const previousResult = useRef(result);
  const firstRound = useRef<HTMLButtonElement>(null);
  const runButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (result !== previousResult.current) {
      (result ? firstRound : runButton).current?.focus({ preventScroll: true });
      board.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
      previousResult.current = result;
    }
  }, [result]);
  return (
    <div className="ranch-evaluation">
      {inspected && (
        <RanchInspector
          id={inspected}
          state={state}
          onClose={() => setInspected(null)}
        />
      )}
      <section aria-labelledby="validation-heading">
        <h3 id="validation-heading">Stage 1 · Cross-validation</h3>
        <p className="lesson-instruction">
          Each round trains a new classifier on four groups of ranches. Follow
          the blue row to see which ranches it predicts without seeing their
          outcomes.
        </p>
        <p className="fold-caption">
          Select a ranch number to pause and inspect it.
        </p>
        <div className="validation-board" ref={board}>
          {result && selected ? (
            <>
              <div className="round-controls">
                <button
                  className="ranch-primary"
                  onClick={() => {
                    if (last) dispatch({ type: 'fold', value: 0 });
                    setPlaying(!playing);
                  }}
                >
                  {last
                    ? 'Replay rounds'
                    : playing
                      ? 'Pause rounds'
                      : 'Play rounds'}
                </button>
                <span>
                  Round {state.fold + 1} of {result.folds.length} ·{' '}
                  {selected.trainingIds.length} training ·{' '}
                  {selected.validationIds.length} held out
                </span>
              </div>
              <div
                className="folds"
                role="group"
                aria-label="Inspect completed validation checks"
              >
                {result.folds.map((fold, i) => (
                  <button
                    key={i}
                    ref={i === 0 ? firstRound : undefined}
                    aria-pressed={state.fold === i}
                    onClick={() => select(i)}
                  >
                    <span>Round {i + 1}</span>
                    <b data-testid="fold-score">{pct(fold.metrics.accuracy)}</b>
                    <span>
                      {fold.metrics.correct}/{fold.metrics.count}
                      <span className="sr-only"> correct</span>
                    </span>
                  </button>
                ))}
              </div>
              <p
                role="status"
                aria-live={playing ? 'off' : 'polite'}
                data-testid="fold-result"
              >
                Round {state.fold + 1}: {selected.metrics.correct} of{' '}
                {selected.metrics.count} correct ·{' '}
                {pct(selected.metrics.accuracy)}. Group {state.fold + 1} was
                held out.
              </p>
            </>
          ) : (
            <button
              ref={runButton}
              className="ranch-primary"
              onClick={() => {
                dispatch({ type: 'validate' });
                setPlaying(
                  !window.matchMedia('(prefers-reduced-motion: reduce)')
                    .matches,
                );
              }}
            >
              Run five validation checks
            </button>
          )}
          <RanchSplit onInspect={inspect} round={state.fold} results={result} />
        </div>
        {result && (
          <p className="fold-caption">
            Select any round to pause and inspect its saved predictions. Each of
            the 72 ranches gets checked once. The 18 reserved ranches never
            enter these five rounds.
          </p>
        )}
        <div
          className="ranch-validation-result"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {result && selected && (
            <>
              <p data-testid="validation-pooled">
                Across five validation rounds, the classifier correctly
                predicted{' '}
                <b>
                  {result.pooled.correct} of {result.pooled.count} development
                  ranches
                </b>{' '}
                when each was held out from training. That’s{' '}
                <strong>{pct(result.pooled.accuracy)} accuracy</strong>
              </p>
            </>
          )}
        </div>
      </section>
      {result && (
        <section className="ranch-final" aria-labelledby="final-test-heading">
          <h3 id="final-test-heading">Stage 2 · Final test</h3>
          <p>
            Next, a fresh classifier learns from all 72 development ranches.
            Check it once on the 18 ranches set aside from the beginning. These
            held-out ranches provide a fresh assessment after development.
          </p>
          <button
            className="ranch-primary"
            disabled={!!final}
            onClick={() => {
              setPlaying(false);
              dispatch({ type: 'test' });
            }}
          >
            Test on 18 untouched ranches
          </button>
          {final && (
            <div
              className="ranch-final-result"
              role="status"
              aria-live="polite"
            >
              <FinalRanches
                onInspect={inspect}
                predictions={final.predictions}
              />
              <p data-testid="final-result">
                <strong>
                  {final.metrics.correct} of {final.metrics.count} correct
                </strong>{' '}
                · {pct(final.metrics.accuracy)} final-test accuracy.
              </p>
              <p>
                This final check measures predictions on new synthetic examples.
                Reserving it until development is complete helps assess how the
                model generalizes.
              </p>
              <p>
                Your assessment stays saved as you explore training in Lessons 1
                and 2.
              </p>
              <button
                onClick={() => {
                  setPlaying(false);
                  dispatch({ type: 'reset-evaluation' });
                }}
              >
                Reset validation exercise
              </button>
            </div>
          )}
        </section>
      )}
      <p className="lesson-takeaway">
        <b>What you learned:</b> A model must work on examples excluded from
        training. Validation checks that during development; the untouched final
        test provides a separate check afterward.
      </p>
      <details className="ranch-details">
        <summary>Explore evaluation details</summary>
        <p>
          Accuracy is correct predictions divided by all predictions. The
          headline score pools the 72 out-of-fold predictions: each ranch counts
          once. Each of the five fresh logistic models learns its feature means
          and scales from its four training groups only and uses the same fixed
          training schedule.
        </p>
        {result && (
          <p>
            The unweighted mean of the five round accuracies is{' '}
            <span data-testid="validation-mean">
              {pct(result.meanAccuracy)}
            </span>
            . This can differ from pooled accuracy because the groups have
            different sizes (14 or 15 ranches).
          </p>
        )}
        {selected ? (
          <>
            <h3>Selected validation round</h3>
            <MetricDetails metrics={selected.metrics} />
          </>
        ) : (
          <p>
            Run validation to inspect the confusion counts, precision and
            recall.
          </p>
        )}
        {final && (
          <>
            <h3>Final test</h3>
            <MetricDetails metrics={final.metrics} />
          </>
        )}
        <h3>Other ways to validate models</h3>
        <p>
          <b>Stratified folds</b> spread profitable and unprofitable ranches
          across the groups. This example uses that approach.
        </p>
        <p>
          <b>Grouped folds</b> keep related records, such as one attorney’s
          bills, together to examine generalization across entities.
        </p>
        <p>
          <b>Time-based validation</b> trains on earlier observations and tests
          later ones when the question concerns future outcomes. The split
          should match the prediction question.
        </p>
      </details>
    </div>
  );
}
