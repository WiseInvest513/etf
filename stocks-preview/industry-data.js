// Curated structured records from Wise CHAIN; original disclosure dates retained.
// Sources: lib/data/industry-intelligence.ts and storage-scene-data.ts. No article bodies.
export const AI_STAGES = [
  {
    "id": "demand",
    "index": "01",
    "title": "资本开支与真实需求",
    "shortTitle": "CAPEX",
    "description": "云厂、模型公司与企业客户先决定花多少钱、买多少容量，以及这些容量最终由谁使用。",
    "question": "钱从哪里来，订单是否真的存在？",
    "bottleneck": "CAPEX 增长必须被云收入、使用量和商业化回报消化。",
    "products": [
      "云厂 CAPEX",
      "GPU / TPU 容量",
      "模型训练与推理需求"
    ],
    "symbols": [
      "GOOGL",
      "MSFT",
      "AMZN",
      "META",
      "ORCL"
    ]
  },
  {
    "id": "materials",
    "index": "02",
    "title": "材料与半导体设备",
    "shortTitle": "沙子到晶圆",
    "description": "硅晶圆、光刻胶、工艺材料和制造设备把设计变成具有良率的先进节点晶圆。",
    "question": "先进芯片为什么不是有设计图就能生产？",
    "bottleneck": "纯度、客户认证、设备交付和制程良率决定扩产速度。",
    "products": [
      "300mm 硅晶圆",
      "EUV 光刻",
      "沉积 / 刻蚀",
      "良率检测"
    ],
    "symbols": [
      "ENTG",
      "ASML",
      "AMAT",
      "KLAC"
    ]
  },
  {
    "id": "compute",
    "index": "03",
    "title": "芯片设计、HBM 与存储",
    "shortTitle": "算力与内存",
    "description": "GPU / ASIC 的架构选择与 HBM、服务器 DRAM、SSD 产品方案共同决定系统性能；它们仍需晶圆制造、封装与测试才能成为可交付模块。",
    "question": "算力、带宽和数据容量，谁先成为瓶颈？",
    "bottleneck": "GPU 交付、HBM 良率与传统存储周期需要同时观察。",
    "products": [
      "GPU / ASIC",
      "HBM",
      "服务器 DRAM",
      "企业级 SSD"
    ],
    "symbols": [
      "NVDA",
      "AMD",
      "AVGO",
      "MRVL",
      "MU"
    ]
  },
  {
    "id": "integration",
    "index": "04",
    "title": "晶圆代工与先进封装",
    "shortTitle": "制造与封装",
    "description": "先进制程完成计算 Die，CoWoS、ABF 基板和测试再把计算芯片与 HBM 组合成可交付模块。",
    "question": "晶圆做好以后，为什么芯片仍可能交不出来？",
    "bottleneck": "先进封装产能、基板、良率和测试可能卡在晶圆之后。",
    "products": [
      "先进制程",
      "CoWoS / 2.5D",
      "ABF 基板",
      "封装测试"
    ],
    "symbols": [
      "TSM"
    ]
  },
  {
    "id": "network",
    "index": "05",
    "title": "网络与光互联",
    "shortTitle": "连接成集群",
    "description": "交换芯片、SerDes、NIC、光器件和 800G / 1.6T 模块让成千上万颗加速器协同工作。",
    "question": "GPU 都在，为什么集群仍会彼此等待？",
    "bottleneck": "交换容量、光源良率、模块升级与网络软件需要同步。",
    "products": [
      "交换芯片",
      "SerDes / DSP",
      "800G / 1.6T",
      "CPO"
    ],
    "symbols": [
      "AVGO",
      "MRVL",
      "ANET",
      "COHR",
      "LITE"
    ]
  },
  {
    "id": "facility",
    "index": "06",
    "title": "服务器、液冷与电力",
    "shortTitle": "上线运行",
    "description": "服务器、机架、液冷、UPS、配电和可用机房把零部件变成真正通电、联网并可交付的容量。",
    "question": "芯片买到了，为什么数据中心还开不了机？",
    "bottleneck": "机架功率密度、变压器、并网和 Time-to-Power 决定上线时间。",
    "products": [
      "AI 服务器",
      "机架级系统",
      "液冷",
      "UPS / PDU",
      "托管容量"
    ],
    "symbols": [
      "SMCI",
      "DELL",
      "VRT",
      "ETN"
    ]
  },
  {
    "id": "application",
    "index": "07",
    "title": "云、数据、Agent 与 ROI",
    "shortTitle": "应用与回报",
    "description": "云服务、企业数据、Agent 和软件工作流把基础设施转成收入、效率与更好的用户体验。",
    "question": "花出去的钱，最后靠什么赚回来？",
    "bottleneck": "使用量、ARPU、客户留存和现金流必须覆盖折旧与运营成本。",
    "products": [
      "AI 云服务",
      "企业数据平台",
      "Agent 工作流",
      "商业化 ROI"
    ],
    "symbols": [
      "MSFT",
      "AMZN",
      "GOOGL",
      "ORCL",
      "SNOW",
      "PLTR",
      "NOW"
    ]
  }
];
export const STORAGE_PRODUCTS = [
  {
    "id": "hbm",
    "label": "HBM",
    "kicker": "GPU 身边的高速工作区",
    "retention": "断电后消失",
    "summary": "HBM 把多层 DRAM Die 垂直堆叠，并通过超宽接口紧贴 GPU 或 ASIC，优先解决带宽而不是长期保存。",
    "systemRole": "训练与推理时，把模型参数和中间结果高速送入加速器。",
    "bottleneck": "堆叠良率、客户认证、先进封装与单卡容量同步决定可交付量。",
    "path": "材料与设备 → HBM Die → 堆叠与 CoWoS → GPU / ASIC → AI 云",
    "symbols": [
      "MU",
      "TSM",
      "NVDA",
      "AMD",
      "AVGO",
      "SMCI",
      "AMZN"
    ]
  },
  {
    "id": "dram",
    "label": "DRAM",
    "kicker": "CPU 与服务器的运行内存",
    "retention": "断电后消失",
    "summary": "DRAM 为 CPU、数据库和系统进程提供大容量工作区，在访问速度、容量和成本之间取得平衡。",
    "systemRole": "承载操作系统、数据库缓存、CPU 工作集和数据预处理。",
    "bottleneck": "原厂产能配置、模组验证、接口速率与供给纪律共同影响价格和交付。",
    "path": "材料与设备 → DRAM Die → 接口与 DIMM → 服务器 → 云与数据库",
    "symbols": [
      "MU",
      "RMBS",
      "SMCI",
      "DELL",
      "HPE",
      "AMZN",
      "MSFT",
      "ORCL"
    ]
  },
  {
    "id": "nand",
    "label": "NAND / SSD",
    "kicker": "模型与数据的持久化仓库",
    "retention": "断电后保留",
    "summary": "NAND 以更低的单位容量成本长期保存数据；加入控制器、固件与接口后，才成为服务器可以可靠使用的 SSD。",
    "systemRole": "保存训练数据、模型文件、Checkpoint、日志与企业持久化数据。",
    "bottleneck": "3D 层数、刻蚀良率、控制器固件、耐久性和库存周期决定产品价值。",
    "path": "3D NAND → 控制器与固件 → 企业 SSD / 全闪存 → 云与数据平台",
    "symbols": [
      "SNDK",
      "MU",
      "SIMO",
      "MRVL",
      "PSTG",
      "NTAP",
      "DELL",
      "AMZN",
      "SNOW",
      "MDB",
      "DDOG"
    ]
  },
  {
    "id": "nor",
    "label": "NOR",
    "kicker": "服务器上电时的第一段代码",
    "retention": "断电后保留",
    "summary": "NOR 保存 BIOS、BMC 与控制器固件，容量不大，却必须在上电第一刻可靠读取并支持长期供货。",
    "systemRole": "完成服务器启动、硬件初始化、带外管理与控制器固件加载。",
    "bottleneck": "可靠性、长期认证、成熟制程供给与固件兼容性比单纯容量更重要。",
    "path": "NOR Flash → BIOS / BMC / 控制器固件 → 服务器启动 → 云可靠运行",
    "symbols": [
      "MRVL",
      "SMCI",
      "DELL",
      "HPE",
      "AMZN",
      "MSFT",
      "ORCL"
    ]
  }
];
export const INDUSTRY_RELATIONS = [
  {
    "id": "micron-to-nvidia-hbm3e",
    "fromCompanyId": "micron",
    "toCompanyId": "nvidia",
    "type": "supplies",
    "label": "产品采用",
    "product": "HBM3E → NVIDIA H200",
    "evidenceId": "micron-hbm3e-nvidia",
    "from": "MU",
    "to": "NVDA",
    "evidence": {
      "id": "micron-hbm3e-nvidia",
      "title": "Micron Commences Volume Production of HBM3E",
      "publisher": "Micron Investor Relations",
      "date": "2024-02-26",
      "url": "https://investors.micron.com/news/press-release/2024/Micron-Commences-Volume-Production-of-Industry-Leading-HBM3E-Solution-to-Accelerate-the-Growth-of-AI-02-26-2024/default.aspx",
      "level": "verified",
      "note": "美光披露其 HBM3E 用于 NVIDIA H200，属于公司明确确认的产品关系。"
    }
  },
  {
    "id": "tsmc-to-nvidia-3dfabric",
    "fromCompanyId": "tsmc",
    "toCompanyId": "nvidia",
    "type": "manufactures",
    "label": "制造与先进封装",
    "product": "先进制程与 3DFabric",
    "evidenceId": "tsmc-3dfabric-nvidia",
    "from": "TSM",
    "to": "NVDA",
    "evidence": {
      "id": "tsmc-3dfabric-nvidia",
      "title": "TSMC 3DFabric Alliance",
      "publisher": "TSMC",
      "date": "2022-11-08",
      "url": "https://www.tsmc.com/english/news-events/blog-article-20221108",
      "level": "verified",
      "note": "台积电在 3DFabric 生态介绍中列举 NVIDIA 高性能 GPU 对先进封装技术的采用。"
    }
  },
  {
    "id": "supermicro-integrates-nvidia-blackwell",
    "fromCompanyId": "supermicro",
    "toCompanyId": "nvidia",
    "type": "integrates",
    "label": "系统集成",
    "product": "AI 服务器 / 机架集成 Blackwell GPU",
    "evidenceId": "supermicro-blackwell",
    "from": "SMCI",
    "to": "NVDA",
    "evidence": {
      "id": "supermicro-blackwell",
      "title": "Supermicro NVIDIA Blackwell Systems",
      "publisher": "Supermicro",
      "date": "2024-03-19",
      "url": "https://www.supermicro.com/en/pressreleases/supermicro-grows-ai-optimized-product-portfolio-new-generation-systems-and-rack",
      "level": "verified",
      "note": "Supermicro 公布基于 NVIDIA Blackwell 的服务器与机架系统，说明芯片如何进入整机交付。"
    }
  },
  {
    "id": "nvidia-to-microsoft-gb200-ga",
    "fromCompanyId": "nvidia",
    "toCompanyId": "microsoft",
    "type": "supplies",
    "label": "云实例上线",
    "product": "Azure ND GB200 V6 / GB200 NVL72",
    "evidenceId": "microsoft-nvidia-gb200-ga-2025",
    "from": "NVDA",
    "to": "MSFT",
    "evidence": {
      "id": "microsoft-nvidia-gb200-ga-2025",
      "title": "Microsoft and NVIDIA accelerate AI development and performance",
      "publisher": "Microsoft Azure Blog",
      "date": "2025-03-18",
      "url": "https://azure.microsoft.com/en-us/blog/microsoft-and-nvidia-accelerate-ai-development-and-performance/",
      "level": "verified",
      "note": "Azure 宣布 ND GB200 V6（NVIDIA GB200 NVL72）正式可用，确认 Blackwell 平台进入 Azure AI 基础设施组合。"
    }
  },
  {
    "id": "amd-to-microsoft-openai-workloads",
    "fromCompanyId": "amd",
    "toCompanyId": "microsoft",
    "type": "supplies",
    "label": "公开披露的工作负载采用",
    "product": "MI300X 支撑部分 Azure OpenAI 工作负载",
    "evidenceId": "amd-microsoft-mi300x-ga-2024",
    "from": "AMD",
    "to": "MSFT",
    "evidence": {
      "id": "amd-microsoft-mi300x-ga-2024",
      "title": "AMD Instinct MI300X Accelerators Power Microsoft Azure OpenAI Service Workloads",
      "publisher": "AMD Newsroom",
      "date": "2024-05-21",
      "url": "https://www.amd.com/en/newsroom/press-releases/2024-5-21-amd-instinct-mi300x-accelerators-power-microsoft-a.html",
      "level": "verified",
      "note": "AMD 披露 MI300X 支撑 Azure OpenAI 部分工作负载，且 ND MI300X V5 正式可用。"
    }
  },
  {
    "id": "dell-integrates-nvidia-ai-factory",
    "fromCompanyId": "dell",
    "toCompanyId": "nvidia",
    "type": "integrates",
    "label": "系统集成",
    "product": "Dell AI Factory / PowerEdge + Blackwell",
    "evidenceId": "dell-nvidia-ai-factory-2024",
    "from": "DELL",
    "to": "NVDA",
    "evidence": {
      "id": "dell-nvidia-ai-factory-2024",
      "title": "Dell Offers Complete NVIDIA-Powered AI Factory Solutions",
      "publisher": "Dell Technologies Investor Relations",
      "date": "2024-03-18",
      "url": "https://investors.delltechnologies.com/news-events/press-releases/detail/163/dell-offers-complete-nvidia-powered-ai-factory-solutions-to-help-global-enterprises-accelerate-ai-adoption",
      "level": "verified",
      "note": "Dell 宣布 AI Factory with NVIDIA，PowerEdge 将支持 Blackwell B200/B100 与 GB200 NVL72 机架方案。"
    }
  },
  {
    "id": "arista-integrates-nvidia-ai-networking",
    "fromCompanyId": "arista",
    "toCompanyId": "nvidia",
    "type": "integrates",
    "label": "网络协同",
    "product": "AI 数据中心交换机与 NVIDIA NIC/服务器协同",
    "evidenceId": "arista-nvidia-ai-2024",
    "from": "ANET",
    "to": "NVDA",
    "evidence": {
      "id": "arista-nvidia-ai-2024",
      "title": "Arista Delivers Holistic AI Solutions in Collaboration with NVIDIA",
      "publisher": "Arista Networks Investor Relations",
      "date": "2024-05-29",
      "url": "https://investors.arista.com/Communications/Press-Releases-and-Events/Press-Release-Detail/2024/Arista-Delivers-Holistic-AI-Solutions-in-Collaboration-with-NVIDIA/default.aspx",
      "level": "verified",
      "note": "Arista 宣布与 NVIDIA 协作提供 AI 数据中心整体方案（交换机与 NVIDIA NIC/服务器协同管理）。属网络协同，不等于单一交换机份额。"
    }
  },
  {
    "id": "vertiv-integrates-nvidia-gb200-facility",
    "fromCompanyId": "vertiv",
    "toCompanyId": "nvidia",
    "type": "integrates",
    "label": "供电与液冷参考架构",
    "product": "GB200 NVL72 电力 / 液冷蓝图",
    "evidenceId": "vertiv-nvidia-gb200-2024",
    "from": "VRT",
    "to": "NVDA",
    "evidence": {
      "id": "vertiv-nvidia-gb200-2024",
      "title": "Vertiv codevelops with NVIDIA complete power and cooling blueprint for NVIDIA GB200 NVL72",
      "publisher": "Vertiv",
      "date": "2024-10-15",
      "url": "https://www.vertiv.com/en-us/about/news-and-events/corporate-news/vertiv-codevelops-with-nvidia-complete-power-and-cooling-blueprint-for--nvidia-gb200-nvl72-platform/",
      "level": "verified",
      "note": "Vertiv 与 NVIDIA 共同发布 GB200 NVL72 供电与液冷参考架构；确认设施层协作，非财务订单披露。"
    }
  },
  {
    "id": "nvidia-to-aws-p5",
    "fromCompanyId": "nvidia",
    "toCompanyId": "aws",
    "type": "supplies",
    "label": "云实例部署",
    "product": "Amazon EC2 P5 ← NVIDIA H100",
    "evidenceId": "aws-nvidia-p5-2023",
    "from": "NVDA",
    "to": "AMZN",
    "evidence": {
      "id": "aws-nvidia-p5-2023",
      "title": "New – Amazon EC2 P5 Instances Powered by NVIDIA H100 Tensor Core GPUs",
      "publisher": "AWS News Blog",
      "date": "2023-07-26",
      "url": "https://aws.amazon.com/blogs/aws/new-amazon-ec2-p5-instances-powered-by-nvidia-h100-tensor-core-gpus-for-accelerating-generative-ai-and-hpc-applications/",
      "level": "verified",
      "note": "AWS 宣布 EC2 P5 实例采用 NVIDIA H100；确认云厂 GPU 实例产品关系。"
    }
  }
];
