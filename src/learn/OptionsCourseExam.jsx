import { useEffect, useId, useRef, useState } from 'react';
import CourseIcon from './CourseIcon.jsx';
import OptionsExamChain from './OptionsExamChain.jsx';
import { findExamContract, formatOptionDollars, gradeOptionsExam, parseExamAmount } from './options-exam-model.js';
import { STANDARD_STOCK_OPTION_SHARES } from './options-payoff-model.js';
import './options-exam.css';

const AMOUNT_FIELDS = [
  { id: 'cost', label: '开仓支出（美元／张）' },
  { id: 'pnl', label: '到期净盈亏（美元／张）' },
  { id: 'breakEven', label: '到期回本股价（美元／股）' },
];

const EMPTY_ANSWERS = { cost: '', pnl: '', breakEven: '' };
const toDollars = formatOptionDollars;

function contractName({ expirationLabel, kind, strikeCents }) {
  return `${expirationLabel} · ${toDollars(strikeCents)} ${kind === 'call' ? 'Call' : 'Put'}`;
}

function ExamReview({ scenario, contract, review, headingRef, onRestart, onNext }) {
  const { payoff, intrinsicPerShare } = review;
  const target = findExamContract(scenario, scenario.targetId);
  const correct = [review.contractCorrect, review.costCorrect, review.pnlCorrect, review.breakEvenCorrect, review.decisionCorrect];
  const correctCount = correct.filter(Boolean).length;

  return <section className="sl-exam-feedback" aria-labelledby="options-exam-review">
    <h3 id="options-exam-review" ref={headingRef} tabIndex={-1}>答题解析 · {correctCount} / {correct.length} 项正确</h3>
    <p>数字按你选的合约核对，到期处理按情景要求的合约判断。</p>
    <ol className="sl-exam-review">
      <li data-correct={review.contractCorrect}>
        <strong>{review.contractCorrect ? '正确' : '需复核'} · 合约选择</strong>
        <p>应选 {contractName(target)}。{scenario.contractReason}</p>
      </li>
      <li data-correct={review.costCorrect}>
        <strong>{review.costCorrect ? '正确' : '需复核'} · 开仓支出 {toDollars(payoff.paid)}</strong>
        <p>题设按选中合约的卖价成交，{toDollars(contract.askCents)} × {STANDARD_STOCK_OPTION_SHARES} 股。买价是市场愿意买入的报价，最近成交价来自上一笔成交，两者都不能替代你的实际成交价。</p>
      </li>
      <li data-correct={review.pnlCorrect}>
        <strong>{review.pnlCorrect ? '正确' : '需复核'} · 到期净盈亏 {toDollars(payoff.pnl)}</strong>
        <p>到期内在价值是每股 {toDollars(intrinsicPerShare)}，每张 {toDollars(payoff.value)}。扣除已付权利金 {toDollars(payoff.paid)} 后得到净盈亏。若到期内在价值为零，期权头寸亏掉整笔权利金。</p>
      </li>
      <li data-correct={review.breakEvenCorrect}>
        <strong>{review.breakEvenCorrect ? '正确' : '需复核'} · 到期回本股价 {toDollars(payoff.breakEven)}</strong>
        <p>{contract.kind === 'call' ? 'Call 的行权价加每股权利金' : 'Put 的行权价减每股权利金'}，即 {toDollars(contract.strikeCents)} {contract.kind === 'call' ? '+' : '−'} {toDollars(contract.askCents)}。这条回本线按持有到期计算。</p>
      </li>
      <li data-correct={review.decisionCorrect}>
        <strong>{review.decisionCorrect ? '正确' : '需复核'} · 到期处理</strong>
        <p>{scenario.decisionReason}</p>
      </li>
    </ol>
    <div className="sl-exam-actions">
      <button className="wt-button" type="button" onClick={onRestart}>重做这个情景</button>
      <button className="learn-button sl-answer" type="button" onClick={onNext}>练另一个情景</button>
    </div>
  </section>;
}

function ExamAttempt({ scenario, onRestart, onNext }) {
  const groupId = useId();
  const headingRef = useRef(null);
  const [selectedId, setSelectedId] = useState('');
  const [amounts, setAmounts] = useState(EMPTY_ANSWERS);
  const [decision, setDecision] = useState('');
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const [review, setReview] = useState(null);
  const contract = findExamContract(scenario, selectedId);
  const invalidFields = AMOUNT_FIELDS.filter(({ id }) => parseExamAmount(amounts[id]) === null);
  const error = !contract ? '请先在期权链选一张合约。' : invalidFields.length ? '请填完三项金额，最多保留两位小数。' : !decision ? '请选择一种到期处理方式。' : '';

  function submit(event) {
    event.preventDefault();
    if (review) return;
    if (error) {
      setAttemptedSubmit(true);
      return;
    }
    setReview(gradeOptionsExam(scenario, contract, { ...amounts, decision }));
  }

  useEffect(() => {
    if (review) {
      headingRef.current?.focus({ preventScroll: true });
      headingRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [review]);

  return <>
    <div className="sl-exam-situation">
      <h3>{scenario.heading}</h3>
      <p>{scenario.situation}</p>
    </div>
    <form className="sl-exam-form" onSubmit={submit}>
      <OptionsExamChain scenario={scenario} selectedId={selectedId} onSelect={setSelectedId} locked={Boolean(review)} groupId={groupId} />
      <fieldset className="sl-exam-answers" aria-describedby={`${groupId}-assumptions`}>
        <legend>算这张合约的盈亏</legend>
        <p id={`${groupId}-assumptions`}>假设按卖价买入你选中的合约 1 张，持有到期时股价为 <strong>{toDollars(scenario.expiryStockCents)}</strong>。每张 {STANDARD_STOCK_OPTION_SHARES} 股，忽略费用，只算期权这笔账。亏损填负数。</p>
        <div className="sl-exam-amounts">
          {AMOUNT_FIELDS.map(({ id, label }) => <label key={id}>
            <span>{label}</span>
            <input className="wt-input" type="text" inputMode={id === 'pnl' ? 'text' : 'decimal'} maxLength={12} autoComplete="off" spellCheck={false}
              value={amounts[id]} aria-invalid={attemptedSubmit && invalidFields.some(field => field.id === id) || undefined}
              readOnly={Boolean(review)} onChange={event => setAmounts({ ...amounts, [id]: event.target.value })} />
          </label>)}
        </div>
      </fieldset>
      <fieldset className="sl-exam-decision" aria-describedby={`${groupId}-expiry`} disabled={Boolean(review)}>
        <legend>判断到期怎么处理</legend>
        <p id={`${groupId}-expiry`}>以下按符合情景要求的合约判断。{scenario.decision}</p>
        {scenario.choices.map(({ id, label }) => <label key={id} className="sl-exam-choice">
          <input type="radio" name={`${groupId}-decision`} checked={decision === id} onChange={() => setDecision(id)} />
          <span>{label}</span>
        </label>)}
      </fieldset>
      {!review && <div className="sl-exam-actions">
        <button className="learn-button sl-answer" type="submit">提交答案，查看解析</button>
        {attemptedSubmit && error && <p role="status">{error}</p>}
      </div>}
    </form>
    {review && <ExamReview scenario={scenario} contract={contract} review={review} headingRef={headingRef} onRestart={onRestart} onNext={onNext} />}
  </>;
}

export default function OptionsCourseExam({ exam }) {
  const [caseIndex, setCaseIndex] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const headingRef = useRef(null);
  const scenario = exam.cases[caseIndex];

  useEffect(() => {
    function clearRestoredAttempt(event) {
      if (event.persisted) {
        setCaseIndex(0);
        setAttempt(value => value + 1);
      }
    }
    window.addEventListener('pageshow', clearRestoredAttempt);
    return () => window.removeEventListener('pageshow', clearRestoredAttempt);
  }, []);

  function restart() {
    setAttempt(value => value + 1);
    headingRef.current?.focus();
  }

  function nextCase() {
    setCaseIndex(value => (value + 1) % exam.cases.length);
    headingRef.current?.focus();
  }

  return <section className="sl-exam" id={exam.id} tabIndex={-1} aria-labelledby={`${exam.id}-heading`}>
    <header className="sl-exam-intro">
      <h2 id={`${exam.id}-heading`} ref={headingRef} tabIndex={-1}>
        <span className="sl-chapter-icon"><CourseIcon name="review" /></span>{exam.heading}
      </h2>
      <p>{exam.description}</p>
    </header>
    <div className="sl-exam-cases" role="group" aria-label="选择结课情景">
      {exam.cases.map(({ id, label }, index) => <button className="wt-button" key={id} type="button" aria-pressed={caseIndex === index}
        onClick={() => setCaseIndex(index)}>{label}</button>)}
    </div>
    <ExamAttempt key={`${scenario.id}-${attempt}`} scenario={scenario} onRestart={restart} onNext={nextCase} />
  </section>;
}
