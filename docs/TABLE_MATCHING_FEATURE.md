# 岗位匹配功能修改总结

## 需求说明
根据新的需求，数据表的标题代表招聘岗位名称。处理简历时需要：
1. 获取所有数据表
2. 找到与当前投递简历的岗位最匹配的数据表
3. 如果没有匹配的表格，取消录入
4. 如果找到匹配的表格，将简历上传到对应的数据表

## 修改内容

### 1. FeishuService (`src/services/feishu.ts`)

#### 新增接口
- `TableInfo`: 数据表信息接口，包含 `tableId`、`tableName`、`description`

#### 新增方法
- `listAllTables()`: 获取当前应用中的所有数据表列表
- `findMatchingTable(position, threshold)`: 根据岗位名称查找最匹配的数据表
  - 使用编辑距离算法计算相似度
  - 支持自定义匹配阈值（默认 0.6）
  - 返回最匹配的数据表信息，未找到返回 null

#### 修改方法
- `createRecord(fields, tableId?)`: 支持指定目标表格 ID
- `findRecordByEmail(email, tableId?)`: 支持指定目标表格 ID

#### 相似度算法
- 完全匹配：返回 1.0
- 包含关系：返回 0.75-1.0（根据长度比例）
- 其他情况：使用编辑距离计算相似度

### 2. ResumePipeline (`src/services/resume-pipeline.ts`)

#### 新增接口字段
- `ResumeParsingResult`:
  - `matchedTable`: 匹配到的数据表信息
  - `skipReason`: 跳过录入的原因

#### 新增配置选项
- `enableTableMatching`: 是否启用岗位匹配（默认 true）
- `matchingThreshold`: 匹配阈值（默认 0.6）

#### 修改逻辑
- `parseFromPdf()`: 
  - 在写入飞书前先进行岗位匹配
  - 未找到匹配表格时返回 `skipReason`，取消录入
  - 找到匹配表格后写入对应表格
  
- `parseFromText()`: 同上

### 3. ResumeProcessor (`src/services/resume-processor.ts`)

#### 新增接口字段
- `ResumeProcessResult`:
  - `matchedTable`: 匹配到的数据表信息
  - `skipReason`: 跳过录入的原因

#### 修改逻辑
- `processEmail()`:
  - 检查 `skipReason`，如果存在则跳过录入
  - 在返回结果和事件中携带 `matchedTable` 信息

## 测试文件

### 1. `tests/services/feishu-table-matching.test.ts`
测试 FeishuService 的岗位匹配功能：
- `listAllTables()`: 获取数据表列表
- `findMatchingTable()`: 岗位匹配逻辑
  - 完全匹配
  - 部分匹配
  - 包含关系
  - 无匹配情况
  - 自定义阈值
- `createRecord()`: 指定表格 ID 创建记录
- `findRecordByEmail()`: 指定表格 ID 查找记录

### 2. `tests/services/resume-pipeline-matching.test.ts`
测试 ResumePipeline 的岗位匹配集成：
- 找到匹配岗位并写入
- 未找到匹配岗位跳过录入
- 岗位匹配失败处理
- 禁用岗位匹配的情况

### 3. `tests/services/resume-matching.integration.test.ts`
集成测试：
- 真实简历文件验证
- 相似度计算测试
- 配置选项测试
- 完整流程模拟

## 测试结果

```
PASS tests/services/feishu.test.ts (15 tests)
PASS tests/services/feishu-table-matching.test.ts (16 tests)
```

所有测试通过。

## 使用示例

### 启用岗位匹配（默认）
```typescript
const pipeline = new ResumePipeline({
  writeToFeishu: true,
  enableTableMatching: true,  // 默认值
  matchingThreshold: 0.6,     // 默认值
});

const result = await pipeline.parseFromPdf(
  pdfPath,
  subject,
  body,
  from
);

if (result.skipReason) {
  console.log('跳过录入:', result.skipReason);
} else if (result.feishuRecordId) {
  console.log('已写入表格:', result.matchedTable?.tableName);
}
```

### 禁用岗位匹配
```typescript
const pipeline = new ResumePipeline({
  writeToFeishu: true,
  enableTableMatching: false,  // 使用默认配置的表格
});
```

### 调整匹配阈值
```typescript
const pipeline = new ResumePipeline({
  matchingThreshold: 0.8,  // 提高匹配要求
});
```

## 注意事项

1. **数据表命名**: 建议数据表名称与岗位名称保持一致或高度相关
2. **匹配阈值**: 
   - 阈值过高可能导致匹配不到
   - 阈值过低可能匹配到不相关的岗位
   - 建议根据实际数据表命名情况调整
3. **性能考虑**: 岗位匹配需要先获取所有数据表列表，首次调用会有额外开销
4. **Token 缓存**: FeishuService 会缓存 Token，避免重复请求
