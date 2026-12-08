import { useState } from "react";
import CourseIcon from "./CourseIcon.jsx";
import { formatOptionDollars } from "./options-exam-model.js";

const CONTRACT_TYPES = { call: "Call", put: "Put" };

export default function OptionsExamChain({ scenario, selectedId, onSelect, locked, groupId }) {
  const [activeExpiryId, setActiveExpiryId] = useState(scenario.expirations[0].id);
  const activeExpiry = scenario.expirations.find(expiry => expiry.id === activeExpiryId) ?? scenario.expirations[0];
  const selectedExpiry = scenario.expirations.find(expiry => expiry.contracts.some(contract => contract.id === selectedId));
  const selectedContract = selectedExpiry?.contracts.find(contract => contract.id === selectedId);
  const tableId = `${groupId}-table`;
  const headingId = `${groupId}-heading`;

  return <section className="sl-exam-chain" aria-labelledby={headingId}>
    <header className="sl-exam-chain-head">
      <h3 id={headingId}><CourseIcon name="market" />模拟期权链</h3>
      <div className="sl-exam-chain-quote">
        <span className="sl-exam-chain-tag">教学模拟 · 美元／股</span>
        <span>{scenario.symbol} 股价</span>
        <strong>{formatOptionDollars(scenario.stockCents)}</strong>
      </div>
    </header>
    <div className="sl-exam-expirations" role="group" aria-label="选择到期日">
      <span>到期日</span>
      {scenario.expirations.map(expiry => <button
        key={expiry.id}
        className="wt-button"
        type="button"
        aria-controls={tableId}
        aria-pressed={expiry.id === activeExpiry.id}
        onClick={() => setActiveExpiryId(expiry.id)}
      >{expiry.label}</button>)}
    </div>
    <div id={tableId} className="sl-exam-chain-scroll" tabIndex={0} role="region" aria-label={`${activeExpiry.label}期权报价`}>
      <table className="sl-exam-chain-table" aria-label={`${scenario.symbol} ${activeExpiry.label}合约，每股美元报价`}>
        <thead><tr>
          <th scope="col">合约</th>
          <th scope="col">行权价</th>
          <th scope="col">买价 <small>Bid</small></th>
          <th scope="col">卖价 <small>Ask</small></th>
          <th scope="col">最近成交 <small>Last</small></th>
        </tr></thead>
        <tbody>
          {activeExpiry.contracts.map(contract => {
            const selected = selectedId === contract.id;
            const kind = CONTRACT_TYPES[contract.kind];
            const strike = formatOptionDollars(contract.strikeCents);
            return <tr key={contract.id} data-selected={selected || undefined} data-kind={contract.kind}>
              <th scope="row">
                <label className="sl-exam-contract-choice">
                  <input
                    type="radio"
                    name={groupId}
                    value={contract.id}
                    aria-label={`${activeExpiry.label} ${strike} ${kind}`}
                    checked={selected}
                    disabled={locked}
                    onChange={() => onSelect(contract.id)}
                  />
                  <span>{kind}</span>
                </label>
              </th>
              <td>{strike}</td>
              <td>{formatOptionDollars(contract.bidCents)}</td>
              <td>{formatOptionDollars(contract.askCents)}</td>
              <td>{formatOptionDollars(contract.lastCents)}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <p className="sl-exam-chain-selection" role="status">
      {selectedContract ? `已选 · ${selectedExpiry.label} · ${formatOptionDollars(selectedContract.strikeCents)} ${CONTRACT_TYPES[selectedContract.kind]}` : "尚未选择合约"}
    </p>
  </section>;
}
