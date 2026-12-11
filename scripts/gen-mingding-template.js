/**
 * 生成「命定之诗」数据库模板 JSON（龙血玄黄·数据库 / chatSheets wire format）
 * 依据角色卡 InitVar 里的真实变量：主角/属性/生命/法力/体力/金钱/资产/背包/装备/技能/状态效果/关系列表/世界时间地点/任务列表
 */
const fs = require('fs');

const SHEETS = [
  {
    key: 'sheet_acu_protagonist',
    name: '主角信息表',
    table: 'protagonist_info',
    desc: '记录主角的身份与成长进度，此表有且仅有一行。',
    cols: [
      ['char_name', '姓名', 'TEXT NOT NULL', '主角的名字。'],
      ['race', '种族', 'TEXT', '对应变量 主角.种族。'],
      ['identity', '身份', 'TEXT', '对应变量 主角.身份，多个用分号分隔。'],
      ['profession', '职业', 'TEXT', '对应变量 主角.职业，多个用分号分隔。'],
      ['life_tier', '生命层级', 'TEXT', '对应变量 主角.生命层级，如「第一层级/普通」。'],
      ['level', '等级', 'TEXT', '对应变量 主角.等级。'],
      ['exp_total', '累计经验', 'TEXT', '对应变量 主角.累计经验值。'],
      ['exp_need', '升级所需经验', 'TEXT', '对应变量 主角.升级所需经验。'],
      ['attr_points', '属性点', 'TEXT', '对应变量 主角.属性点，未分配的点数。'],
      ['fate_points', '命运点数', 'TEXT', '对应变量 命运点数。']
    ],
    init: '游戏初始化时插入主角的唯一一行。',
    del: '禁止删除。',
    upd: '等级、经验、属性点、命运点数发生变化时更新对应列。'
  },
  {
    key: 'sheet_acu_stats',
    name: '属性与资源表',
    table: 'protagonist_stats',
    desc: '记录主角的五维属性与三项资源，此表有且仅有一行。',
    cols: [
      ['strength', '力量', 'TEXT', '对应变量 主角.属性.力量。'],
      ['agility', '敏捷', 'TEXT', '对应变量 主角.属性.敏捷。'],
      ['constitution', '体质', 'TEXT', '对应变量 主角.属性.体质。'],
      ['intelligence', '智力', 'TEXT', '对应变量 主角.属性.智力。'],
      ['spirit', '精神', 'TEXT', '对应变量 主角.属性.精神。'],
      ['hp_cur', '生命当前', 'TEXT', '对应变量 主角.生命值.当前。'],
      ['hp_max', '生命上限', 'TEXT', '基础+额外合计值。'],
      ['mp_cur', '法力当前', 'TEXT', '对应变量 主角.法力值.当前。'],
      ['mp_max', '法力上限', 'TEXT', '基础+额外合计值。'],
      ['sp_cur', '体力当前', 'TEXT', '对应变量 主角.体力值.当前。'],
      ['sp_max', '体力上限', 'TEXT', '基础+额外合计值。']
    ],
    init: '游戏初始化时插入唯一一行，按 InitVar 的基础数值填写。',
    del: '禁止删除。',
    upd: '受伤、施法、消耗体力、升级加属性时更新对应列；上限变化同时更新当前值。'
  },
  {
    key: 'sheet_acu_assets',
    name: '资产表',
    table: 'assets',
    desc: '记录主角的金钱与不动产等资产，对应变量 主角.金钱 与 主角.资产。',
    cols: [
      ['category', '类别', 'TEXT', '现金 / 存款 / 地产 / 商铺 / 矿脉 / 股权 / 债权。'],
      ['name', '名称', 'TEXT', '资产名称，如「见习学者宿舍」「紫藤商会股份」。'],
      ['location', '所在地', 'TEXT', '资产所在城市或区域。'],
      ['value', '估值', 'TEXT', '当前价值，注明货币单位。'],
      ['income', '月收益', 'TEXT', '每月产生的净收益，无则填「无」。'],
      ['status', '状态', 'TEXT', '持有 / 抵押 / 出租 / 已售出。'],
      ['notes', '备注', 'TEXT', '取得方式、附加义务等。']
    ],
    init: '游戏初始化时插入主角的初始金钱与已有资产各一行。',
    del: '资产出售或丢失后删除对应行。',
    upd: '金钱变动、资产买卖、收益结算时更新；现金行只有一行，金额变动就更新该行。'
  },
  {
    key: 'sheet_acu_items',
    name: '物品与装备表',
    table: 'inventory',
    desc: '记录主角背包与身上的装备，对应变量 主角.背包 与 主角.装备。',
    cols: [
      ['name', '名称', 'TEXT NOT NULL', '物品名称。'],
      ['category', '类别', 'TEXT', '消耗品 / 材料 / 装备 / 任务物品 / 秘宝。'],
      ['slot', '部位', 'TEXT', '装备栏位（武器/护甲/饰品/服饰），非装备填「—」。'],
      ['quality', '品质', 'TEXT', '普通 / 优良 / 稀有 / 史诗 / 传说。'],
      ['qty', '数量', 'TEXT', '当前持有数量，装备填 1。'],
      ['effect', '效果', 'TEXT', '数值化效果或用途说明。'],
      ['origin', '来历', 'TEXT', '获得途径，如「战利品」「购买」「锻造」。']
    ],
    init: '游戏初始化时插入背包与装备中的全部物品。',
    del: '物品耗尽、丢弃、损毁后删除对应行。',
    upd: '获得、消耗、损坏、装备或卸下时更新；同名的同类物品合并为一行并更新数量。'
  },
  {
    key: 'sheet_acu_skills',
    name: '技能表',
    table: 'skills',
    desc: '记录主角掌握的全部技能，对应变量 主角.技能。',
    cols: [
      ['name', '技能名', 'TEXT NOT NULL', '技能名称。'],
      ['type', '类型', 'TEXT', '主动 / 被动 / 触发。'],
      ['quality', '品质', 'TEXT', '普通 / 优良 / 稀有 / 史诗 / 传说。'],
      ['cost', '消耗', 'TEXT', '法力、体力或材料消耗。'],
      ['effect', '效果', 'TEXT', '数值化效果、持续时间、范围。'],
      ['cooldown', '冷却', 'TEXT', '冷却回合或时间，无则填「无」。'],
      ['origin', '来历', 'TEXT', '习得方式，如「师承」「技能书」「升华」。']
    ],
    init: '游戏初始化时插入主角已掌握的技能。',
    del: '技能被遗忘、剥夺后删除对应行。',
    upd: '习得新技能、技能升级或升华时新增或更新对应行；品质变化要同步改。'
  },
  {
    key: 'sheet_acu_status',
    name: '状态效果表',
    table: 'status_effects',
    desc: '记录主角当前身上的增益、减益与特殊状态，对应变量 主角.状态效果。',
    cols: [
      ['name', '效果名称', 'TEXT NOT NULL', '简练标识符，如「中毒」「灼烧」「潮湿」。'],
      ['type', '类型', 'TEXT', '增益 / 减益 / 特殊。'],
      ['stacks', '层数', 'TEXT', '当前层数，标注上限。'],
      ['duration', '剩余时间', 'TEXT', '战斗中写回合，非战斗写分/时，永久写「永久」。'],
      ['source', '来源', 'TEXT', '物理 / 魔法 / 精神 / 环境 + 施加者。'],
      ['cure', '解除条件', 'TEXT', '必须写明解除方式。'],
      ['effect', '效果', 'TEXT', '数值化效果。']
    ],
    init: '游戏初始化时若无状态则不插入任何行。',
    del: '状态被驱散、到期或解除后删除对应行。',
    upd: '获得、叠加、刷新、结算、解除时更新；层数归零或时间归零即删除。'
  },
  {
    key: 'sheet_acu_relations',
    name: '关系表',
    table: 'relations',
    desc: '记录主角与各角色的关系与认知，对应变量 关系列表。',
    cols: [
      ['name', '姓名', 'TEXT NOT NULL', '角色名字，不得与表中已有角色重名。'],
      ['identity', '种族身份', 'TEXT', '种族与身份职业。'],
      ['relation', '与主角关系', 'TEXT', '如「主仆」「导师」「敌对方」。'],
      ['favor', '好感阶段', 'TEXT', '陌生 / 熟识 / 亲近 / 信赖 / 挚爱。'],
      ['address', '称呼', 'TEXT', '该角色对主角的称呼，反之亦然。'],
      ['trust', '信任立场', 'TEXT', '信任程度与当前立场。'],
      ['present', '是否在场', 'TEXT', '是 / 否。'],
      ['history', '过往经历', 'TEXT', '不超过 200 字，超出需压缩。']
    ],
    init: '游戏初始化时插入当前在场的重要角色。',
    del: '角色死亡或永久离场可删除；仅暂时离场请把「是否在场」改为「否」。',
    upd: '态度、好感、称呼、信任变化时更新；首次登场时插入新行。'
  },
  {
    key: 'sheet_acu_timeline',
    name: '时间地点与任务表',
    table: 'timeline',
    desc: '记录世界时间、所在地点、当前事件与未决任务，对应变量 世界、事件、任务列表。',
    cols: [
      ['world_time', '世界时间', 'TEXT', '对应变量 世界.时间，如「圣历 1024 年 3 月 7 日 傍晚」。'],
      ['location', '地点', 'TEXT', '对应变量 世界.地点，写到具体场所。'],
      ['event_title', '当前事件', 'TEXT', '对应变量 事件.标题。'],
      ['event_stage', '事件阶段', 'TEXT', '对应变量 事件.阶段。'],
      ['task', '任务', 'TEXT', '对应变量 任务列表 中的在办任务。'],
      ['pending', '未决事项', 'TEXT', '尚未兑现的承诺、伏笔或悬念。']
    ],
    init: '游戏初始化时插入一行，写入开场时间地点与首个事件。',
    del: '禁止删除，只更新。',
    upd: '每层结束前更新这几列的当前值；只保留最新状态，不追加历史。'
  }
];

function ddl(sheet) {
  const lines = sheet.cols.map(([sql, cn, type]) => `  ${sql} ${type}, -- ${cn}`);
  return `CREATE TABLE ${sheet.table} ( -- ${sheet.name}\n  row_id INTEGER PRIMARY KEY, -- 行号\n${lines.join('\n')}\n);`;
}

const out = { mate: { type: 'chatSheets', version: 1 } };

SHEETS.forEach((s, i) => {
  out[s.key] = {
    uid: s.key,
    name: s.name,
    sourceData: {
      note: `${s.desc}（列号为 0 基，与表格数据中的列标一致）\n` +
        s.cols.map(([, cn, , c], idx) => `- 列${idx + 1}: ${cn} - ${c}`).join('\n'),
      initNode: s.init,
      deleteNode: s.del,
      updateNode: s.upd,
      insertNode: s.insert,
      ddl: ddl(s)
    },
    content: [['row_id'].concat(s.cols.map(c => c[1]))],
    updateConfig: { uiSentinel: -1, contextDepth: -1, updateFrequency: -1, batchSize: -1, skipFloors: -1 },
    exportConfig: {
      enabled: false, splitByRow: false, entryName: s.name.replace('表', ''),
      entryType: 'constant', keywords: '', preventRecursion: true, injectionTemplate: '',
      extraIndexEnabled: false, extraIndexEntryName: s.name.replace('表', '') + '-索引',
      extraIndexColumns: [], extraIndexColumnModes: {}, extraIndexInjectionTemplate: '',
      entryPlacement: { position: 'at_depth_as_system', depth: 2, order: 10000 + i },
      extraIndexPlacement: { position: 'at_depth_as_system', depth: 2, order: 10010 + i },
      fixedEntryPlacement: { position: 'at_depth_as_system', depth: 2, order: 99980 + i },
      fixedIndexPlacement: { position: 'at_depth_as_system', depth: 2, order: 99990 + i }
    },
    orderNo: i + 1
  };
});

const json = JSON.stringify(out, null, 2);
fs.writeFileSync(process.argv[2] || 'yacai-mingding-db-template.json', json, 'utf8');
console.log('表格数:', SHEETS.length);
console.log('文件大小:', (json.length / 1024).toFixed(1), 'KB');
SHEETS.forEach(s => console.log('  -', s.name, '列数', s.cols.length + 1));
