import { useEffect, useId, useState } from 'react';
import CourseIcon from './CourseIcon.jsx';
import './options-payoff.css';

const EXAMPLE = { spot: '2', volatility: '-10', days: '1' };
const CONTRACT_SHARES = 100;
const SENSITIVITY = { delta: 0.45, gamma: 0.04, theta: -0.08, vega: 0.12 };
const FIELDS = [
  { key: 'spot', label: '股价变动', unit: '美元', min: -5, max: 5, step: 'any' },
  { key: 'volatility', label: '隐波变动', unit: '百分点', min: -15, max: 15, step: 'any' },
  { key: 'days', label: '经过天数', unit: '天', min: 0, max: 7, step: 1 },
];
const signedUsd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', signDisplay: 'exceptZero',
});

function readInput(field, value) {
  const number = Number(value);
  if (!value.trim() || !Number.isFinite(number) || number < field.min || number > field.max) return null;
  return field.step === 1 && !Number.isInteger(number) ? null : number;
}

function priceChanges(spot, volatility, days) {
  return [
    { label: 'Delta · 股价的一阶影响', amount: SENSITIVITY.delta * spot },
    { label: 'Gamma · 股价的曲率修正', amount: SENSITIVITY.gamma * spot ** 2 / 2 },
    { label: 'Theta · 时间经过的影响', amount: SENSITIVITY.theta * days },
    { label: 'Vega · 隐波变动的影响', amount: SENSITIVITY.vega * volatility },
  ];
}

function formatChange(value) {
  return signedUsd.format(Math.abs(value) < 0.005 ? 0 : value);
}

export default function OptionsGreeksPractice({ checklist = [] }) {
  const id = useId();
  const [entries, setEntries] = useState(EXAMPLE);
  const values = FIELDS.map(field => readInput(field, entries[field.key]));
  const changes = values.includes(null) ? null : priceChanges(...values);
  const total = changes?.reduce((sum, row) => sum + row.amount, 0);

  useEffect(() => {
    function restore(event) {
      if (event.persisted) setEntries(EXAMPLE);
    }
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, []);

  return <aside className="sl-practice sl-options-payoff" aria-labelledby={`${id}-heading`}>
    <header className="sl-options-header">
      <h3 id={`${id}-heading`}><CourseIcon name="practice" />拆分权利金变动</h3>
      <button type="button" className="sl-options-reset" onClick={() => setEntries(EXAMPLE)}>恢复示例</button>
    </header>
    <p className="sl-options-note" id={`${id}-note`}>假设持有一张 Call。按每股计，Delta 0.45、Gamma 0.04、Theta −$0.08／天、Vega $0.12／百分点。隐波从 40% 降到 30%，输入 −10。</p>
    <div className="sl-options-fields">
      {FIELDS.map((field, index) => <label key={field.key}>
        <span>{field.label}</span>
        <input className="wt-input" type="number" inputMode={field.step === 1 ? 'numeric' : 'text'}
          autoComplete="off" min={field.min} max={field.max} step={field.step} value={entries[field.key]}
          aria-label={`${field.label}（${field.unit}）`} aria-describedby={`${id}-note`}
          aria-invalid={values[index] === null || undefined}
          onChange={event => {
            const value = event.target.value;
            setEntries(previous => ({ ...previous, [field.key]: value }));
          }} />
      </label>)}
    </div>
    <div className="sl-options-result" role="status">
      {changes ? <>
        <div className="sl-options-total">
          <span>估算权利金变动／股</span>
          <strong data-sign={Math.sign(total)}>{formatChange(total)}</strong>
        </div>
        <dl className="sl-options-breakdown">
          {changes.map(({ label, amount }) => <div key={label}><dt>{label}</dt><dd>{formatChange(amount)}</dd></div>)}
          <div><dt>按乘数 100 换算每张</dt><dd>{formatChange(total * CONTRACT_SHARES)}</dd></div>
        </dl>
      </> : <p>股价变动须在 ±5 美元内，隐波变动须在 ±15 个百分点内，经过天数须为 0–7 的整数。</p>}
    </div>
    <p className="sl-options-note">Gamma 对权利金的二阶贡献是 ½ × Gamma × 股价变动²。Gamma × 股价变动估算的是 Delta 的变化。</p>
    <p className="sl-options-note">教学假设。以初始 Greeks 做局部近似，其余因素固定，忽略费用及交叉影响。离初始点越远，误差通常越大。结果仅估算变动额，实际报价随市场变化。</p>
    {checklist.length > 0 && <details className="sl-mini-check">
      <summary>敏感度演练核对清单</summary>
      <ul>{checklist.map(item => <li key={item}>{item}</li>)}</ul>
    </details>}
  </aside>;
}
