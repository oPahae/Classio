import { useState } from 'react';
const empty = () => ({ prompt: '', options: ['', ''], correct: 0, explanation: '' });
export default function Questions({ name = 'questions' }) {
  const [qs, set] = useState([empty()]);
  const patch = (i, p) => set(qs.map((q, j) => (i === j ? { ...q, ...p } : q)));
  return (
    <>
      <input type="hidden" name={name} value={JSON.stringify(qs)} />
      {qs.map((q, i) => (
        <div className="note8 space-y-2" key={i}>
          <label>
            Question {i + 1}
            <textarea
              required
              maxLength={900}
              value={q.prompt}
              onChange={(e) => patch(i, { prompt: e.target.value })}
            />
          </label>
          <p>Cochez la bonne réponse.</p>
          {q.options.map((v, j) => (
            <div key={j} className="flex gap-2 items-center">
              <input
                aria-label={'Bonne réponse ' + (j + 1)}
                type="radio"
                checked={q.correct === j}
                onChange={() => patch(i, { correct: j })}
              />
              <input
                required
                placeholder={'Choix ' + (j + 1)}
                value={v}
                maxLength={300}
                onChange={(e) =>
                  patch(i, { options: q.options.map((o, k) => (k === j ? e.target.value : o)) })
                }
              />
            </div>
          ))}
          <div className="row8">
            {q.options.length < 6 && (
              <button
                type="button"
                className="soft"
                onClick={() => patch(i, { options: [...q.options, ''] })}
              >
                + Choix
              </button>
            )}
            {q.options.length > 2 && (
              <button
                type="button"
                onClick={() =>
                  patch(i, {
                    options: q.options.slice(0, -1),
                    correct: Math.min(q.correct, q.options.length - 2),
                  })
                }
              >
                Retirer le dernier choix
              </button>
            )}
          </div>
          <label>
            Explication facultative
            <input value={q.explanation} onChange={(e) => patch(i, { explanation: e.target.value })} />
          </label>
          {qs.length > 1 && (
            <button type="button" onClick={() => set(qs.filter((_, j) => i !== j))}>
              Retirer la question
            </button>
          )}
        </div>
      ))}
      {qs.length < 40 && (
        <button type="button" className="soft" onClick={() => set([...qs, empty()])}>
          + Question
        </button>
      )}
    </>
  );
}
