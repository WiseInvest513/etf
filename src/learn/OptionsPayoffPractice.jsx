import { useEffect, useId, useState } from "react";
import CourseIcon from "./CourseIcon.jsx";
import { calculateLongOptionPayoff } from "./options-payoff-model.js";
import "./options-payoff.css";

const MAX_PRICE = 1_000_000;
const EXAMPLE = { kind: "call", strike: "105", premium: "5", stock: "108" };
const FIELDS = [
  { key: "strike", label: "行权价", min: 0.01 },
  { key: "premium", label: "权利金", min: 0.01 },
  { key: "stock", label: "到期股价", min: 0 },
];
const dollar = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

function parseCents(value, min) {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return null;
  const [whole, fraction = ""] = value.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return cents >= min * 100 && cents <= MAX_PRICE * 100 ? cents : null;
}

const formatCents = cents => dollar.format(cents / 100);

export default function OptionsPayoffPractice({ checklist = [] }) {
  const id = useId();
  const [entries, setEntries] = useState(EXAMPLE);
  const [strike, premium, stock] = FIELDS.map(({ key, min }) => parseCents(entries[key], min));
  const result = strike === null || premium === null || stock === null
    ? null
    : calculateLongOptionPayoff(entries.kind, strike, premium, stock);
  const moneyness = result && (result.value > 0 ? "价内（ITM）" : stock === strike ? "平值（ATM）" : "价外（OTM）");

  useEffect(() => {
    function restore(event) {
      if (event.persisted) setEntries(EXAMPLE);
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  function changeEntry(key, value) {
    setEntries(previous => ({ ...previous, [key]: value }));
  }

  return <aside className="sl-practice sl-options-payoff" aria-labelledby={`${id}-heading`}>
    <header className="sl-options-header">
      <h3 id={`${id}-heading`}><CourseIcon name="practice" />到期盈亏演练</h3>
      <button type="button" className="sl-options-reset" onClick={() => setEntries(EXAMPLE)}>恢复示例</button>
    </header>
    <p className="sl-options-note" id={`${id}-note`}>模拟买入 1 张虚构股票 SUN 的期权，乘数 100 股。输入单位为美元／股。</p>
    <div className="sl-options-kinds" role="group" aria-label="选择买入的合约类型">
      <button className="wt-button" type="button" aria-pressed={entries.kind === "call"} onClick={() => changeEntry("kind", "call")}>买入 Call</button>
      <button className="wt-button" type="button" aria-pressed={entries.kind === "put"} onClick={() => changeEntry("kind", "put")}>买入 Put</button>
    </div>
    <div className="sl-options-fields">
      {FIELDS.map(({ key, label, min }) => <label key={key}>
        <span>{label}</span>
        <input className="wt-input" type="number" inputMode="decimal" autoComplete="off" min={min} max={MAX_PRICE} step="0.01" value={entries[key]} aria-describedby={`${id}-note`} aria-invalid={parseCents(entries[key], min) === null || undefined} onChange={event => changeEntry(key, event.target.value)} />
      </label>)}
    </div>
    <div className="sl-options-result" role="status">
      {result ? <>
        <div className="sl-options-total">
          <span>每张到期净盈亏</span>
          <strong data-sign={Math.sign(result.pnl)}>{result.pnl > 0 ? "+" : ""}{formatCents(result.pnl)}</strong>
        </div>
        <dl className="sl-options-breakdown">
          <div><dt>到期价内外状态</dt><dd>{moneyness}</dd></div>
          <div><dt>到期合约价值</dt><dd>{formatCents(result.value)}</dd></div>
          <div><dt>减去已付权利金</dt><dd>{formatCents(result.paid)}</dd></div>
          <div><dt>到期盈亏平衡股价</dt><dd>{result.breakEven < 0 ? "无法达到" : formatCents(result.breakEven)}</dd></div>
        </dl>
      </> : <p>行权价和权利金须大于零，到期股价可为零。请填入不超过 100 万美元且最多保留两位小数的数字。</p>}
    </div>
    <p className="sl-options-note">按到期时的内在价值计算，未计交易费用。</p>
    {checklist.length > 0 && <details className="sl-mini-check">
      <summary>到期试算核对清单</summary>
      <ul>{checklist.map(item => <li key={item}>{item}</li>)}</ul>
    </details>}
  </aside>;
}
