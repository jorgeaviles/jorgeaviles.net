import { site } from '../config/site';
import { useEffect, useRef, useState } from 'react';
import { copyText } from '../lib/feedback';
import { requestAnswer } from '../lib/portfolio/client';
import { LIMITS, type AskResponse } from '../lib/portfolio/types';

const mlQuestion = 'How did Jorge use Spark ML for audit prioritization?';
const suggestions = [
  'How does Jorge use a Foundry agent and embeddings to retrieve documents?',
  mlQuestion,
  'What did Jorge build with Blazor?',
  'What was his contribution to the cattle-ranch research?',
];
export default function PortfolioAssistant({
  endpoint,
  mlExcerpt,
}: {
  endpoint: string | null;
  mlExcerpt: AskResponse;
}) {
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AskResponse | null>(null);
  const [message, setMessage] = useState('');
  const [waitUntil, setWaitUntil] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const inFlight = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!waitUntil) return;
    setWaiting(true);
    const timer = setTimeout(
      () => setWaiting(false),
      Math.max(0, waitUntil - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [waitUntil]);
  useEffect(() => {
    if (result) resultHeading.current?.focus();
  }, [result]);
  async function submit(prompt: string) {
    if (
      !endpoint ||
      inFlight.current ||
      Date.now() < waitUntil ||
      !prompt.trim()
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setResult(null);
    setMessage('Finding relevant public passages…');
    const abort = new AbortController();
    controller.current = abort;
    const timeout = setTimeout(() => abort.abort(), 20_000);
    try {
      const answer = await requestAnswer(endpoint, prompt, abort.signal);
      setResult(
        answer.status === 'unsupported' && prompt.trim() === mlQuestion
          ? mlExcerpt
          : answer,
      );
      setMessage('');
      setWaitUntil(Date.now() + 5_000);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'unavailable';
      setMessage(
        reason === 'invalid'
          ? 'Please enter one question of 1–500 characters using plain text.'
          : reason === 'rate_limited'
            ? 'The request limit has been reached. Wait a minute before submitting again, or browse the source pages below.'
            : 'An answer is unavailable right now. Browse the source pages below or try again in a minute.',
      );
      setWaitUntil(Date.now() + (reason === 'invalid' ? 5_000 : 60_000));
    } finally {
      clearTimeout(timeout);
      inFlight.current = false;
      setBusy(false);
      controller.current = null;
    }
  }
  return (
    <div className="portfolio-assistant">
      {!endpoint && (
        <p className="assistant-notice" role="status">
          The assistant is not yet activated. You can explore the public source
          pages below.
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit(question);
        }}
        aria-label="Ask about the portfolio"
      >
        <label htmlFor="portfolio-question">Your question</label>
        <p id="question-help">
          Ask about the published projects, background, or research. Please
          leave out personal, confidential, or agency information.
        </p>
        <textarea
          ref={input}
          id="portfolio-question"
          rows={4}
          maxLength={LIMITS.question}
          required
          disabled={!endpoint || busy}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          aria-describedby="question-help question-count assistant-privacy"
        />
        <p className="assistant-count" id="question-count">
          {question.length} / {LIMITS.question} characters
        </p>
        <div className="assistant-actions">
          <button
            type="submit"
            disabled={!endpoint || busy || waiting || !question.trim()}
          >
            {busy
              ? 'Finding sources…'
              : waiting
                ? 'Please wait before asking again'
                : 'Get answer'}
          </button>
          <button
            type="button"
            className="assistant-clear"
            disabled={busy || (!question && !result && !message)}
            onClick={() => {
              setQuestion('');
              setResult(null);
              setMessage('');
              input.current?.focus();
            }}
          >
            Clear
          </button>
        </div>
        <p className="assistant-privacy" id="assistant-privacy">
          Cloudflare Workers AI processes each question independently.{' '}
          <a href="/privacy/#portfolio-assistant-privacy">Privacy details</a>.
        </p>
      </form>
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="assistant-status"
      >
        {message}
      </p>
      {result && (
        <section className="assistant-result" aria-labelledby="answer-heading">
          <h2 ref={resultHeading} id="answer-heading" tabIndex={-1}>
            {result.status === 'answered' ? 'Answer' : 'No supported answer'}
          </h2>
          {result.status === 'answered' &&
            typeof navigator.clipboard?.writeText === 'function' && (
              <button
                type="button"
                className="copy-action"
                onClick={() => {
                  const text =
                    result.sentences
                      ?.map(
                        (s) =>
                          s.text +
                          ' ' +
                          s.sourceIndexes
                            .map((i) => '[' + (i + 1) + ']')
                            .join(' '),
                      )
                      .join(' ') ?? result.answer;
                  const sources = result.references.map(
                    (r, i) =>
                      '[' +
                      (i + 1) +
                      '] ' +
                      r.title +
                      ' — ' +
                      new URL(r.url, site.url).href,
                  );
                  void copyText(
                    [text, ...sources].join('\n\n'),
                    'Answer and sources copied',
                  );
                }}
              >
                Copy answer
              </button>
            )}
          {result.sentences ? (
            <p>
              {result.sentences.map((sentence, i) => (
                <span key={i}>
                  {i > 0 && ' '}
                  {sentence.text}{' '}
                  {sentence.sourceIndexes.map((sourceIndex) => (
                    <a
                      key={sourceIndex}
                      className="assistant-citation"
                      href={result.references[sourceIndex].url}
                      aria-label={`Source ${sourceIndex + 1} for sentence ${i + 1}: ${result.references[sourceIndex].title}`}
                    >
                      [{sourceIndex + 1}]
                    </a>
                  ))}
                </span>
              ))}
            </p>
          ) : (
            result.answer
              .split('\n\n')
              .map((paragraph, i) => <p key={i}>{paragraph}</p>)
          )}
          {result.references.length > 0 && (
            <>
              <h3>Read the original pages</h3>
              <ul>
                {result.references.map((source) => (
                  <li key={source.url}>
                    <a href={source.url}>{source.title}</a>
                  </li>
                ))}
              </ul>
              <p className="assistant-caption">
                {result.sentences
                  ? 'AI summary. Explore the original pages for project details and context.'
                  : 'Selected source passages. Explore the original pages for project details and context.'}
              </p>
            </>
          )}
        </section>
      )}
      <div className="assistant-suggestions" aria-label="Suggested questions">
        <p className="eyebrow">Ask an example question</p>
        <ul>
          {suggestions.map((suggestion) => (
            <li key={suggestion}>
              <button
                type="button"
                disabled={!endpoint || busy || waiting}
                onClick={() => {
                  setQuestion(suggestion);
                  void submit(suggestion);
                }}
              >
                {suggestion}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
