# 03. API設計

## API概要

本システムのバックエンドAPIは、フロントエンドとの通信を担当し、以下の機能を提供します：
- Excelデータのアップロード処理
- LLMを用いた分析実行
- 分析結果の保存・取得・削除
- 分析結果のダウンロード（PDFレポート生成）

### ベースURL
- **開発環境**: `http://localhost:3001`
- **本番環境**: 環境変数で設定

### 認証
現時点では認証機能なし（ローカル環境想定）。将来的な拡張として、Basic認証やJWT等を検討。

---

## エンドポイント一覧

| メソッド | エンドポイント | 概要 |
|----------|----------------|------|
| POST | `/api/upload` | Excelファイルのアップロード |
| POST | `/api/analyze` | 分析実行 |
| POST | `/api/saveResult` | 分析結果の保存 |
| GET | `/api/listResults` | 分析結果一覧の取得 |
| GET | `/api/getResult/:id` | 特定の分析結果取得 |
| DELETE | `/api/deleteResult/:id` | 分析結果の削除 |
| GET | `/api/download/:id` | 分析結果のダウンロード |
| GET | `/api/health` | ヘルスチェック |

---

## 1. Excelファイルのアップロード

### エンドポイント
```
POST /api/upload
```

### 概要
ユーザがアップロードしたExcelファイルを受け取り、一時保存またはメモリ展開します。

### リクエスト

#### Content-Type
```
multipart/form-data
```

#### パラメータ
| パラメータ名 | 型 | 必須 | 説明 |
|--------------|-----|------|------|
| file | File | ✓ | アップロードするExcelファイル（.xlsx） |

#### リクエスト例
```http
POST /api/upload
Content-Type: multipart/form-data

--boundary
Content-Disposition: form-data; name="file"; filename="sales_data.xlsx"
Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet

[バイナリデータ]
--boundary--
```

### レスポンス

#### 成功時 (200 OK)
```json
{
  "success": true,
  "fileId": "unique-file-id-123",
  "fileName": "sales_data.xlsx",
  "rowCount": 1234,
  "columnCount": 10,
  "columns": ["日付", "担当者", "売上", "地域", ...],
  "message": "ファイルのアップロードに成功しました"
}
```

#### エラー時 (400 Bad Request)
```json
{
  "success": false,
  "error": "FILE_FORMAT_ERROR",
  "message": "対応していないファイル形式です。Excel (.xlsx) ファイルを選択してください。"
}
```

#### エラー時 (413 Payload Too Large)
```json
{
  "success": false,
  "error": "FILE_SIZE_EXCEEDED",
  "message": "ファイルサイズが大きすぎます。10MB以下のファイルを選択してください。"
}
```

### エラーコード
| コード | 説明 |
|--------|------|
| FILE_FORMAT_ERROR | 非対応のファイル形式 |
| FILE_SIZE_EXCEEDED | ファイルサイズ超過 |
| INVALID_FILE_CONTENT | ファイル内容が不正 |
| SERVER_ERROR | サーバー内部エラー |

---

## 2. 分析実行

### エンドポイント
```
POST /api/analyze
```

### 概要
アップロードされたExcelデータとユーザプロンプトを受け取り、LLM（Ollama）を用いて分析を実行します。

### リクエスト

#### Content-Type
```
application/json
```

#### パラメータ
| パラメータ名 | 型 | 必須 | 説明 |
|--------------|-----|------|------|
| fileId | string | ✓ | アップロード時に取得したファイルID |
| prompt | string | ✓ | 分析指示プロンプト |

#### リクエスト例
```json
{
  "fileId": "unique-file-id-123",
  "prompt": "月別の売上推移をグラフで表示し、トップセールス担当者の名前は匿名化してください"
}
```

### レスポンス

#### 成功時 (200 OK)
```json
{
  "success": true,
  "result": {
    "text": "【分析レポート】\n\n2024年の月別売上推移を分析しました...",
    "graphs": [
      {
        "type": "bar",
        "title": "月別売上推移",
        "labels": ["1月", "2月", "3月", ...],
        "datasets": [
          {
            "label": "売上（万円）",
            "data": [120, 135, 150, ...],
            "backgroundColor": "#1976d2"
          }
        ]
      }
    ],
    "metadata": {
      "analysisTime": "2025-10-11T14:30:00Z",
      "modelUsed": "llama3.2:1b",
      "processingTime": 13.5
    }
  }
}
```

#### エラー時 (400 Bad Request)
```json
{
  "success": false,
  "error": "INVALID_FILE_ID",
  "message": "指定されたファイルIDが見つかりません"
}
```

#### エラー時 (408 Request Timeout)
```json
{
  "success": false,
  "error": "ANALYSIS_TIMEOUT",
  "message": "分析処理がタイムアウトしました。データ量を減らすか、再度お試しください。"
}
```

#### エラー時 (500 Internal Server Error)
```json
{
  "success": false,
  "error": "LLM_ERROR",
  "message": "LLM分析中にエラーが発生しました。再度お試しください。"
}
```

### エラーコード
| コード | 説明 |
|--------|------|
| INVALID_FILE_ID | 無効なファイルID |
| INVALID_PROMPT | プロンプトが空または不正 |
| ANALYSIS_TIMEOUT | 分析処理タイムアウト（3分） |
| LLM_ERROR | LLMエンジンエラー |
| SERVER_ERROR | サーバー内部エラー |

### タイムアウト
- **デフォルト**: 180秒（3分）
- **推奨**: データ量に応じて調整

---

## 3. 分析結果の保存

### エンドポイント
```
POST /api/saveResult
```

### 概要
分析結果をデータベースに保存します。

### リクエスト

#### Content-Type
```
application/json
```

#### パラメータ
| パラメータ名 | 型 | 必須 | 説明 |
|--------------|-----|------|------|
| title | string | △ | 分析タイトル（未指定時は自動生成） |
| fileName | string | ✓ | 元Excelファイル名 |
| promptText | string | ✓ | 使用したプロンプト |
| resultText | string | ✓ | 分析結果テキスト |
| graphsData | string | ✓ | グラフデータ（JSON文字列） |

#### リクエスト例
```json
{
  "title": "月別売上推移の分析",
  "fileName": "sales_data.xlsx",
  "promptText": "月別の売上推移をグラフで...",
  "resultText": "【分析レポート】\n...",
  "graphsData": "[{\"type\":\"bar\",\"title\":\"月別売上推移\",...}]"
}
```

### レスポンス

#### 成功時 (201 Created)
```json
{
  "success": true,
  "resultId": 42,
  "message": "分析結果を保存しました"
}
```

#### エラー時 (400 Bad Request)
```json
{
  "success": false,
  "error": "MISSING_REQUIRED_FIELD",
  "message": "必須フィールドが不足しています"
}
```

### エラーコード
| コード | 説明 |
|--------|------|
| MISSING_REQUIRED_FIELD | 必須フィールド不足 |
| DATABASE_ERROR | DB保存エラー |
| SERVER_ERROR | サーバー内部エラー |

---

## 4. 分析結果一覧の取得

### エンドポイント
```
GET /api/listResults
```

### 概要
保存済みの分析結果一覧を取得します（ページング対応）。

### リクエスト

#### クエリパラメータ
| パラメータ名 | 型 | 必須 | デフォルト | 説明 |
|--------------|-----|------|------------|------|
| page | number | - | 1 | ページ番号 |
| limit | number | - | 10 | 1ページあたりの件数 |
| sortBy | string | - | createdAt | ソート基準（createdAt, title） |
| order | string | - | desc | ソート順（asc, desc） |

#### リクエスト例
```
GET /api/listResults?page=1&limit=10&sortBy=createdAt&order=desc
```

### レスポンス

#### 成功時 (200 OK)
```json
{
  "success": true,
  "results": [
    {
      "id": 42,
      "title": "月別売上推移の分析",
      "fileName": "sales_data.xlsx",
      "promptText": "月別の売上推移を...",
      "createdAt": "2025-10-11T14:30:00Z"
    },
    {
      "id": 41,
      "title": "地域別売上比較",
      "fileName": "regional_data.xlsx",
      "promptText": "地域別の売上を...",
      "createdAt": "2025-10-10T10:15:00Z"
    }
  ],
  "pagination": {
    "currentPage": 1,
    "totalPages": 3,
    "totalResults": 25,
    "limit": 10
  }
}
```

#### エラー時 (500 Internal Server Error)
```json
{
  "success": false,
  "error": "DATABASE_ERROR",
  "message": "履歴データの取得に失敗しました"
}
```

---

## 5. 特定の分析結果取得

### エンドポイント
```
GET /api/getResult/:id
```

### 概要
指定されたIDの分析結果詳細を取得します。

### リクエスト

#### パスパラメータ
| パラメータ名 | 型 | 必須 | 説明 |
|--------------|-----|------|------|
| id | number | ✓ | 分析結果ID |

#### リクエスト例
```
GET /api/getResult/42
```

### レスポンス

#### 成功時 (200 OK)
```json
{
  "success": true,
  "result": {
    "id": 42,
    "title": "月別売上推移の分析",
    "fileName": "sales_data.xlsx",
    "promptText": "月別の売上推移をグラフで...",
    "resultText": "【分析レポート】\n...",
    "graphsData": "[{\"type\":\"bar\",...}]",
    "createdAt": "2025-10-11T14:30:00Z"
  }
}
```

#### エラー時 (404 Not Found)
```json
{
  "success": false,
  "error": "RESULT_NOT_FOUND",
  "message": "指定されたIDの分析結果が見つかりません"
}
```

---

## 6. 分析結果の削除

### エンドポイント
```
DELETE /api/deleteResult/:id
```

### 概要
指定されたIDの分析結果を削除します。

### リクエスト

#### パスパラメータ
| パラメータ名 | 型 | 必須 | 説明 |
|--------------|-----|------|------|
| id | number | ✓ | 分析結果ID |

#### リクエスト例
```
DELETE /api/deleteResult/42
```

### レスポンス

#### 成功時 (200 OK)
```json
{
  "success": true,
  "message": "分析結果を削除しました"
}
```

#### エラー時 (404 Not Found)
```json
{
  "success": false,
  "error": "RESULT_NOT_FOUND",
  "message": "指定されたIDの分析結果が見つかりません"
}
```

#### エラー時 (500 Internal Server Error)
```json
{
  "success": false,
  "error": "DATABASE_ERROR",
  "message": "削除処理に失敗しました"
}
```

---

## 7. 分析結果のダウンロード

### エンドポイント
```
GET /api/download/:id
```

### 概要
指定されたIDの分析結果をPDFレポートとしてダウンロードします。

### リクエスト

#### パスパラメータ
| パラメータ名 | 型 | 必須 | 説明 |
|--------------|-----|------|------|
| id | number | ✓ | 分析結果ID |

#### クエリパラメータ
| パラメータ名 | 型 | 必須 | デフォルト | 説明 |
|--------------|-----|------|------------|------|
| format | string | - | pdf | ダウンロード形式（pdf, html, json） |

#### リクエスト例
```
GET /api/download/42?format=pdf
```

### レスポンス

#### 成功時 (200 OK)
```
Content-Type: application/pdf
Content-Disposition: attachment; filename="analysis_result_42.pdf"

[PDFバイナリデータ]
```

#### エラー時 (404 Not Found)
```json
{
  "success": false,
  "error": "RESULT_NOT_FOUND",
  "message": "指定されたIDの分析結果が見つかりません"
}
```

#### エラー時 (500 Internal Server Error)
```json
{
  "success": false,
  "error": "PDF_GENERATION_ERROR",
  "message": "PDFの生成に失敗しました"
}
```

---

## 8. ヘルスチェック

### エンドポイント
```
GET /api/health
```

### 概要
APIサーバーの稼働状態を確認します。

### レスポンス

#### 成功時 (200 OK)
```json
{
  "status": "ok",
  "timestamp": "2025-10-11T14:30:00Z",
  "services": {
    "database": "connected",
    "ollama": "connected"
  }
}
```

#### エラー時 (503 Service Unavailable)
```json
{
  "status": "error",
  "timestamp": "2025-10-11T14:30:00Z",
  "services": {
    "database": "connected",
    "ollama": "disconnected"
  }
}
```

---

## データフロー

### 1. 分析実行のフロー

```
[フロントエンド]
    │
    │ 1. POST /api/upload (Excelファイル)
    ↓
[バックエンド]
    │
    │ 2. Excelデータ読み込み・パース
    │ 3. 一時保存/メモリ展開
    ↓
[フロントエンド]
    │
    │ 4. POST /api/analyze (fileId, prompt)
    ↓
[バックエンド]
    │
    │ 5. プロンプト組み立て
    │ 6. Ollamaへリクエスト送信
    ↓
[Ollama]
    │
    │ 7. LLM推論実行
    ↓
[バックエンド]
    │
    │ 8. 結果パース・整形
    │ 9. グラフデータ生成
    ↓
[フロントエンド]
    │
    │ 10. 結果表示（テキスト+グラフ）
```

### 2. 保存・履歴管理のフロー

```
[フロントエンド]
    │
    │ 1. POST /api/saveResult
    ↓
[バックエンド]
    │
    │ 2. DB保存（analysis_results）
    ↓
[フロントエンド]
    │
    │ 3. GET /api/listResults
    ↓
[バックエンド]
    │
    │ 4. DB取得（一覧）
    ↓
[フロントエンド]
    │
    │ 5. 履歴一覧表示
```

---

## エラーハンドリング

### HTTPステータスコード
| コード | 意味 | 使用シーン |
|--------|------|------------|
| 200 | OK | 成功 |
| 201 | Created | リソース作成成功 |
| 400 | Bad Request | リクエスト不正 |
| 404 | Not Found | リソース未発見 |
| 408 | Request Timeout | タイムアウト |
| 413 | Payload Too Large | ファイルサイズ超過 |
| 500 | Internal Server Error | サーバーエラー |
| 503 | Service Unavailable | サービス停止中 |

### エラーレスポンス形式
```json
{
  "success": false,
  "error": "ERROR_CODE",
  "message": "人間が読めるエラーメッセージ",
  "details": {
    "field": "追加情報（オプション）"
  }
}
```

---

## セキュリティ

### CORS設定
- **開発環境**: `*`（全て許可）
- **本番環境**: 特定ドメインのみ許可

### ファイルアップロード制限
- **最大サイズ**: 10MB
- **対応形式**: `.xlsx`（将来的に`.csv`も）
- **ウイルススキャン**: 将来的に検討

### レート制限
- **分析API**: 1分間に10リクエストまで
- **その他API**: 1分間に60リクエストまで

### データ保護
- **ローカル環境**: 外部送信なし
- **一時ファイル**: 分析後に削除
- **DB暗号化**: 将来的に検討

---

## パフォーマンス

### レスポンスタイム目標
| API | 目標時間 |
|-----|----------|
| /api/upload | 1秒以内 |
| /api/analyze | 30秒以内 |
| /api/saveResult | 1秒以内 |
| /api/listResults | 1秒以内 |
| /api/getResult | 0.5秒以内 |
| /api/deleteResult | 0.5秒以内 |
| /api/download | 3秒以内 |

### キャッシュ戦略
- **分析結果**: 同じファイル+プロンプトは5分間キャッシュ
- **履歴一覧**: 30秒間キャッシュ

---

## API実装の技術仕様

### 使用ライブラリ
- **Expressフレームワーク**: `express`
- **Excelパーサー**: `xlsx`
- **Ollama連携**: `ollama` or HTTP APIクライアント
- **DB操作**: `better-sqlite3`
- **PDFレポート生成**: `puppeteer` or `pdfkit`
- **ファイルアップロード**: `multer`

### ディレクトリ構成
```
backend/src/
├── app.ts              # Expressアプリケーション起動
├── config/
│   └── database.ts     # DB接続設定
├── controllers/
│   └── analysisController.ts  # 分析関連コントローラー
├── models/
│   └── AnalysisResult.ts      # 分析結果モデル
├── routes/
│   └── analysisRoutes.ts      # ルーティング定義
└── services/
    └── ollamaService.ts       # Ollama連携サービス
```

---

**最終更新**: 2025-10-11  
**バージョン**: 1.0.0
