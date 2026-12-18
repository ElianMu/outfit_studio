// Wardrobe taxonomy: group → parent → category, and the outfit slot each category fills.
export type Group = "clothing" | "footwear" | "jewelry" | "accessories" | "bags" | "fragrance";
export type Slot =
  | "inner" | "top" | "outer" | "set" | "bottom" | "shoes" | "socks" | "belt" | "bag" | "tie" | "pocket"
  | "scarf" | "hat" | "glasses" | "gloves" | "neck" | "ear" | "ear2" | "ring" | "ring2" | "wrist" | "bangle"
  | "watch" | "brooch" | "cuff" | "waistchain" | "anklet" | "hair" | "scent" | "none";

export interface Cat { k: string; n: string; en: string; g: Group; p: string; slot: Slot }

const L = (g: Group, p: string, slot: Slot, rows: [string, string, string][]): Cat[] =>
  rows.map(([k, n, en]) => ({ k, n, en, g, p, slot }));

export const GROUPS: { k: Group; n: string; en: string }[] = [
  { k: "clothing", n: "服装", en: "Clothing" },
  { k: "footwear", n: "鞋履", en: "Footwear" },
  { k: "jewelry", n: "珠宝首饰", en: "Jewelry" },
  { k: "accessories", n: "配饰", en: "Accessories" },
  { k: "bags", n: "包袋", en: "Bags" },
  { k: "fragrance", n: "香氛", en: "Fragrance" },
];

export const CATS: Cat[] = [
  ...L("clothing", "上衣", "top", [["tee", "T恤", "T-shirt"], ["polo", "Polo衫", "Polo"], ["shirt", "衬衫", "Shirt"], ["tank", "背心", "Tank"], ["hoodie", "卫衣", "Hoodie"], ["knit", "针织衫/毛衣", "Knitwear"], ["top", "其他上衣", "Top"]]),
  ...L("clothing", "西装", "outer", [["blazer", "休闲西装", "Blazer"], ["suitjacket", "正装西装外套", "Suit jacket"]]),
  ...L("clothing", "外套", "outer", [["jacket", "夹克", "Jacket"], ["leather", "皮衣", "Leather jacket"], ["denimjacket", "牛仔外套", "Denim jacket"], ["bomber", "飞行员夹克", "Bomber"], ["outer", "其他外套", "Outerwear"]]),
  ...L("clothing", "大衣", "outer", [["coat", "羊毛/羊绒大衣", "Coat"], ["trench", "风衣", "Trench"], ["duffle", "牛角扣大衣", "Duffle coat"]]),
  ...L("clothing", "保暖服装", "outer", [["down", "羽绒服/棉服", "Down jacket"]]),
  ...L("clothing", "保暖服装", "inner", [["thermal", "保暖内搭", "Base layer"]]),
  ...L("clothing", "裤装", "bottom", [["trousers", "西裤", "Trousers"], ["jeans", "牛仔裤", "Jeans"], ["wideleg", "阔腿裤", "Wide-leg"], ["flare", "微喇裤", "Flare"], ["pants", "休闲裤", "Chinos"], ["shorts", "短裤", "Shorts"]]),
  ...L("clothing", "套装", "set", [["suit", "西装套装", "Suit"], ["casualset", "休闲套装", "Co-ord"], ["tracksuit", "运动套装", "Tracksuit"]]),
  ...L("clothing", "其他", "bottom", [["skirt", "裙装", "Skirt"]]),
  ...L("clothing", "其他", "set", [["dress", "连衣裙", "Dress"], ["jumpsuit", "连体服", "Jumpsuit"]]),
  ...L("clothing", "其他", "none", [["homewear", "家居服", "Loungewear"]]),
  ...L("footwear", "鞋履", "shoes", [["chelsea", "切尔西靴", "Chelsea boots"], ["martin", "马丁靴", "Combat boots"], ["tallboots", "高筒靴", "Tall boots"], ["derby", "德比鞋", "Derby"], ["oxford", "牛津鞋", "Oxford"], ["loafer", "乐福鞋", "Loafer"], ["pointed", "尖头皮鞋", "Pointed shoes"], ["sneakers", "运动鞋", "Sneakers"], ["shoes", "板鞋", "Court shoes"], ["sandals", "凉鞋", "Sandals"], ["slippers", "拖鞋", "Slides"]]),
  ...L("jewelry", "耳饰", "ear", [["studs", "耳钉", "Studs"], ["earrings", "耳环", "Earrings"], ["earclip", "耳夹", "Ear clips"]]),
  ...L("jewelry", "耳饰", "ear2", [["earcuff", "耳骨夹", "Ear cuff"]]),
  ...L("jewelry", "项链", "neck", [["necklace", "项链", "Necklace"], ["pendant", "吊坠", "Pendant"]]),
  ...L("jewelry", "戒指", "ring", [["ring", "戒指", "Ring"]]),
  ...L("jewelry", "戒指", "ring2", [["pinky", "尾戒", "Pinky ring"]]),
  ...L("jewelry", "手饰", "wrist", [["bracelet", "手链", "Bracelet"]]),
  ...L("jewelry", "手饰", "bangle", [["bangle", "手镯", "Bangle"]]),
  ...L("jewelry", "其他首饰", "brooch", [["brooch", "胸针", "Brooch"], ["lapelpin", "领针", "Lapel pin"]]),
  ...L("jewelry", "其他首饰", "cuff", [["cufflinks", "袖扣", "Cufflinks"]]),
  ...L("jewelry", "其他首饰", "waistchain", [["waistchain", "腰链", "Waist chain"]]),
  ...L("jewelry", "其他首饰", "anklet", [["anklet", "脚链", "Anklet"]]),
  ...L("accessories", "腰部", "belt", [["belt", "皮带", "Belt"], ["cummerbund", "腰封", "Cummerbund"]]),
  ...L("accessories", "颈部", "scarf", [["silkscarf", "丝巾", "Silk scarf"], ["scarf", "围巾", "Scarf"]]),
  ...L("accessories", "颈部", "tie", [["tie", "领带", "Tie"], ["bowtie", "领结", "Bow tie"]]),
  ...L("accessories", "颈部", "pocket", [["pocketsquare", "口袋巾", "Pocket square"]]),
  ...L("accessories", "头部", "hat", [["hat", "帽子", "Hat"]]),
  ...L("accessories", "头部", "glasses", [["sunglasses", "墨镜", "Sunglasses"], ["glasses", "眼镜", "Glasses"]]),
  ...L("accessories", "头部", "hair", [["hair", "发饰", "Hair accessory"]]),
  ...L("accessories", "其他", "gloves", [["gloves", "手套", "Gloves"]]),
  ...L("accessories", "其他", "socks", [["socks", "袜子", "Socks"]]),
  ...L("accessories", "其他", "watch", [["watch", "腕表", "Watch"]]),
  ...L("bags", "包袋", "bag", [["handbag", "手提包", "Handbag"], ["shoulder", "单肩包", "Shoulder bag"], ["backpack", "双肩包", "Backpack"], ["crossbody", "斜挎包", "Crossbody"], ["tote", "托特包", "Tote"], ["briefcase", "公文包", "Briefcase"], ["clutch", "手拿包", "Clutch"]]),
  ...L("bags", "包袋", "none", [["travelbag", "旅行包", "Travel bag"], ["wallet", "钱包", "Wallet"], ["cardholder", "卡包", "Card holder"]]),
  ...L("fragrance", "香氛", "scent", [["perfume", "香水", "Fragrance"]]),
];
export const CAT: Record<string, Cat> = Object.fromEntries(CATS.map((c) => [c.k, c]));

export const SLOTS: { k: Slot; n: string }[] = [
  { k: "outer", n: "外套" }, { k: "top", n: "上衣" }, { k: "inner", n: "内搭" }, { k: "set", n: "套装" }, { k: "bottom", n: "下装" },
  { k: "shoes", n: "鞋" }, { k: "socks", n: "袜子" }, { k: "belt", n: "皮带" }, { k: "bag", n: "包" }, { k: "tie", n: "领带" },
  { k: "pocket", n: "口袋巾" }, { k: "scarf", n: "围巾/丝巾" }, { k: "hat", n: "帽子" }, { k: "glasses", n: "眼镜" },
  { k: "gloves", n: "手套" }, { k: "neck", n: "项链" }, { k: "ear", n: "耳饰" }, { k: "ear2", n: "耳骨夹" }, { k: "ring", n: "戒指" },
  { k: "ring2", n: "尾戒" }, { k: "wrist", n: "手链" }, { k: "bangle", n: "手镯" }, { k: "watch", n: "腕表" }, { k: "brooch", n: "胸针/领针" },
  { k: "cuff", n: "袖扣" }, { k: "waistchain", n: "腰链" }, { k: "anklet", n: "脚链" }, { k: "hair", n: "发饰" }, { k: "scent", n: "香水" },
];
export const SLOT_NAME: Record<string, string> = Object.fromEntries(SLOTS.map((s) => [s.k, s.n]));
export const GARMENT_SLOTS: Slot[] = ["outer", "top", "inner", "set", "bottom", "shoes", "bag"];
export const JEWEL_SLOTS: Slot[] = ["neck", "ear", "ear2", "ring", "ring2", "wrist", "bangle", "brooch", "cuff", "waistchain", "anklet"];

export const STATUSES: { k: string; n: string }[] = [
  { k: "owned", n: "在用" }, { k: "want", n: "想购买" }, { k: "ordered", n: "已下单" }, { k: "transit", n: "运输中" },
  { k: "idle", n: "已闲置" }, { k: "returned", n: "已退货" }, { k: "sold", n: "已出售" },
];
export const STATUS_NAME: Record<string, string> = Object.fromEntries(STATUSES.map((s) => [s.k, s.n]));

export const STYLE_TAGS = ["静奢", "老钱风", "法式优雅", "意式绅士", "暗黑先锋", "极简", "当代奢华", "中古", "复古", "通勤", "休闲", "街头", "运动", "正式", "浪漫", "设计感"];
export const OCCASIONS = ["日常", "通勤", "约会", "美术馆", "晚宴", "正式活动", "旅行", "街拍", "运动", "派对"];
export const SEASONS = ["春", "夏", "秋", "冬"];
export const METALS = ["金", "银", "玫瑰金", "黑金属", "其他"];
