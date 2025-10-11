# ローカルLLM分析システム - 連携テスト

このディレクトリには、システム全体の連携テストを実施するためのスクリプトとテストデータが含まれています。

## 📋 目次

- [概要](#概要)
- [テスト環境の準備](#テスト環境の準備)
- [テスト実行方法](#テスト実行方法)
- [テストの内容](#テストの内容)
- [トラブルシューティング](#トラブルシューティング)

---

## 概要

このテストスイートは、以下のコンポーネント間の連携を検証します：

1. **フロントエンド** (Next.js) - ポート 3000
2. **バックエンドAPI** (Express) - ポート 3001
3. **Ollamaサービス** (LLM) - ポート 11434
4. **データベース** (SQLite)

## テスト環境の準備

### 前提条件

- Docker および Docker Compose がインストールされていること
- Node.js v18 以上がインストールされていること（ローカルテスト実行時）

### 1. Docker環境の起動

プロジェクトルートで以下のコマンドを実行し、すべてのサービスを起動します：

```bash
cd /workspace
docker-compose up -d
```

### 2. Ollamaモデルのダウンロード

初回起動時は、必要なLLMモデルをダウンロードする必要があります：

```bash
# Ollamaコンテナに接続
docker exec -it $(docker ps -q -f name=ollama) bash

# モデルをダウンロード
ollama pull llama3.2:1b

# exitで抜ける
exit
```

### 3. サービスの起動確認

各サービスが正常に起動していることを確認します：

```bash
# すべてのコンテナが起動しているか確認
docker ps

# ログを確認
docker-compose logs -f
```

以下のようなメッセージが表示されれば正常です：
- フロントエンド: `ready - started server on 0.0.0.0:3000`
- バックエンド: `Server is running on port 3001`
- Ollama: `Listening on 127.0.0.1:11434`

---

## テスト実行方法

### 方法1: Bashスクリプトによる実行（推奨）

Docker環境が起動している状態で、以下のコマンドを実行します：

```bash
cd /workspace/tests
./integration-test.sh
```

このスクリプトは以下をテストします：
- ✅ Dockerコンテナの起動状態
- ✅ フロントエンドのヘルスチェック
- ✅ バックエンドAPIのヘルスチェック
- ✅ Ollamaサービスの接続確認
- ✅ 必要なLLMモデルの存在確認
- ✅ 分析API E2Eテスト
- ✅ 履歴取得APIテスト

### 方法2: Node.jsスクリプトによる実行

より詳細なテスト結果を取得したい場合は、Node.jsスクリプトを使用します：

```bash
cd /workspace/tests
node integration-test.js
```

このスクリプトは以下の追加機能を提供します：
- 📊 詳細なレスポンス内容の検証
- ⏱️ 処理時間の計測
- 📝 詳細なログ出力

### 方法3: 個別テストの実行

特定のコンポーネントのみをテストする場合：

#### フロントエンドのテスト
```bash
curl -I http://localhost:3000
```

#### バックエンドAPIのテスト
```bash
curl http://localhost:3001/api/analysis/results
```

#### Ollamaのテスト
```bash
curl http://localhost:11434/api/tags
```

#### 分析APIのテスト（完全なE2E）
```bash
curl -X POST \
  -F "file=@/workspace/tests/test-data.xlsx" \
  -F "prompt=このデータの売上合計を計算してください" \
  http://localhost:3001/api/analysis/analyze
```

---

## テストの内容

### 1. コンテナ起動確認テスト

**目的**: すべてのDockerコンテナが正常に起動しているか確認  
**期待結果**: frontend, backend, ollama の3つのコンテナが起動状態

### 2. フロントエンドヘルスチェック

**エンドポイント**: `GET http://localhost:3000`  
**期待結果**: HTTP 200 OK

### 3. バックエンドAPIヘルスチェック

**エンドポイント**: `GET http://localhost:3001/api/analysis/results`  
**期待結果**: HTTP 200 OK、空の配列 `[]` が返却される

### 4. Ollama接続確認

**エンドポイント**: `GET http://localhost:11434/api/tags`  
**期待結果**: 
- HTTP 200 OK
- 利用可能なモデルのリストが返却される

### 5. LLMモデル存在確認

**対象モデル**: `llama3.2:1b`  
**期待結果**: モデルがOllamaにインストールされている

### 6. テストデータ確認

**ファイルパス**: `/workspace/tests/test-data.xlsx`  
**期待結果**: ファイルが存在し、読み取り可能

### 7. 分析API E2Eテスト

**エンドポイント**: `POST http://localhost:3001/api/analysis/analyze`  
**リクエスト**: 
- `file`: test-data.xlsx
- `prompt`: "このデータの売上合計を計算してください"

**期待結果**:
- HTTP 200 OK
- レスポンスに以下のフィールドが含まれる：
  - `id`: 分析結果ID
  - `title`: 分析タイトル
  - `fileName`: アップロードファイル名
  - `promptText`: 入力プロンプト
  - `resultText`: 分析結果テキスト
  - `graphsData`: グラフデータ配列
  - `createdAt`: 作成日時

**処理時間**: 通常10〜60秒（LLMの処理に時間がかかります）

### 8. 履歴取得APIテスト

**エンドポイント**: `GET http://localhost:3001/api/analysis/results`  
**期待結果**: 
- HTTP 200 OK
- 配列形式のレスポンス（現在はDB機能が無効のため空配列）

---

## テストデータについて

`test-data.xlsx` には、以下のような営業活動データが含まれています：

| 項目 | 内容 |
|------|------|
| データ件数 | 12件 |
| 期間 | 2024年1月〜4月 |
| 含まれる情報 | 日付、営業担当者、顧客名、商品、売上金額、地域、商談結果 |
| 総売上 | 14,900,000円 |
| 成約率 | 83.3% (10/12件) |

### テストデータの再生成

テストデータを再生成したい場合は、以下のコマンドを実行します：

```bash
cd /workspace/tests
node create-test-data.js
```

---

## トラブルシューティング

### ❌ コンテナが起動しない

**原因**: ポートが既に使用されている、またはDockerサービスが起動していない

**解決方法**:
```bash
# ポートの使用状況を確認
netstat -tuln | grep -E ':(3000|3001|11434)'

# 既存のコンテナを停止
docker-compose down

# 再起動
docker-compose up -d
```

### ❌ Ollamaに接続できない

**原因**: Ollamaコンテナが起動していない、またはモデルがダウンロードされていない

**解決方法**:
```bash
# Ollamaコンテナの状態を確認
docker ps | grep ollama

# Ollamaコンテナのログを確認
docker logs $(docker ps -q -f name=ollama)

# モデルを再ダウンロード
docker exec -it $(docker ps -q -f name=ollama) ollama pull llama3.2:1b
```

### ❌ 分析APIがタイムアウトする

**原因**: LLMの処理に時間がかかっている、またはリソース不足

**解決方法**:
1. タイムアウト時間を延長する（デフォルト: 120秒）
2. より小さなモデルを使用する
3. プロンプトを簡略化する
4. データ量を減らす

```bash
# システムリソースの確認
docker stats
```

### ❌ テストデータが見つからない

**原因**: test-data.xlsx が作成されていない

**解決方法**:
```bash
cd /workspace/tests
node create-test-data.js
```

### ❌ "MODULE_NOT_FOUND" エラー

**原因**: Node.js の依存パッケージがインストールされていない

**解決方法**:
```bash
cd /workspace/tests
npm install
```

---

## 継続的インテグレーション (CI) での実行

GitHub ActionsなどのCI環境で連携テストを実行する場合の例：

```yaml
name: Integration Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v2
      
      - name: Start services
        run: docker-compose up -d
      
      - name: Wait for services
        run: sleep 30
      
      - name: Pull Ollama model
        run: |
          docker exec $(docker ps -q -f name=ollama) ollama pull llama3.2:1b
      
      - name: Run integration tests
        run: |
          cd tests
          npm install
          node integration-test.js
      
      - name: Stop services
        run: docker-compose down
```

---

## まとめ

このテストスイートを使用することで、システム全体の連携が正常に機能していることを確認できます。

**重要なポイント**:
- ✅ すべてのサービスが起動していることを確認
- ✅ Ollamaモデルが事前にダウンロードされていることを確認
- ✅ テストデータが存在することを確認
- ✅ 十分なタイムアウト時間を設定（LLM処理は時間がかかる）

定期的にこれらのテストを実行し、システムの品質を維持してください。

---

## 📚 関連ドキュメント

- [プロジェクトREADME](/workspace/README.md)
- [システム仕様書](/workspace/specification.md)
- [Docker Compose設定](/workspace/docker-compose.yml)

## 📝 ライセンス

MIT License
