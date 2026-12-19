import { article, brands } from '../tools/purchase-path-data.js';

// Brief route explanations, not broker availability or a replacement for the main-site tutorials.
export const STOCK_PURCHASE_LESSON = {
  id: 'stocks-buy',
  shortTitle: '购买路径',
  title: '以前怎么买，现在多了哪些入口？',
  description: '常见的美股路径是银行入金，再用券商账户下单。现在也有支持稳定币入金的证券服务，以及跟踪股票价格的代币化产品。',
  explanation: '这些路径同时存在。先看自己想持有股票、基金份额还是股票代币，再比较账户条件、入金方式和费用。',
  icon: 'order',
  checklist: ['确认买到的是证券还是代币化产品', '核对本人所在地、开户资格和服务条款', '分别核对入金、交易与退出费用'],
  purchase: {
    note: '以下是路径说明。是否可开户、支持哪些产品和资金渠道，需按本人所在地与平台当前条款核对。',
    routes: [
      {
        id: 'broker', tone: 'blue', icon: 'company', tag: '常见方式 · 银行入金', title: '券商账户买美股',
        obtained: '股票或 ETF 份额，持仓记在证券账户。',
        steps: [
          { title: '选券商、完成开户', detail: '例如盈透、嘉信；先核对资格、账户类型与交易权限。' },
          { title: '按指引入金', detail: '核对同名汇款、收款资料与币种，必要时换汇，确认可用资金。' },
          { title: '搜代码、读订单', detail: '例如 AAPL；核对产品、价格、数量和费用，成交后查看持仓。' },
        ],
        distinction: '买 QQQ 等 ETF 持有的是基金份额；买个股则持有对应公司的股票权益。',
        tutorial: { label: '看券商开户与购买教程', href: article('series/us-stock-zero-to-one') },
        source: { label: 'IBKR 开户与交易指引', href: 'https://www.interactivebrokers.com/en/accounts/welcome-individuals.php' },
      },
      {
        id: 'stablecoin', tone: 'teal', brand: 'bit', tag: '另一种入金方式 · 已有稳定币', title: '稳定币入金证券账户',
        obtained: '通过证券账户交易美股；以 BIT 的美股服务为例。',
        steps: [
          { title: '单独开通证券账户', detail: '完成证券开户与身份审核，已有加密账户不代表已经开通。' },
          { title: '核对充值与证券划转', detail: '按支持的币种和网络转入 USDT / USDC，再确认证券端可用资金。' },
          { title: '进入美股页面下单', detail: '搜索股票代码，核对订单；成交与持仓在证券账户查看。' },
        ],
        distinction: '变化在入金入口。证券服务主体、托管结构、股东权益和收费仍要逐项看清。',
        tutorial: { label: '看 BIT 开户与入金图解', href: brands.bit.href },
        source: { label: 'BIT 产品与开户说明', href: 'https://www.bit.com/helpcenter/articles/13558154' },
      },
      {
        id: 'tokenized', tone: 'purple', icon: 'fund', tag: '另一种产品 · 先看持有权利', title: '股票代币与链上产品',
        obtained: '与股票价格相关的代币化产品，具体权利取决于发行条款。',
        steps: [
          { title: '确认发行方与产品', detail: '核对对应股票、发行主体、底层资产及持有人权利。' },
          { title: '选择支持的交易渠道', detail: '核对服务地区、账户要求；使用钱包时还要核对网络和合约。' },
          { title: '核对报价和退出方式', detail: '看价差、费用、流动性，以及能否转出或赎回，再读订单。' },
        ],
        distinction: '例如 xStocks 不赋予底层股票所有权或投票权；不能把股票代币当作券商里的正股。',
        tutorial: { label: '查看链上美股与产品区别', href: '/onchain' },
        source: { label: 'xStocks 持有人权利说明', href: 'https://www.kraken.com/legal/xstocks' },
      },
    ],
  },
  links: [
    { label: '比较美股购买渠道', href: '/tools?view=paths&category=stocks', context: '直接打开工具里的美股购买路径，继续比较券商和教程。' },
    { label: '算一笔美股交易成本', href: '/tools?view=stocks', context: '拆分交易费用，使用自己的假设参数核对。' },
  ],
};

export const CRYPTO_PURCHASE_LESSON = {
  id: 'crypto-buy',
  shortTitle: '购买路径',
  title: '买 BTC、ETH，可以从哪里开始？',
  description: '交易平台现货是常见入口；已有链上资产，也可以通过钱包连接去中心化交易所兑换支持的资产。',
  explanation: '两种方式长期并存：平台负责账户记账，钱包兑换由自己确认链上交易。先认清资金放在哪里，再看如何买入和保管。',
  icon: 'order',
  checklist: ['确认使用现货交易还是钱包兑换', '核对平台服务地区或钱包所在网络', '分别计算交易费用、提币费与网络费用'],
  purchase: {
    note: '平台可交易某个币，不等于本人所在地可注册或使用该服务。入金与提币方式以账户实际支持范围为准。',
    routes: [
      {
        id: 'spot', tone: 'blue', icon: 'market', tag: '平台现货 · BTC / ETH', title: '通过交易平台买入',
        obtained: '平台账户中的现货资产余额；可否提币及支持网络另行核对。',
        steps: [
          { title: '选平台、保护账户', detail: '比较币安、OKX 等平台的适用条件，完成身份审核和安全设置。' },
          { title: '入金并确认可用余额', detail: '使用本人可用的法币或加密资产渠道；需要时从资金账户划转到交易账户。' },
          { title: '进入现货、核对成交', detail: '例如 BTC/USDT、ETH/USDT；检查未启用借币或杠杆，填价格与数量，查看成交及费用。' },
        ],
        distinction: '入金只是准备资金，现货买单成交才换成目标资产。需要自己保管时，再学习提币。',
        tutorial: { label: '看第一笔现货买卖教程', href: article('crypto/bitcoin-spot-orders') },
        source: { label: 'OKX 现货操作说明', href: 'https://www.okx.com/help/cryptocurrency-trading-app-web' },
      },
      {
        id: 'wallet', tone: 'purple', icon: 'funding', tag: '链上兑换 · 已有钱包资产', title: '通过钱包兑换',
        obtained: '所选网络上的资产，由自己的钱包控制；例如以太坊上的 ETH。',
        steps: [
          { title: '准备钱包和网络费', detail: '选择支持的网络，准备要兑换的资产，并预留该网络的 Gas。' },
          { title: '连接并核对兑换', detail: '从已核实的官方入口连接 DEX，核对代币合约、授权额度和最少收到数量。' },
          { title: '确认交易、查询到账', detail: '看清网络费后签署，在对应区块浏览器确认交易状态和钱包余额。' },
        ],
        distinction: '以太坊上的封装 BTC 等代币不等于比特币主网原生 BTC，不能仅凭简称判断资产。',
        tutorial: { label: '先看钱包准备与收发教程', href: article('crypto/metamask-setup') },
        source: { label: '以太坊官方兑换步骤', href: 'https://ethereum.org/guides/how-to-swap-tokens/' },
      },
    ],
  },
  links: [
    { label: '比较加密购买渠道', href: '/tools?view=paths&category=crypto', context: '直接打开工具里的加密购买路径，查看平台及对应教程。' },
    { label: '算现货与提币成本', href: '/tools?view=crypto', context: '分别比较成交手续费、滑点和提币费用。' },
    { label: '继续学转账与保管', href: '#crypto-wallet', context: '在本页核对网络、收款信息和钱包备份。' },
  ],
};
