// Original issuer assets, unchanged. Match by market and offering ID to avoid ticker reuse.
// KACQU is a separate SPAC. Its prospectus contains no logo, so it keeps the text fallback.
export const verifiedLogos = {
  // SEC EDGAR 424B4 · https://www.sec.gov/Archives/edgar/data/1973276/0001493152-26-057152.txt
  'us:sec-0001493152-26-057152': '/ipo-logos/LIS.jpeg',
  // https://www.alkaidsemi.com/favicon.ico · https://www.kunlunchem.com.cn/88.png
  'hk:09875': '/ipo-logos/09875.ico',
  'hk:03917': '/ipo-logos/03917.png',
  // SpaceX official store · https://shop.spacex.com/
  // https://shop.spacex.com/cdn/shop/files/X_favicon_3_32x32.png?v=1669158344
  'us:377538-118108': '/ipo-logos/SPCX.png',
  // SK hynix newsroom · https://news.skhynix.com/en/
  // https://news.skhynix.com/en/wp-content/themes/skhynix/assets/images/ico_favi_bg_white.png
  'us:1391441-118480': '/ipo-logos/SKHY.png',
  // Medline 424B4 · https://www.sec.gov/Archives/edgar/data/2046386/000119312525323742/d77351d424b4.htm
  // https://www.sec.gov/Archives/edgar/data/2046386/000119312525323742/g77351g01g01.jpg
  'us:1354306-115816': '/ipo-logos/MDLN.jpg',
  // Circle · https://www.circle.com/
  // https://cdn.prod.website-files.com/67116d0daddc92483c812e88/683f238c7540ce089af2ff6f_Favicon32x32.png
  'us:1172229-113504': '/ipo-logos/CRCL.png',
  // Figma · https://www.figma.com/
  // https://static.figma.com/app/icon/2/icon-128.png
  'us:909453-114471': '/ipo-logos/FIG.png',
  // 苏州猎奇智能设备股份有限公司 · https://www.suzhoulieqi.com/
  // https://static.cninfo.com.cn/finalpage/2026-12-02/1225700534.PDF#page=47
  // https://cdn.myxypt.com/8c780cf3/26/12/2ae4ab46dc08a7e8a3d8ef4e1d85fc368ecd6dee.png
  'cn:301661': '/ipo-logos/301661.png',
};
