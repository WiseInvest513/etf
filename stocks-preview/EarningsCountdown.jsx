import {earningsCountdown} from './earnings-countdown.js';
import {useCountdownClock} from './useCountdownClock.js';

export default function EarningsCountdown({event, details = false, showTarget = false}) {
  const now = useCountdownClock();
  const state = earningsCountdown(event, now);
  return <span className={`sp-earnings-countdown wt-tone-${state.tone}${details ? ' has-details' : ''}`}>
    <span className="sp-countdown-badge" role="timer" aria-live="off"
      aria-label={`${state.target}：${state.label}；${state.schedule}；${state.confirmation}`}
      title={`${state.target} · ${state.schedule} · ${state.precision}`}>
      <span aria-hidden="true">{state.icon}</span>
      {showTarget ? `${state.target} · ` : ''}{state.label}
    </span>
    {details && <>
      <time dateTime={state.dateTime || undefined}>{state.schedule}</time>
      <small>{state.confirmation} · {state.target}</small>
    </>}
  </span>;
}
