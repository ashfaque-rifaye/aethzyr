// The Operator: answers offline, only from signed pages on this device, and always cites them.
// No LLM and no API key in the client. Spec: .kiro/specs/05-editor-and-operator
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { answer } from '../../../core/operator/operator.ts';
import type { OperatorAnswer } from '../../../core/operator/operator.ts';
import type { SignedPage } from '../../../core/page/model.ts';
import { hhmm } from '../../clock.ts';
import './operator.css';

interface Turn {
  readonly question: string;
  readonly reply: OperatorAnswer;
}

export interface OperatorProps {
  readonly pages: readonly SignedPage[];
  /** Tape time (unix seconds): expired pages are never quoted. */
  readonly now: number;
  readonly onCite: (page: number) => void;
  /** Questions asked on open (deep links and the demo tape). */
  readonly opening?: readonly string[];
  readonly draft?: string;
}

export function OperatorApp({ pages, now, onCite, opening = [], draft = '' }: OperatorProps) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState(draft);
  const asked = useRef(false);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (asked.current || pages.length === 0) return;
    asked.current = true;
    setTurns(opening.map((q) => ({ question: q, reply: answer(q, pages, now) })));
  }, [pages, opening, now]);

  useEffect(() => {
    // scrollTop works everywhere; Element.scrollTo is missing in older engines (and jsdom).
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns]);

  function ask(event: FormEvent) {
    event.preventDefault();
    const q = question.trim();
    if (!q) return;
    setTurns((old) => [...old, { question: q, reply: answer(q, pages, now) }]);
    setQuestion('');
  }

  return (
    <div className="operator">
      <div className="operator-log sunken" ref={log} aria-live="polite">
        {turns.length === 0 ? <p className="operator-hint">Ask about shelters, water, the flood or the weather. Answers come only from signed pages.</p> : null}
        {turns.map((turn, i) => (
          <div key={i} className="operator-turn">
            <p>
              <strong className="operator-you">You:</strong> {turn.question}
            </p>
            <div>
              <strong className="operator-me">Operator:</strong>
              <ul>
                {turn.reply.sentences.map((s, j) => (
                  <li key={j}>{s}</li>
                ))}
              </ul>
            </div>
            {turn.reply.citations.some((c) => c.demo) ? <p className="operator-demo">DEMO / FICTION · NOT A REAL ALERT</p> : null}
            <p className="operator-source">
              {turn.reply.citations.length > 0 ? (
                <>
                  Source:{' '}
                  {turn.reply.citations.map((c) => (
                    <button key={c.page} type="button" className="operator-cite" onClick={() => onCite(c.page)}>
                      P{c.page} ✓ signed {hhmm(c.issued)}
                    </button>
                  ))}{' '}
                  · answered offline
                </>
              ) : (
                'No source: nothing was made up.'
              )}
            </p>
          </div>
        ))}
      </div>
      <form className="operator-ask" onSubmit={ask}>
        <label htmlFor="operator-q" className="visually-hidden">
          Ask the Operator
        </label>
        <input id="operator-q" className="os98-field sunken" value={question} onChange={(e) => setQuestion(e.target.value)} />
        <button type="submit" className="raised operator-send">
          Send
        </button>
      </form>
    </div>
  );
}
