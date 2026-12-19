import { CRYPTO_LEARNING_META } from './learning-route-meta.js';
import { CRYPTO_PURCHASE_LESSON } from './purchase-learning-content.js';

const ARTICLES = 'https://www.wise-invest.org/articles';
const WALLET_REFERENCE = 'https://ethereum.org/wallets/';
const SECURITY_REFERENCE = 'https://ethereum.org/security/';

const SECURITY_TUTORIAL = {
  icon: 'account',
  topic: '保护交易平台账户',
  href: `${ARTICLES}/crypto/exchange-account-security`,
  label: '入金前的账户安全与恢复',
  context: '学会核对官方登录入口、启用多因素验证，提前弄清账户恢复步骤。',
};

const SPOT_TUTORIAL = {
  icon: 'order',
  topic: '读懂第一笔现货订单',
  href: `${ARTICLES}/crypto/bitcoin-spot-orders`,
  label: '第一笔现货买卖',
  context: '跟着示例读懂交易对、报价、数量、成交状态和扣费后的余额。',
};

const TRANSFER_TUTORIAL = {
  icon: 'funding',
  topic: '核对转账网络与到账',
  href: `${ARTICLES}/crypto/transfer-networks`,
  label: '第一次转币与到账检查',
  context: '分清发送方处理、链上确认和接收方记账，逐项核对网络、地址与到账记录。',
};

export const CRYPTO_LEARNING_PAGE = {
  ...CRYPTO_LEARNING_META,
  seriesHref: `${ARTICLES}/series/crypto-basics`,
  stages: [
    {
      id: 'crypto-start',
      title: '分清加密资产、网络与保管方式',
      shortTitle: '认识资产',
      description: '一行 BTC、ETH 或 USDT 余额背后，有资产、记录它的网络，以及控制这笔资产的人。',
      explanation: 'BTC 是比特币网络的原生资产，ETH 是以太坊的原生资产。USDT 是以追踪美元价值为目标的稳定币，可以在多个网络发行，各版本需要按网络和合约识别。平台内的余额由平台记账。自行保管时，钱包用私钥签署链上操作，公链上的交易可通过区块浏览器核对。',
      icon: 'stock',
      checklist: ['区分比特币网络、以太坊和各自的原生资产', '核对代币简称、所在网络和合约标识', '说清余额记录在交易平台还是区块链上'],
      links: [
        { label: 'BTC、ETH 与 USDT 入门', href: `${ARTICLES}/crypto/btc-eth-usdt`, context: '用一张资产与账户关系图，理解三类资产的角色。' },
        SECURITY_TUTORIAL,
      ],
    },
    {
      id: 'crypto-security',
      title: '确认谁能操作账户、谁能帮助恢复',
      shortTitle: '保护账户',
      description: '平台登录保护与自托管钱包备份各有用途。先识别账户类型，再讨论怎么保护和恢复。',
      explanation: '交易平台账户依靠登录与验证方式保护，具体恢复流程由平台规定。常见的自托管钱包由用户掌握私钥，许多钱包会提供恢复助记词。助记词及私钥属于机密。独立核对官方网址，遇到索取助记词、验证码或要求远程控制的消息，停止操作并从已核实的官方入口了解情况。',
      icon: 'account',
      checklist: ['独立核对访问的官方网站和账户恢复入口', '知道多因素验证保护平台登录，助记词用于恢复常见自托管钱包', '能识别索取助记词、验证码或要求远程控制的消息'],
      links: [
        { label: '以太坊安全与防骗说明', href: SECURITY_REFERENCE, context: '核对有关私钥、助记词、仿冒支持与恶意授权的安全说明。' },
      ],
    },
    CRYPTO_PURCHASE_LESSON,
    {
      id: 'crypto-trading',
      title: '分清入金、可用余额与现货交易',
      shortTitle: '理解入金',
      description: '入金记录、现货余额和买卖订单各有含义。先检查余额在哪里、何时可用，再去读订单。',
      explanation: '入金将资金或资产转到平台账户，现货买卖使用账户里可用的某种资产换取另一种。付款或转出确认、平台入账、可用余额更新是不同状态。先核对本人适用的规则与平台服务范围。课程用公开资料和示例认识这些状态。',
      icon: 'funding',
      checklist: ['指出一项入金记录的币种、金额和处理状态', '分别找到入账记录、实际到账和可用余额', '说清入金费用、换汇成本与成交费用分别发生在哪一步'],
      links: [
        { label: 'C2C 付款与到账核对', href: `${ARTICLES}/crypto/buy-usdt-p2p`, context: '了解不同订单状态、实际到账及出现异常时的核对入口。' },
        SPOT_TUTORIAL,
      ],
    },
    {
      id: 'crypto-order',
      title: '读懂交易对、订单状态与实际成本',
      shortTitle: '读懂订单',
      description: '以 BTC/USDT 为例，BTC 是交易的资产，USDT 是报价单位。',
      explanation: '现货订单提交后可能尚未成交、部分成交或全部成交。限价单允许设定价格条件，仍可能没有成交。复核时看成交均价、实际数量和手续费。若再发生提币，将平台收取的提币费用与直接在链上发送时的网络费用分别记账。',
      icon: 'order',
      checklist: ['指出交易对里被买卖的资产和报价单位', '分清挂单、部分成交、全部成交与撤单', '从示例里核对成交均价、成交量和费用币种'],
      links: [
        { label: '站内练习：拆分现货与提币成本', href: '/tools?view=crypto', context: '用示例参数分别查看滑点、手续费与提币费。' },
      ],
    },
    {
      id: 'crypto-wallet',
      title: '核对转账网络、收款信息与钱包备份',
      shortTitle: '转账与保管',
      description: '先读接收端要求，再核对发送端。把发送记录、链上状态和余额更新分开看。',
      explanation: '读取接收端的支持币种及网络，逐项核对地址和必要的备注字段（Memo 或 Tag）。有交易哈希后，可以在对应网络的区块浏览器查看链上状态。接收方仍可能需要等待确认或内部记账。已确认的转账通常无法撤回，资料不匹配时先停止操作。',
      icon: 'fund',
      checklist: ['确认两端的币种、网络、完整地址和必要备注一致', '在对应网络里辨认交易哈希与链上状态', '分清钱包恢复资料、收款地址与平台登录凭据'],
      links: [
        TRANSFER_TUTORIAL,
        { label: '钱包创建、备份与收发', href: `${ARTICLES}/crypto/metamask-setup`, context: '理解钱包如何签署操作、助记词如何用于恢复，以及需要自己保管哪些资料。' },
      ],
    },
    {
      id: 'crypto-review',
      title: '用记录复盘成本、到账与风险',
      shortTitle: '复盘与防骗',
      description: '把一次模拟操作拆成报价、成交、费用、转出和到账五项，找出差额来自哪里。',
      explanation: '给各项记录标记时间、币种和来源，核对到手数量或账户差额。报价变化、费用扣减和到账延迟需要分别解释。用真实记录核对联系人和付款指令，对保证收益、催促转账或假冒客服代为找回资金的消息保持警惕。',
      icon: 'review',
      checklist: ['从订单和收款记录分别找出成交额、费用与净到账', '给行情和记录注明时间及出处', '知道哪些信息可以核对，哪些凭据需要保密'],
      links: [
        { label: '站内练习：查看加密资产行情', href: '/crypto?view=market', context: '用行情页观察报价时间、涨跌幅和市场规模，练习区分数据与判断。' },
        { label: 'FTC 加密资产防骗说明', href: 'https://consumer.ftc.gov/articles/what-know-about-cryptocurrency-scams', context: '认识假冒投资平台、冒充客服及要求用加密资产付款的常见骗局。' },
      ],
    },
  ],
  course: {
    theme: 'crypto',
    heroSrc: '/wiseticks/learning/crypto-course-hero.webp',
    routeHeading: '你的加密资产学习路线',
    intro: {
      heading: '先分清三种对象',
      description: '资产决定你持有什么，网络决定交易如何记录，保管方式决定谁能发起操作。',
      terms: [
        { icon: 'stock', label: '加密资产', detail: 'BTC、ETH、USDT 各有自己的用途、价格风险及发行方式。相同简称的代币也需要核对具体身份。' },
        { icon: 'market', label: '区块链网络', detail: '链上交易由选定网络验证并记录。核对转账时，要用对应网络的交易记录。' },
        { icon: 'fund', label: '资产保管', detail: '平台账户与自托管钱包的控制和恢复方式各有不同。先弄清谁持有能签署交易的私钥。' },
      ],
    },
    approach: {
      heading: '从看币价，到看懂资产怎么进出',
      intro: '一张涨跌榜能告诉你价格变了多少。理解一笔操作，还需要核对账户、订单、费用和实际到账。',
      earlier: {
        title: '常见的起点',
        steps: ['看热门币种', '只盯买入报价', '凭页面提示判断到账'],
        summary: '只记价格和订单状态，容易混淆平台余额、链上记录与实际可用资金。',
      },
      current: {
        title: '在 WiseTicks 的学习路线',
        steps: ['认识资产和账户', '核对订单与费用', '读链上记录并复盘'],
        summary: '练习后能解释余额在哪里、费用怎样影响到账，以及遇到异常时先查哪一条记录。',
      },
    },
    practice: {
      heading: '分清钱包的三项信息',
      question: '接收一笔链上资产时，可以向发送方提供哪项钱包信息？',
      fields: [
        { label: '恢复钱包', value: '钱包助记词' },
        { label: '接收资产', value: '对应网络的收款地址' },
        { label: '签署交易', value: '账户私钥' },
      ],
      correctIndex: 1,
      feedback: '向发送方提供收款地址并告知正确的网络，接收方要求备注时也要核对。助记词与私钥可以控制资产，必须保密。',
      sourceHref: WALLET_REFERENCE,
      sourceLabel: '查看以太坊钱包说明',
    },
    followUp: {
      id: 'crypto-practice',
      heading: '从 0 到 1 练习加密操作',
      description: '学完站内基础课，接下来到 Wise Invest 看完整教程。沿着账户保护、现货订单和转账查账三个主题对照练习，也可以直接打开想深入的一步。',
      action: '前往 Wise Invest 查看完整系列',
      coverSrc: '/wiseticks/learning/crypto-basics.webp',
      tutorials: [SECURITY_TUTORIAL, SPOT_TUTORIAL, TRANSFER_TUTORIAL],
    },
  },
};
