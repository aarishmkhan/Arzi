import Icon from './Icon.jsx';
import { QUESTIONS } from '../config/strings.js';
import { money } from '../../shared/engine.js';
import { questionFor } from '../lib/flow.js';

/** A fact's value as shown in lists: ₹1,300 · 7 November 2026 · Haan · •••• 4821. */
export function displayValue(field, v, ctx) {
  if (v == null || v === '') return '—';
  if (field.type === 'money') return money(v);
  if (field.type === 'date') return ctx.date(v, true);
  if (field.type === 'bool') return v ? ctx.t('yes') : ctx.t('no');
  if (field.type === 'last4') return `•••• ${v}`;
  if (field.type === 'choice') return ctx.L(QUESTIONS[field.key]?.options.find((o) => o.value === v) || String(v));
  return String(v);
}

/**
 * "Your answers": every question answered (or skipped) so far, with the answer. Tapping one asks it again,
 * with the earlier answer in the box. Closed by default, so it doesn't push the screen down.
 * Shown on the question screen, under the verdict, and on the rule check.
 */
export default function AnswerList({ ctx, asked, current = null, onPick }) {
  const { t, c } = ctx;
  const items = (asked || []).filter((k) => k !== current && questionFor(k, c.facts));
  if (!items.length) return null;
  return (
    <details className="card how" data-answers>
      <summary>
        <Icon name="edit" size={18} />
        <b>
          {t('yourAnswers')} ({items.length})
        </b>
      </summary>
      <div className="facts" style={{ marginTop: 8 }}>
        {items.map((k) => {
          const q = questionFor(k, c.facts);
          const skipped = (c.skipped || []).includes(k) && (c.facts[k] == null || c.facts[k] === '');
          return (
            <button key={k} type="button" className="fact" onClick={() => onPick(k)}>
              <span className="k">{ctx.L(q)}</span>
              <span className="v">{skipped ? t('skippedAns') : displayValue({ key: k, type: q.type }, c.facts[k], ctx)}</span>
              <Icon name="edit" size={16} />
            </button>
          );
        })}
      </div>
    </details>
  );
}
