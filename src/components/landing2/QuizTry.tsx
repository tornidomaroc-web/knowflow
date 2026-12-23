'use client';

import { useState, type ReactNode } from 'react';
import { ClayChoiceEmpty, ClayChoiceRight, ClayChoiceWrong } from '@/components/clay/ClayIcons';

/**
 * ONE QUESTION THE VISITOR CAN ANSWER, on the page itself: no request, no
 * account, nothing stored. The sentences arrive already drawn from the server
 * (LandingText), so no dictionary enters the client bundle.
 *
 * The result is never colour alone: the picked answer carries a cross or a
 * tick, and the line under the answers says it and is announced (aria-live).
 * That line's box is as tall as its longest text from the start (`tallest`,
 * hidden), so answering moves nothing below it.
 *
 * Without JavaScript the buttons cannot answer, so the line shows the answer
 * (`noScript`) and the options stop looking like buttons (landing2.css).
 */
export function QuizTry({ question, options, correct, idle, right, wrong }: {
  question: ReactNode;
  options: ReactNode[];
  correct: number;
  idle: ReactNode;
  right: ReactNode;
  wrong: ReactNode;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const done = picked !== null;
  return (
    <div className="kf-card l2-card l2-quiz" data-l2-quiz={done ? (picked === correct ? 'right' : 'wrong') : 'open'}>
      <h3 className="l2-h3">{question}</h3>
      <ul>
        {options.map((option, i) => {
          const mark = !done ? null : i === correct ? 'right' : i === picked ? 'wrong' : null;
          return (
            <li key={i}><button
              type="button"
              className="l2-option"
              data-mark={mark ?? undefined}
              aria-pressed={picked === i}
              aria-disabled={done || undefined}
              onClick={() => setPicked((p) => p ?? i)}
            >
              <span className="l2-dot" aria-hidden="true">
                {mark === 'right' ? <ClayChoiceRight width={24} height={24} /> : mark === 'wrong' ? <ClayChoiceWrong width={24} height={24} /> : <ClayChoiceEmpty width={24} height={24} />}
              </span>
              <span>{option}</span>
            </button></li>
          );
        })}
      </ul>
      <div className="l2-feedback" data-l2-last="">
        <p className="l2-tallest" aria-hidden="true">{wrong}</p>
        <p className="l2-said l2-js" aria-live="polite">{!done ? idle : picked === correct ? right : wrong}</p>
        <noscript>
          <style>{'.l2-js{display:none}.l2 .l2-option{pointer-events:none;box-shadow:none}'}</style>
          <p className="l2-said">{wrong}</p>
        </noscript>
      </div>
    </div>
  );
}
